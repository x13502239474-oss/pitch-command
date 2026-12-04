import {
  ENGINE_VERSION,
  PITCH_LENGTH,
  PITCH_WIDTH,
  SIM_TICK_SECONDS,
  type BallFrameSnapshot,
  type LiveTacticPatch,
  type MatchEventRecord,
  type MatchEventType,
  type MatchFrame,
  type MatchResultSummary,
  type Mentality,
  type PlayerActionState,
  type PlayerFrameSnapshot,
  type PlayerMatchStatLine,
  type SimPlayerInput,
  type SimTeamInput,
  type SubstitutionRequest,
  type TacticConfig,
  type TeamMatchStats,
  type TeamSide,
} from '../types/domain.js';
import { SeededRNG } from '../utils/prng.js';
import { computeEnvironmentalXg, type ShotType } from './xg-model.js';

const TICKS_PER_HALF = 27000; // 45 * 60 / 0.1s
const TOTAL_TICKS = TICKS_PER_HALF * 2; // 90 min
const GOAL_Y_MIN = PITCH_WIDTH / 2 - 56;
const GOAL_Y_MAX = PITCH_WIDTH / 2 + 56;
const PENALTY_BOX_DEPTH = 250; // ~16.5m
const PENALTY_BOX_HALF_W = 295; // ~20.15m

interface RuntimePlayer {
  input: SimPlayerInput;
  side: TeamSide;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  stamina: number; // 0..100
  action: PlayerActionState;
  actionCooldown: number; // ticks
  yellowCards: number;
  isSentOff: boolean;
  isInjured: boolean;
  subbedInTick: number;
  subbedOutTick: number | null;
  stats: PlayerMatchStatLine;
}

interface RuntimeBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ownerId: string | null;
  lastTouchSide: TeamSide | null;
  lastPasserId: string | null;
  lastPassTick: number;
  passTargetId: string | null;
  isShotInFlight: boolean;
  shotShooterId: string | null;
  shotAssisterId: string | null;
  shotSide: TeamSide | null;
  shotXg: number;
  shotTargetY: number;
}

function emptyTeamStats(): TeamMatchStats {
  return {
    goals: 0,
    possessionTicks: 0,
    possessionPct: 50,
    shots: 0,
    shotsOnTarget: 0,
    xg: 0,
    xa: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    passAccuracy: 0,
    tackles: 0,
    interceptions: 0,
    fouls: 0,
    offsides: 0,
    corners: 0,
    yellowCards: 0,
    redCards: 0,
    saves: 0,
  };
}

function mentalityOffset(m: Mentality): number {
  switch (m) {
    case 'VERY_DEFENSIVE': return -0.14;
    case 'DEFENSIVE': return -0.09;
    case 'CAUTIOUS': return -0.04;
    case 'BALANCED': return 0;
    case 'POSITIVE': return 0.05;
    case 'ATTACKING': return 0.10;
    case 'VERY_ATTACKING': return 0.15;
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

/**
 * Server-authoritative 22-player rule-based football simulation engine.
 * Pure TypeScript, deterministic with SeededRNG, decoupled from React/Canvas.
 */
export class MatchSimulationEngine {
  readonly seed: number;
  readonly engineVersion = ENGINE_VERSION;
  private readonly rng: SeededRNG;

  private homeTeam: SimTeamInput;
  private awayTeam: SimTeamInput;
  private homeTactic: TacticConfig;
  private awayTactic: TacticConfig;

  private players: RuntimePlayer[] = [];
  private benchHome: SimPlayerInput[] = [];
  private benchAway: SimPlayerInput[] = [];
  private subsUsed = { HOME: 0, AWAY: 0 };

  private ball: RuntimeBall;
  private tick = 0;
  private phase: MatchFrame['phase'] = 'FIRST_HALF';
  private pauseTicks = 0; // brief celebration / restart ticks
  private eventSeq = 0;
  private events: MatchEventRecord[] = [];
  private stats: { home: TeamMatchStats; away: TeamMatchStats } = {
    home: emptyTeamStats(),
    away: emptyTeamStats(),
  };

  constructor(homeTeam: SimTeamInput, awayTeam: SimTeamInput, seed: number) {
    this.seed = seed >>> 0;
    this.rng = new SeededRNG(this.seed);
    this.homeTeam = homeTeam;
    this.awayTeam = awayTeam;
    this.homeTactic = structuredClone(homeTeam.tactic);
    this.awayTactic = structuredClone(awayTeam.tactic);
    this.benchHome = [...homeTeam.bench];
    this.benchAway = [...awayTeam.bench];

    this.ball = {
      x: PITCH_LENGTH / 2,
      y: PITCH_WIDTH / 2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      ownerId: null,
      lastTouchSide: null,
      lastPasserId: null,
      lastPassTick: -999,
      passTargetId: null,
      isShotInFlight: false,
      shotShooterId: null,
      shotAssisterId: null,
      shotSide: null,
      shotXg: 0,
      shotTargetY: PITCH_WIDTH / 2,
    };

    this.initPlayers();
    this.setupKickoff('HOME');
    this.emitEvent('KICKOFF', 'HOME', null, null, PITCH_LENGTH / 2, PITCH_WIDTH / 2, '上半场比赛正式开始！');
  }

  private createRuntimePlayer(p: SimPlayerInput, side: TeamSide, subbedInTick = 0): RuntimePlayer {
    const startX = side === 'HOME' ? p.outPosX * PITCH_LENGTH : (1 - p.outPosX) * PITCH_LENGTH;
    const startY = side === 'HOME' ? p.outPosY * PITCH_WIDTH : (1 - p.outPosY) * PITCH_WIDTH;
    return {
      input: p,
      side,
      x: clamp(startX, 40, PITCH_LENGTH - 40),
      y: clamp(startY, 40, PITCH_WIDTH - 40),
      vx: 0,
      vy: 0,
      facing: side === 'HOME' ? 0 : Math.PI,
      stamina: clamp(p.fitness, 50, 100),
      action: 'IDLE',
      actionCooldown: 0,
      yellowCards: 0,
      isSentOff: false,
      isInjured: false,
      subbedInTick,
      subbedOutTick: null,
      stats: {
        playerId: p.id,
        side,
        name: p.nameZh || p.name,
        shirtNumber: p.shirtNumber,
        position: p.primaryPos,
        minutesPlayed: 0,
        goals: 0,
        assists: 0,
        shots: 0,
        shotsOnTarget: 0,
        xg: 0,
        xa: 0,
        passesAttempted: 0,
        passesCompleted: 0,
        tackles: 0,
        interceptions: 0,
        saves: 0,
        fouls: 0,
        yellowCards: 0,
        redCards: 0,
        rating: 6.5,
        staminaEnd: p.fitness,
        heatmapBins: new Array(40).fill(0),
      },
    };
  }

  private initPlayers() {
    this.players = [
      ...this.homeTeam.starters.slice(0, 11).map((p) => this.createRuntimePlayer(p, 'HOME', 0)),
      ...this.awayTeam.starters.slice(0, 11).map((p) => this.createRuntimePlayer(p, 'AWAY', 0)),
    ];
  }

  private activePlayers(side?: TeamSide): RuntimePlayer[] {
    return this.players.filter(
      (p) => !p.isSentOff && p.subbedOutTick === null && (!side || p.side === side)
    );
  }

  private getPlayerById(id: string | null): RuntimePlayer | undefined {
    if (!id) return undefined;
    return this.players.find((p) => p.input.id === id);
  }

  private getTactic(side: TeamSide): TacticConfig {
    return side === 'HOME' ? this.homeTactic : this.awayTactic;
  }

  private setupKickoff(kickoffSide: TeamSide) {
    this.ball.x = PITCH_LENGTH / 2;
    this.ball.y = PITCH_WIDTH / 2;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.isShotInFlight = false;
    this.ball.passTargetId = null;

    for (const p of this.activePlayers()) {
      const isHome = p.side === 'HOME';
      const baseX = isHome
        ? Math.min(0.46, p.input.outPosX * 0.88) * PITCH_LENGTH
        : Math.max(0.54, 1 - p.input.outPosX * 0.88) * PITCH_LENGTH;
      const baseY = (isHome ? p.input.outPosY : 1 - p.input.outPosY) * PITCH_WIDTH;
      p.x = clamp(baseX, 50, PITCH_LENGTH - 50);
      p.y = clamp(baseY, 50, PITCH_WIDTH - 50);
      p.vx = 0;
      p.vy = 0;
      p.action = 'IDLE';
    }

    // Place striker/midfielder of kickoff side on the ball
    const candidates = this.activePlayers(kickoffSide).filter((p) => p.input.primaryPos !== 'GK');
    const taker = candidates[candidates.length - 1] ?? candidates[0];
    if (taker) {
      taker.x = PITCH_LENGTH / 2 + (kickoffSide === 'HOME' ? -8 : 8);
      taker.y = PITCH_WIDTH / 2;
      this.ball.ownerId = taker.input.id;
      this.ball.lastTouchSide = kickoffSide;
      taker.actionCooldown = 4;
    }
  }

  applyTacticPatch(side: TeamSide, patch: LiveTacticPatch) {
    const t = side === 'HOME' ? this.homeTactic : this.awayTactic;
    Object.assign(t, patch);
  }

  applySubstitution(req: SubstitutionRequest): boolean {
    if (this.subsUsed[req.side] >= 5) return false;
    const outP = this.activePlayers(req.side).find((p) => p.input.id === req.outPlayerId);
    const bench = req.side === 'HOME' ? this.benchHome : this.benchAway;
    const inIdx = bench.findIndex((p) => p.id === req.inPlayerId);
    if (!outP || inIdx === -1) return false;

    const inInput = bench.splice(inIdx, 1)[0];
    // Inherit tactical slot coords & role from subbed-out player
    inInput.slotIndex = outP.input.slotIndex;
    inInput.role = outP.input.role;
    inInput.duty = outP.input.duty;
    inInput.inPosX = outP.input.inPosX;
    inInput.inPosY = outP.input.inPosY;
    inInput.outPosX = outP.input.outPosX;
    inInput.outPosY = outP.input.outPosY;
    inInput.instructions = { ...outP.input.instructions };

    outP.subbedOutTick = this.tick;
    if (this.ball.ownerId === outP.input.id) {
      this.ball.ownerId = null;
    }

    const newRp = this.createRuntimePlayer(inInput, req.side, this.tick);
    newRp.x = outP.x;
    newRp.y = outP.y;
    this.players.push(newRp);
    this.subsUsed[req.side]++;

    this.emitEvent(
      'SUBSTITUTION',
      req.side,
      inInput.id,
      outP.input.id,
      outP.x,
      outP.y,
      `换人调整：${inInput.nameZh || inInput.name} 替补登场，换下 ${outP.input.nameZh || outP.input.name}`
    );
    return true;
  }

  private currentMinute(): number {
    return Math.min(90, Math.floor((this.tick * SIM_TICK_SECONDS) / 60));
  }

  private currentSecond(): number {
    return Math.floor((this.tick * SIM_TICK_SECONDS) % 60);
  }

  private emitEvent(
    type: MatchEventType,
    teamSide: TeamSide | 'NEUTRAL',
    primaryPlayerId: string | null,
    secondaryPlayerId: string | null,
    posX: number,
    posY: number,
    description: string,
    xg?: number
  ) {
    this.events.push({
      sequence: ++this.eventSeq,
      tick: this.tick,
      minute: this.currentMinute(),
      second: this.currentSecond(),
      type,
      teamSide,
      primaryPlayerId,
      secondaryPlayerId,
      posX: Math.round(posX),
      posY: Math.round(posY),
      xg,
      description,
    });
  }

  /** Advance simulation by N ticks (10 ticks = 1.0s match time) */
  step(ticks = 1): MatchFrame {
    for (let i = 0; i < ticks; i++) {
      if (this.phase === 'FINISHED') break;
      this.stepSingleTick();
    }
    return this.getFrame();
  }

  /** Run entire match to completion (used by batch tests & instant sim) */
  runToEnd(): MatchResultSummary {
    while (this.phase !== 'FINISHED') {
      this.stepSingleTick();
    }
    return this.getResultSummary();
  }

  private stepSingleTick() {
    this.tick++;

    // Halftime transition
    if (this.tick === TICKS_PER_HALF && this.phase === 'FIRST_HALF') {
      this.phase = 'SECOND_HALF';
      this.emitEvent('HALFTIME', 'NEUTRAL', null, null, PITCH_LENGTH / 2, PITCH_WIDTH / 2, '半场哨响，进入下半场！');
      this.setupKickoff('AWAY');
      return;
    }

    // Fulltime transition
    if (this.tick >= TOTAL_TICKS) {
      this.phase = 'FINISHED';
      this.finalizeRatingsAndMinutes();
      this.emitEvent(
        'FULLTIME',
        'NEUTRAL',
        null,
        null,
        PITCH_LENGTH / 2,
        PITCH_WIDTH / 2,
        `全场比赛结束！比分 ${this.stats.home.goals} - ${this.stats.away.goals}`
      );
      return;
    }

    if (this.pauseTicks > 0) {
      this.pauseTicks--;
      return;
    }

    // Possession accounting
    const owner = this.getPlayerById(this.ball.ownerId);
    const activeSide = owner?.side ?? this.ball.lastTouchSide;
    if (activeSide === 'HOME') this.stats.home.possessionTicks++;
    else if (activeSide === 'AWAY') this.stats.away.possessionTicks++;

    const totalPoss = this.stats.home.possessionTicks + this.stats.away.possessionTicks;
    if (totalPoss > 0) {
      this.stats.home.possessionPct = Number(((this.stats.home.possessionTicks / totalPoss) * 100).toFixed(1));
      this.stats.away.possessionPct = Number((100 - this.stats.home.possessionPct).toFixed(1));
    }

    // 1. Update ball physics (if loose / in flight)
    if (!owner) {
      this.updateFreeBall();
    } else {
      // Ball follows carrier slightly in front of facing
      this.ball.x = clamp(owner.x + Math.cos(owner.facing) * 12, 10, PITCH_LENGTH - 10);
      this.ball.y = clamp(owner.y + Math.sin(owner.facing) * 12, 10, PITCH_WIDTH - 10);
      this.ball.z = 0;
      this.ball.vx = owner.vx;
      this.ball.vy = owner.vy;
    }

    // 2. Carrier decision & defensive contest
    const currentOwner = this.getPlayerById(this.ball.ownerId);
    if (currentOwner) {
      if (currentOwner.actionCooldown > 0) {
        currentOwner.actionCooldown--;
      } else {
        this.decideCarrierAction(currentOwner);
      }
      this.resolveDefensiveContest(currentOwner);
    }

    // 3. Move all 22 active players according to tactics, ball & role
    this.updateAllPlayersMovement();

    // 4. Periodic heatmap & rare injury check (every 10 ticks = 1s)
    if (this.tick % 10 === 0) {
      for (const p of this.activePlayers()) {
        const bx = clamp(Math.floor((p.x / PITCH_LENGTH) * 8), 0, 7);
        const by = clamp(Math.floor((p.y / PITCH_WIDTH) * 5), 0, 4);
        p.stats.heatmapBins[by * 8 + bx]++;
        p.stats.staminaEnd = Math.round(p.stamina);
      }
      this.checkRareInjury();
    }
  }

  private updateFreeBall() {
    const dt = SIM_TICK_SECONDS;
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.z = Math.max(0, this.ball.z + this.ball.vz * dt);
    if (this.ball.z > 0) this.ball.vz -= 98 * dt;
    else this.ball.vz = 0;

    // Ground/air drag
    const drag = this.ball.z > 2 ? 0.992 : 0.972;
    this.ball.vx *= drag;
    this.ball.vy *= drag;

    // Check shot reaching goal line
    if (this.ball.isShotInFlight) {
      const attackingRight = this.ball.shotSide === 'HOME';
      const reachedGoalLine = attackingRight ? this.ball.x >= PITCH_LENGTH - 8 : this.ball.x <= 8;
      if (reachedGoalLine) {
        this.resolveShotAtGoalLine();
        return;
      }
    }

    // Check out of bounds (touchlines & goal lines)
    if (this.ball.y < 0 || this.ball.y > PITCH_WIDTH) {
      const throwSide: TeamSide = this.ball.lastTouchSide === 'HOME' ? 'AWAY' : 'HOME';
      this.ball.y = clamp(this.ball.y, 12, PITCH_WIDTH - 12);
      this.ball.x = clamp(this.ball.x, 40, PITCH_LENGTH - 40);
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.isShotInFlight = false;
      this.ball.passTargetId = null;
      const taker = this.findNearestPlayer(throwSide, this.ball.x, this.ball.y, true);
      if (taker) {
        taker.x = this.ball.x;
        taker.y = this.ball.y;
        this.ball.ownerId = taker.input.id;
        this.ball.lastTouchSide = throwSide;
        taker.actionCooldown = 5;
      }
      return;
    }

    if (this.ball.x < 0 || this.ball.x > PITCH_LENGTH) {
      const atRightGoal = this.ball.x > PITCH_LENGTH;
      const defendingSide: TeamSide = atRightGoal ? 'AWAY' : 'HOME';
      const attackingSide: TeamSide = atRightGoal ? 'HOME' : 'AWAY';
      this.ball.isShotInFlight = false;
      this.ball.passTargetId = null;

      if (this.ball.lastTouchSide === defendingSide) {
        // Corner kick
        const teamStats = attackingSide === 'HOME' ? this.stats.home : this.stats.away;
        teamStats.corners++;
        this.setupCornerKick(attackingSide, this.ball.y < PITCH_WIDTH / 2 ? 'TOP' : 'BOTTOM');
      } else {
        // Goal kick
        this.setupGoalKick(defendingSide);
      }
      return;
    }

    // Check ball reception or interception by any player
    const active = this.activePlayers();
    for (const p of active) {
      // Prevent passer immediately re-catching own pass within 3 ticks
      if (p.input.id === this.ball.lastPasserId && this.tick - this.ball.lastPassTick < 4) continue;

      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      const reach = p.input.primaryPos === 'GK' ? 30 : 21;
      if (d <= reach && this.ball.z < 26) {
        if (this.ball.isShotInFlight && p.side === this.ball.shotSide) continue;

        if (this.ball.isShotInFlight && p.side !== this.ball.shotSide) {
          // Blocked shot by defender or GK intercept
          if (p.input.primaryPos === 'GK') {
            this.resolveShotAtGoalLine();
            return;
          }
          const blockChance = 0.25 + (p.input.attributes.positioning + p.input.attributes.anticipation) / 80;
          if (this.rng.next() < blockChance) {
            this.ball.isShotInFlight = false;
            this.ball.ownerId = p.input.id;
            this.ball.lastTouchSide = p.side;
            p.stats.interceptions++;
            (p.side === 'HOME' ? this.stats.home : this.stats.away).interceptions++;
            p.actionCooldown = 4;
            return;
          }
          continue;
        }

        // Normal pass reception or interception
        const isIntendedTeam = p.side === this.ball.lastTouchSide;
        if (isIntendedTeam) {
          this.ball.ownerId = p.input.id;
          this.ball.passTargetId = null;
          p.action = 'DRIBBLING';
          p.actionCooldown = 14;
          // Credit completed pass
          const passer = this.getPlayerById(this.ball.lastPasserId);
          if (passer && passer.side === p.side) {
            passer.stats.passesCompleted++;
            (p.side === 'HOME' ? this.stats.home : this.stats.away).passesCompleted++;
          }
          return;
        } else {
          // Interception check
          const interceptSkill = (p.input.attributes.anticipation + p.input.attributes.positioning + p.input.attributes.agility) / 60;
          if (this.rng.next() < 0.38 + interceptSkill * 0.45) {
            this.ball.ownerId = p.input.id;
            this.ball.lastTouchSide = p.side;
            this.ball.passTargetId = null;
            p.stats.interceptions++;
            (p.side === 'HOME' ? this.stats.home : this.stats.away).interceptions++;
            p.action = 'DRIBBLING';
            p.actionCooldown = 16;
            return;
          }
        }
      }
    }
  }

  private resolveShotAtGoalLine() {
    const side = this.ball.shotSide ?? 'HOME';
    const defSide: TeamSide = side === 'HOME' ? 'AWAY' : 'HOME';
    const atkStats = side === 'HOME' ? this.stats.home : this.stats.away;
    const defStats = defSide === 'HOME' ? this.stats.home : this.stats.away;
    const shooter = this.getPlayerById(this.ball.shotShooterId);
    const assister = this.getPlayerById(this.ball.shotAssisterId);
    const gk = this.activePlayers(defSide).find((p) => p.input.primaryPos === 'GK');

    this.ball.isShotInFlight = false;
    const onTarget = this.ball.shotTargetY >= GOAL_Y_MIN && this.ball.shotTargetY <= GOAL_Y_MAX;

    if (!onTarget) {
      this.setupGoalKick(defSide);
      return;
    }

    atkStats.shotsOnTarget++;
    if (shooter) shooter.stats.shotsOnTarget++;

    // Goal probability derives from environmental xG, shooter finishing/composure, and GK reflexes/handling/positioning
    const shooterSkill = shooter
      ? (shooter.input.attributes.finishing * 0.55 + shooter.input.attributes.composure * 0.3 + shooter.input.attributes.technique * 0.15) / 20
      : 0.55;
    const gkSkill = gk
      ? (gk.input.attributes.gkReflexes * 0.4 + gk.input.attributes.gkHandling * 0.25 + gk.input.attributes.gkPositioning * 0.2 + gk.input.attributes.gkOneOnOnes * 0.15) / 20
      : 0.55;

    // Calibrated so average EPL match yields ~2.5-3.0 total goals & ~20-26 total shots
    const skillAdj = (shooterSkill - gkSkill) * 0.22;
    const goalProb = clamp(this.ball.shotXg * 0.72 + skillAdj, 0.03, 0.68);

    if (this.rng.next() < goalProb) {
      // GOAL!
      atkStats.goals++;
      if (shooter) shooter.stats.goals++;
      if (assister && assister.input.id !== shooter?.input.id) {
        assister.stats.assists++;
      }
      this.emitEvent(
        'GOAL',
        side,
        shooter?.input.id ?? null,
        assister?.input.id ?? null,
        side === 'HOME' ? PITCH_LENGTH - 15 : 15,
        this.ball.shotTargetY,
        `⚽ 球进了！${shooter?.stats.name ?? '球员'} 破门得分！${assister && assister.input.id !== shooter?.input.id ? `（助攻：${assister.stats.name}）` : ''} [xG ${this.ball.shotXg.toFixed(2)}]`,
        this.ball.shotXg
      );
      this.pauseTicks = 15;
      this.setupKickoff(defSide);
    } else {
      // GK SAVE!
      defStats.saves++;
      if (gk) {
        gk.stats.saves++;
        gk.action = 'GK_SAVE';
      }
      this.emitEvent(
        'SAVE',
        defSide,
        gk?.input.id ?? null,
        shooter?.input.id ?? null,
        defSide === 'AWAY' ? PITCH_LENGTH - 30 : 30,
        this.ball.shotTargetY,
        `🧤 精彩扑救！${gk?.stats.name ?? '门将'} 化解了 ${shooter?.stats.name ?? '对手'} 的威胁射门！`
      );
      // 30% parry out for corner, 70% GK catches
      if (this.rng.next() < 0.30) {
        atkStats.corners++;
        this.setupCornerKick(side, this.ball.shotTargetY < PITCH_WIDTH / 2 ? 'TOP' : 'BOTTOM');
      } else if (gk) {
        this.ball.ownerId = gk.input.id;
        this.ball.lastTouchSide = defSide;
        this.ball.vx = 0;
        this.ball.vy = 0;
        gk.actionCooldown = 10;
      } else {
        this.setupGoalKick(defSide);
      }
    }
  }

  private setupGoalKick(side: TeamSide) {
    const gk = this.activePlayers(side).find((p) => p.input.primaryPos === 'GK') ?? this.activePlayers(side)[0];
    if (!gk) return;
    gk.x = side === 'HOME' ? 95 : PITCH_LENGTH - 95;
    gk.y = PITCH_WIDTH / 2;
    this.ball.x = gk.x;
    this.ball.y = gk.y;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.ownerId = gk.input.id;
    this.ball.lastTouchSide = side;
    this.pauseTicks = 22;
    gk.actionCooldown = 18;
  }

  private setupCornerKick(side: TeamSide, cornerEdge: 'TOP' | 'BOTTOM') {
    const cx = side === 'HOME' ? PITCH_LENGTH - 18 : 18;
    const cy = cornerEdge === 'TOP' ? 18 : PITCH_WIDTH - 18;
    const taker = this.findNearestPlayer(side, cx, cy, true);
    if (!taker) return;
    taker.x = cx;
    taker.y = cy;
    this.ball.x = cx;
    this.ball.y = cy;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.ownerId = taker.input.id;
    this.ball.lastTouchSide = side;
    this.pauseTicks = 24;
    taker.actionCooldown = 18;
    this.emitEvent('CORNER', side, taker.input.id, null, cx, cy, `${taker.stats.name} 准备主罚角球`);
  }

  private decideCarrierAction(carrier: RuntimePlayer) {
    const side = carrier.side;
    const defSide: TeamSide = side === 'HOME' ? 'AWAY' : 'HOME';
    const tactic = this.getTactic(side);
    const attackingRight = side === 'HOME';
    const oppGoalX = attackingRight ? PITCH_LENGTH : 0;
    const oppGoalY = PITCH_WIDTH / 2;
    const distToGoal = dist(carrier.x, carrier.y, oppGoalX, oppGoalY);

    const opponents = this.activePlayers(defSide);
    const teammates = this.activePlayers(side).filter((p) => p.input.id !== carrier.input.id);

    // Nearest defender
    let nearestDefDist = 9999;
    let defendersInCone = 0;
    for (const opp of opponents) {
      const d = dist(carrier.x, carrier.y, opp.x, opp.y);
      if (d < nearestDefDist) nearestDefDist = d;
      if (opp.input.primaryPos !== 'GK') {
        const towardGoal = attackingRight ? opp.x > carrier.x : opp.x < carrier.x;
        if (towardGoal && Math.abs(opp.y - carrier.y) < 95 && d < distToGoal) {
          defendersInCone++;
        }
      }
    }

    // GK immediately distributes ball
    if (carrier.input.primaryPos === 'GK') {
      this.executePass(carrier, teammates, opponents, tactic, true);
      return;
    }

    // 1. Evaluate SHOOT
    const shootRange = carrier.input.instructions.shootMoreOften ? 430 : 370;
    if (distToGoal < shootRange) {
      const oppGk = opponents.find((o) => o.input.primaryPos === 'GK');
      const idealGkX = attackingRight ? PITCH_LENGTH - 55 : 55;
      const gkOffset = oppGk ? dist(oppGk.x, oppGk.y, idealGkX, oppGoalY) : 50;
      const shotType: ShotType =
        distToGoal < 190 && defendersInCone === 0
          ? 'ONE_ON_ONE'
          : this.ball.z > 10
          ? 'HEADER'
          : 'NORMAL';

      const xg = computeEnvironmentalXg({
        shotX: carrier.x,
        shotY: carrier.y,
        attackingRight,
        defenderDistance: nearestDefDist,
        defendersInCone,
        gkDistanceFromIdeal: gkOffset,
        shotType,
      });

      const shootThreshold =
        0.10 -
        mentalityOffset(tactic.mentality) * 0.06 -
        (carrier.input.instructions.shootMoreOften ? 0.02 : 0);

      if (xg >= shootThreshold && this.rng.next() < clamp(xg * 0.18 + 0.008, 0.012, 0.14)) {
        this.executeShot(carrier, xg, attackingRight, oppGoalX, oppGoalY);
        return;
      }
    }

    // 2. Decide between PASS vs DRIBBLE based on tempo, pressure, attributes
    const tempoFactor = tactic.tempo / 100; // higher tempo -> faster pass
    const pressureUrgency = nearestDefDist < 70 ? 0.45 : nearestDefDist < 120 ? 0.24 : 0.08;
    const dribbleBias =
      (carrier.input.attributes.dribbling + carrier.input.attributes.pace) / 40 +
      (carrier.input.instructions.dribbleMore ? 0.18 : 0);
    const passProb = clamp(0.42 + tempoFactor * 0.22 + pressureUrgency - dribbleBias * 0.22, 0.22, 0.88);

    if (this.rng.next() < passProb) {
      const passed = this.executePass(carrier, teammates, opponents, tactic, false);
      if (passed) return;
    }

    // 3. Otherwise DRIBBLE forward / into open lane
    carrier.action = 'DRIBBLING';
    const goalAngle = Math.atan2(oppGoalY - carrier.y, oppGoalX - carrier.x);
    const jitter = this.rng.range(-0.45, 0.45);
    carrier.facing = goalAngle + jitter;
    carrier.actionCooldown = Math.max(12, Math.round(28 - tempoFactor * 10));
  }

  private executeShot(
    shooter: RuntimePlayer,
    xg: number,
    attackingRight: boolean,
    oppGoalX: number,
    oppGoalY: number
  ) {
    const side = shooter.side;
    const atkStats = side === 'HOME' ? this.stats.home : this.stats.away;
    atkStats.shots++;
    atkStats.xg = Number((atkStats.xg + xg).toFixed(3));
    shooter.stats.shots++;
    shooter.stats.xg = Number((shooter.stats.xg + xg).toFixed(3));

    const assister =
      this.ball.lastPasserId && this.tick - this.ball.lastPassTick < 45
        ? this.getPlayerById(this.ball.lastPasserId)
        : undefined;
    if (assister && assister.side === side && assister.input.id !== shooter.input.id) {
      assister.stats.xa = Number((assister.stats.xa + xg * 0.85).toFixed(3));
      atkStats.xa = Number((atkStats.xa + xg * 0.85).toFixed(3));
    }

    // Accuracy spread based on finishing + composure + stamina
    const fatiguePenalty = shooter.stamina < 45 ? (45 - shooter.stamina) * 0.6 : 0;
    const accuracySkill = (shooter.input.attributes.finishing + shooter.input.attributes.composure) / 40;
    const spread = (95 - accuracySkill * 48) + fatiguePenalty;
    const targetY = oppGoalY + this.rng.gaussian(0, spread);

    const shotSpeed = 420 + shooter.input.attributes.technique * 6;
    const angle = Math.atan2(targetY - shooter.y, oppGoalX - shooter.x);

    this.ball.ownerId = null;
    this.ball.vx = Math.cos(angle) * shotSpeed;
    this.ball.vy = Math.sin(angle) * shotSpeed;
    this.ball.vz = 14;
    this.ball.isShotInFlight = true;
    this.ball.shotShooterId = shooter.input.id;
    this.ball.shotAssisterId = assister?.input.id ?? null;
    this.ball.shotSide = side;
    this.ball.shotXg = xg;
    this.ball.shotTargetY = targetY;

    shooter.action = 'SHOOTING';
    shooter.facing = angle;
    shooter.actionCooldown = 10;

    this.emitEvent(
      'SHOT',
      side,
      shooter.input.id,
      assister?.input.id ?? null,
      shooter.x,
      shooter.y,
      `${shooter.stats.name} 起脚射门！(xG ${xg.toFixed(2)})`,
      xg
    );
  }

  private executePass(
    passer: RuntimePlayer,
    teammates: RuntimePlayer[],
    opponents: RuntimePlayer[],
    tactic: TacticConfig,
    isGkDistribution: boolean
  ): boolean {
    if (teammates.length === 0) return false;
    const attackingRight = passer.side === 'HOME';
    const directness = tactic.passingDirectness / 100; // 0 short -> 1 direct/long

    // Offside line (2nd deepest opponent)
    const oppXs = opponents.map((o) => o.x).sort((a, b) => (attackingRight ? b - a : a - b));
    const offsideLineX = oppXs[1] ?? (attackingRight ? PITCH_LENGTH - 150 : 150);

    let bestTarget: RuntimePlayer | null = null;
    let bestScore = -9999;

    for (const mate of teammates) {
      if (!isGkDistribution && mate.input.primaryPos === 'GK' && this.rng.next() > 0.12) continue;
      const d = dist(passer.x, passer.y, mate.x, mate.y);
      if (d < 45 || d > 760) continue;

      // Forward progression
      const progress = attackingRight ? mate.x - passer.x : passer.x - mate.x;
      // Openness (distance to nearest opponent)
      let mateNearestOpp = 9999;
      for (const opp of opponents) {
        const od = dist(mate.x, mate.y, opp.x, opp.y);
        if (od < mateNearestOpp) mateNearestOpp = od;
      }

      // Preferred distance curve based on passingDirectness
      const idealDist = 140 + directness * 280;
      const distPenalty = Math.abs(d - idealDist) * 0.16;

      // Wing preference
      const isWide = mate.y < PITCH_WIDTH * 0.25 || mate.y > PITCH_WIDTH * 0.75;
      const wingBonus =
        tactic.wingStrategy === 'CENTRAL'
          ? isWide ? -18 : 12
          : tactic.wingStrategy === 'OVERLAP' || tactic.wingStrategy === 'UNDERLAP'
          ? isWide ? 18 : 0
          : 0;

      // Offside risk penalty
      const inOppHalf = attackingRight ? mate.x > PITCH_LENGTH / 2 : mate.x < PITCH_LENGTH / 2;
      const isOffside = inOppHalf && (attackingRight ? mate.x > offsideLineX + 12 && mate.x > passer.x : mate.x < offsideLineX - 12 && mate.x < passer.x);
      const offsidePenalty = isOffside ? 80 : 0;

      const score =
        progress * (0.28 + directness * 0.25) +
        Math.min(140, mateNearestOpp) * 0.85 -
        distPenalty +
        wingBonus -
        offsidePenalty +
        this.rng.range(-25, 25);

      if (score > bestScore) {
        bestScore = score;
        bestTarget = mate;
      }
    }

    if (!bestTarget) return false;

    // Check offside whistle on forward pass
    const inOppHalf = attackingRight ? bestTarget.x > PITCH_LENGTH / 2 : bestTarget.x < PITCH_LENGTH / 2;
    const isActuallyOffside =
      inOppHalf &&
      (attackingRight
        ? bestTarget.x > offsideLineX + 16 && bestTarget.x > passer.x
        : bestTarget.x < offsideLineX - 16 && bestTarget.x < passer.x);

    if (isActuallyOffside && this.rng.next() < 0.45) {
      const atkStats = passer.side === 'HOME' ? this.stats.home : this.stats.away;
      atkStats.offsides++;
      this.emitEvent(
        'OFFSIDE',
        passer.side,
        bestTarget.input.id,
        passer.input.id,
        bestTarget.x,
        bestTarget.y,
        `🚩 越位！${bestTarget.stats.name} 前插稍早。`
      );
      const defSide: TeamSide = passer.side === 'HOME' ? 'AWAY' : 'HOME';
      const taker = this.findNearestPlayer(defSide, bestTarget.x, bestTarget.y, false);
      if (taker) {
        this.ball.ownerId = taker.input.id;
        this.ball.lastTouchSide = defSide;
        taker.actionCooldown = 6;
      }
      return true;
    }

    // Execute pass vector with attribute-based precision
    const d = dist(passer.x, passer.y, bestTarget.x, bestTarget.y);
    const passSkill = (passer.input.attributes.passing * 0.6 + passer.input.attributes.vision * 0.25 + passer.input.attributes.technique * 0.15) / 20;
    const fatigueFactor = passer.stamina < 45 ? 1.45 : 1.0;
    const errorMag = (1 - passSkill) * (d * 0.11) * fatigueFactor;

    const leadX = bestTarget.x + bestTarget.vx * 0.35 + this.rng.gaussian(0, errorMag);
    const leadY = bestTarget.y + bestTarget.vy * 0.35 + this.rng.gaussian(0, errorMag);
    const passSpeed = clamp(240 + d * 0.42, 230, 440);
    const angle = Math.atan2(leadY - passer.y, leadX - passer.x);

    this.ball.ownerId = null;
    this.ball.lastTouchSide = passer.side;
    this.ball.lastPasserId = passer.input.id;
    this.ball.lastPassTick = this.tick;
    this.ball.passTargetId = bestTarget.input.id;
    this.ball.vx = Math.cos(angle) * passSpeed;
    this.ball.vy = Math.sin(angle) * passSpeed;
    this.ball.vz = d > 360 ? 22 : 0;

    passer.stats.passesAttempted++;
    (passer.side === 'HOME' ? this.stats.home : this.stats.away).passesAttempted++;
    passer.action = 'PASSING';
    passer.facing = angle;
    passer.actionCooldown = 8;
    return true;
  }

  private resolveDefensiveContest(carrier: RuntimePlayer) {
    const defSide: TeamSide = carrier.side === 'HOME' ? 'AWAY' : 'HOME';
    const defTactic = this.getTactic(defSide);
    const pressFactor = defTactic.pressingIntensity / 100;

    const nearestDef = this.findNearestPlayer(defSide, carrier.x, carrier.y, true);
    if (!nearestDef || nearestDef.actionCooldown > 0) return;

    const d = dist(carrier.x, carrier.y, nearestDef.x, nearestDef.y);
    const tackleDist = 20 + pressFactor * 10;
    if (d > tackleDist) return;

    // Attempt tackle
    const defSkill =
      (nearestDef.input.attributes.tackling * 0.45 +
        nearestDef.input.attributes.anticipation * 0.25 +
        nearestDef.input.attributes.strength * 0.15 +
        nearestDef.input.attributes.positioning * 0.15) /
      20;
    const carrierSkill =
      (carrier.input.attributes.dribbling * 0.4 +
        carrier.input.attributes.balance * 0.25 +
        carrier.input.attributes.agility * 0.2 +
        carrier.input.attributes.strength * 0.15) /
      20;

    const tackleSuccessProb = clamp(0.24 + (defSkill - carrierSkill) * 0.35 + pressFactor * 0.08, 0.08, 0.55);
    nearestDef.action = 'TACKLING';
    nearestDef.actionCooldown = 14;

    if (this.rng.next() < tackleSuccessProb) {
      // Clean tackle!
      this.ball.ownerId = nearestDef.input.id;
      this.ball.lastTouchSide = defSide;
      nearestDef.stats.tackles++;
      (defSide === 'HOME' ? this.stats.home : this.stats.away).tackles++;
      carrier.actionCooldown = 12;
      return;
    }

    // Foul check
    const aggressionFactor =
      (nearestDef.input.attributes.aggression / 20) * 0.04 +
      (nearestDef.input.instructions.tackleHarder ? 0.025 : 0) +
      pressFactor * 0.015;

    if (this.rng.next() < aggressionFactor) {
      nearestDef.stats.fouls++;
      const defStats = defSide === 'HOME' ? this.stats.home : this.stats.away;
      defStats.fouls++;

      // Check penalty box
      const inOppBox =
        carrier.side === 'HOME'
          ? carrier.x >= PITCH_LENGTH - PENALTY_BOX_DEPTH &&
            Math.abs(carrier.y - PITCH_WIDTH / 2) <= PENALTY_BOX_HALF_W
          : carrier.x <= PENALTY_BOX_DEPTH &&
            Math.abs(carrier.y - PITCH_WIDTH / 2) <= PENALTY_BOX_HALF_W;

      this.emitEvent(
        'FOUL',
        defSide,
        nearestDef.input.id,
        carrier.input.id,
        carrier.x,
        carrier.y,
        `犯规！${nearestDef.stats.name} 放倒了 ${carrier.stats.name}。`
      );

      // Card check
      const cardRoll = this.rng.next();
      if (cardRoll < 0.014) {
        nearestDef.isSentOff = true;
        nearestDef.stats.redCards = 1;
        defStats.redCards++;
        this.emitEvent(
          'RED_CARD',
          defSide,
          nearestDef.input.id,
          carrier.input.id,
          carrier.x,
          carrier.y,
          `🟥 直接红牌！${nearestDef.stats.name} 恶意犯规被罚下场！`
        );
      } else if (cardRoll < 0.18) {
        nearestDef.yellowCards++;
        nearestDef.stats.yellowCards++;
        defStats.yellowCards++;
        if (nearestDef.yellowCards >= 2) {
          nearestDef.isSentOff = true;
          nearestDef.stats.redCards = 1;
          defStats.redCards++;
          this.emitEvent(
            'RED_CARD',
            defSide,
            nearestDef.input.id,
            carrier.input.id,
            carrier.x,
            carrier.y,
            `🟨🟥 两黄变一红！${nearestDef.stats.name} 被罚离场！`
          );
        } else {
          this.emitEvent(
            'YELLOW_CARD',
            defSide,
            nearestDef.input.id,
            carrier.input.id,
            carrier.x,
            carrier.y,
            `🟨 黄牌警告！${nearestDef.stats.name} 因战术犯规染黄。`
          );
        }
      }

      if (inOppBox) {
        this.executePenaltyKick(carrier.side);
      } else {
        // Free kick restarts smoothly with fouled team keeping possession
        carrier.actionCooldown = 8;
      }
    }
  }

  private executePenaltyKick(atkSide: TeamSide) {
    const attackers = this.activePlayers(atkSide).filter((p) => p.input.primaryPos !== 'GK');
    const taker =
      [...attackers].sort((a, b) => b.input.attributes.penalty - a.input.attributes.penalty)[0] ??
      attackers[0];
    if (!taker) return;

    const spotX = atkSide === 'HOME' ? PITCH_LENGTH - 165 : 165;
    const spotY = PITCH_WIDTH / 2;
    taker.x = spotX;
    taker.y = spotY;
    this.emitEvent('PENALTY', atkSide, taker.input.id, null, spotX, spotY, `点球！${taker.stats.name} 站在十二码点前！`, 0.78);
    this.executeShot(taker, 0.78, atkSide === 'HOME', atkSide === 'HOME' ? PITCH_LENGTH : 0, PITCH_WIDTH / 2);
  }

  private updateAllPlayersMovement() {
    const dt = SIM_TICK_SECONDS;
    const owner = this.getPlayerById(this.ball.ownerId);
    const ballSide = owner?.side ?? this.ball.lastTouchSide ?? 'HOME';

    // Identify nearest 2 pressers of defending side
    const defSide: TeamSide = ballSide === 'HOME' ? 'AWAY' : 'HOME';
    const defTactic = this.getTactic(defSide);
    const defOutfield = this.activePlayers(defSide).filter((p) => p.input.primaryPos !== 'GK');
    defOutfield.sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
    const primaryPresserId = defOutfield[0]?.input.id ?? null;
    const secondaryPresserId = defTactic.pressingIntensity >= 65 ? defOutfield[1]?.input.id ?? null : null;

    // If ball is loose, nearest player of attacking side chases it
    let looseChaserHome: string | null = null;
    let looseChaserAway: string | null = null;
    if (!owner) {
      looseChaserHome = this.findNearestPlayer('HOME', this.ball.x, this.ball.y, true)?.input.id ?? null;
      looseChaserAway = this.findNearestPlayer('AWAY', this.ball.x, this.ball.y, true)?.input.id ?? null;
    }

    for (const p of this.activePlayers()) {
      const isHome = p.side === 'HOME';
      const tactic = this.getTactic(p.side);
      const inPossession = ballSide === p.side;

      // 1. Determine target coordinates
      let targetX: number;
      let targetY: number;
      let sprinting = false;

      if (p.input.id === this.ball.ownerId) {
        // Ball carrier moves along facing direction
        targetX = clamp(p.x + Math.cos(p.facing) * 90, 35, PITCH_LENGTH - 35);
        targetY = clamp(p.y + Math.sin(p.facing) * 90, 35, PITCH_WIDTH - 35);
        sprinting = p.input.attributes.pace >= 13;
      } else if (p.input.primaryPos === 'GK') {
        // Goalkeeper dynamic positioning along bisector
        const goalX = isHome ? 32 : PITCH_LENGTH - 32;
        const ballDistFromGoal = Math.abs(this.ball.x - goalX);
        const stepOut = clamp(25 + (ballDistFromGoal / PITCH_LENGTH) * 85, 25, 110);
        targetX = isHome ? goalX + stepOut : goalX - stepOut;
        targetY = clamp(PITCH_WIDTH / 2 + (this.ball.y - PITCH_WIDTH / 2) * 0.24, GOAL_Y_MIN - 25, GOAL_Y_MAX + 25);
        p.action = 'MOVING';
      } else if (
        (!owner && (p.input.id === looseChaserHome || p.input.id === looseChaserAway)) ||
        p.input.id === this.ball.passTargetId
      ) {
        // Chase loose ball / receive pass
        targetX = clamp(this.ball.x + this.ball.vx * 0.25, 25, PITCH_LENGTH - 25);
        targetY = clamp(this.ball.y + this.ball.vy * 0.25, 25, PITCH_WIDTH - 25);
        sprinting = true;
        p.action = 'SPRINTING';
      } else if (!inPossession && (p.input.id === primaryPresserId || p.input.id === secondaryPresserId)) {
        // Active pressing based on pressingIntensity & trigger
        const pressRadius = 150 + tactic.pressingIntensity * 3.4;
        const dBall = dist(p.x, p.y, this.ball.x, this.ball.y);
        if (dBall <= pressRadius) {
          targetX = this.ball.x + (isHome ? -10 : 10);
          targetY = this.ball.y;
          sprinting = tactic.pressingIntensity >= 55;
          p.action = 'PRESSING';
        } else {
          const anchor = this.computeTacticalAnchor(p, tactic, false);
          targetX = anchor.x;
          targetY = anchor.y;
          p.action = 'MARKING';
        }
      } else {
        // Tactical off-ball movement (In Possession vs Out of Possession)
        const anchor = this.computeTacticalAnchor(p, tactic, inPossession);
        targetX = anchor.x;
        targetY = anchor.y;
        p.action = inPossession ? 'MOVING' : 'MARKING';
      }

      // 2. Compute velocity from attributes + stamina
      const staminaMul = p.stamina > 55 ? 1.0 : clamp(0.68 + (p.stamina / 55) * 0.32, 0.65, 1.0);
      const maxSpeed = (82 + p.input.attributes.pace * 3.6) * staminaMul * (sprinting ? 1.18 : 0.88);
      const accel = (120 + p.input.attributes.acceleration * 8.5) * staminaMul;

      const dx = targetX - p.x;
      const dy = targetY - p.y;
      const dTarget = Math.hypot(dx, dy);

      if (dTarget > 6) {
        const desiredVx = (dx / dTarget) * Math.min(maxSpeed, dTarget * 2.5);
        const desiredVy = (dy / dTarget) * Math.min(maxSpeed, dTarget * 2.5);
        const dvx = desiredVx - p.vx;
        const dvy = desiredVy - p.vy;
        const dvLen = Math.hypot(dvx, dvy);
        const maxDv = accel * dt;
        if (dvLen > maxDv) {
          p.vx += (dvx / dvLen) * maxDv;
          p.vy += (dvy / dvLen) * maxDv;
        } else {
          p.vx = desiredVx;
          p.vy = desiredVy;
        }
        p.facing = Math.atan2(p.vy, p.vx);
      } else {
        p.vx *= 0.7;
        p.vy *= 0.7;
      }

      p.x = clamp(p.x + p.vx * dt, 18, PITCH_LENGTH - 18);
      p.y = clamp(p.y + p.vy * dt, 18, PITCH_WIDTH - 18);

      // 3. Stamina drain (pressing & sprinting drain stamina realistically)
      const speedRatio = Math.hypot(p.vx, p.vy) / 145;
      const pressDrain = !inPossession ? (tactic.pressingIntensity / 100) * 0.0014 : 0.0005;
      const staminaResist = 1.28 - (p.input.attributes.stamina * 0.7 + p.input.attributes.naturalFitness * 0.3) / 36;
      const drain = (0.00045 + speedRatio * 0.0018 + pressDrain) * staminaResist;
      p.stamina = Math.max(15, p.stamina - drain);
    }
  }

  private computeTacticalAnchor(
    p: RuntimePlayer,
    tactic: TacticConfig,
    inPossession: boolean
  ): { x: number; y: number } {
    const isHome = p.side === 'HOME';
    const normX = inPossession ? p.input.inPosX : p.input.outPosX;
    const normY = inPossession ? p.input.inPosY : p.input.outPosY;

    // Mentality & Defensive Line shifts
    const mentShift = mentalityOffset(tactic.mentality);
    const lineShift = ((tactic.defensiveLine - 50) / 50) * 0.10;
    const dutyShift = p.input.duty === 'ATTACK' ? 0.05 : p.input.duty === 'DEFEND' ? -0.05 : 0;

    // Ball position gravity (compact team block shifts with ball)
    const ballNormX = isHome ? this.ball.x / PITCH_LENGTH : 1 - this.ball.x / PITCH_LENGTH;
    const ballNormY = isHome ? this.ball.y / PITCH_WIDTH : 1 - this.ball.y / PITCH_WIDTH;

    let effX = normX + mentShift * 0.55 + (inPossession ? dutyShift : lineShift);
    effX = effX * 0.62 + ballNormX * 0.38;
    effX = clamp(effX, 0.08, 0.94);

    // Width modulation
    const widthScale = 0.75 + (tactic.width / 100) * 0.50;
    let effY = 0.5 + (normY - 0.5) * widthScale;
    effY = effY * 0.74 + ballNormY * 0.26;
    effY = clamp(effY, 0.06, 0.94);

    return {
      x: (isHome ? effX : 1 - effX) * PITCH_LENGTH,
      y: (isHome ? effY : 1 - effY) * PITCH_WIDTH,
    };
  }

  private findNearestPlayer(
    side: TeamSide,
    x: number,
    y: number,
    excludeGk: boolean
  ): RuntimePlayer | undefined {
    let best: RuntimePlayer | undefined;
    let bestD = 99999;
    for (const p of this.activePlayers(side)) {
      if (excludeGk && p.input.primaryPos === 'GK') continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private checkRareInjury() {
    // ~0.06 injuries per match on average, higher when stamina is very low
    for (const p of this.activePlayers()) {
      if (p.isInjured) continue;
      const fatigueRisk = p.stamina < 35 ? 3.0 : 1.0;
      if (this.rng.next() < 0.000006 * fatigueRisk) {
        p.isInjured = true;
        p.stamina = Math.min(p.stamina, 25);
        this.emitEvent(
          'INJURY',
          p.side,
          p.input.id,
          null,
          p.x,
          p.y,
          `🚑 ${p.stats.name} 出现肌肉不适，体能大幅下滑，建议尽快换人！`
        );
      }
    }
  }

  private finalizeRatingsAndMinutes() {
    for (const sideStats of [this.stats.home, this.stats.away]) {
      sideStats.passAccuracy =
        sideStats.passesAttempted > 0
          ? Number(((sideStats.passesCompleted / sideStats.passesAttempted) * 100).toFixed(1))
          : 0;
    }

    for (const p of this.players) {
      const endTick = p.subbedOutTick ?? TOTAL_TICKS;
      p.stats.minutesPlayed = Math.max(1, Math.round(((endTick - p.subbedInTick) * SIM_TICK_SECONDS) / 60));
      let rating = 6.4;
      rating += p.stats.goals * 1.15;
      rating += p.stats.assists * 0.75;
      rating += p.stats.saves * 0.25;
      rating += p.stats.tackles * 0.14;
      rating += p.stats.interceptions * 0.12;
      rating += p.stats.passesCompleted * 0.008;
      rating -= p.stats.fouls * 0.12;
      rating -= p.stats.yellowCards * 0.35;
      rating -= p.stats.redCards * 1.5;
      const won =
        (p.side === 'HOME' && this.stats.home.goals > this.stats.away.goals) ||
        (p.side === 'AWAY' && this.stats.away.goals > this.stats.home.goals);
      if (won) rating += 0.3;
      p.stats.rating = Number(clamp(rating, 4.0, 10.0).toFixed(1));
    }
  }

  getFrame(): MatchFrame {
    const players: PlayerFrameSnapshot[] = this.activePlayers().map((p) => ({
      id: p.input.id,
      side: p.side,
      shirtNumber: p.input.shirtNumber,
      name: p.stats.name,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      vx: Math.round(p.vx * 10) / 10,
      vy: Math.round(p.vy * 10) / 10,
      facing: Math.round(p.facing * 100) / 100,
      stamina: Math.round(p.stamina),
      action: p.action,
      hasBall: this.ball.ownerId === p.input.id,
      yellowCards: p.yellowCards,
      isSentOff: p.isSentOff,
      isInjured: p.isInjured,
      role: p.input.role,
    }));

    const ball: BallFrameSnapshot = {
      x: Math.round(this.ball.x * 10) / 10,
      y: Math.round(this.ball.y * 10) / 10,
      z: Math.round(this.ball.z * 10) / 10,
      vx: Math.round(this.ball.vx * 10) / 10,
      vy: Math.round(this.ball.vy * 10) / 10,
      vz: Math.round(this.ball.vz * 10) / 10,
      ownerId: this.ball.ownerId,
      lastTouchSide: this.ball.lastTouchSide,
    };

    return {
      tick: this.tick,
      minute: this.currentMinute(),
      second: this.currentSecond(),
      phase: this.phase,
      homeGoals: this.stats.home.goals,
      awayGoals: this.stats.away.goals,
      ball,
      players,
      stats: {
        home: { ...this.stats.home },
        away: { ...this.stats.away },
      },
      recentEvents: this.events.slice(-15),
    };
  }

  getResultSummary(): MatchResultSummary {
    return {
      engineVersion: this.engineVersion,
      seed: this.seed,
      homeGoals: this.stats.home.goals,
      awayGoals: this.stats.away.goals,
      stats: {
        home: { ...this.stats.home },
        away: { ...this.stats.away },
      },
      events: [...this.events],
      playerStats: this.players.map((p) => ({ ...p.stats })),
    };
  }
}
