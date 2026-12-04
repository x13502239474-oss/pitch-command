import type { PrismaClient } from '@prisma/client';
import {
  createDefaultTacticFromFormation,
  MatchSimulationEngine,
  type LiveTacticPatch,
  type MatchFrame,
  type MatchResultSummary,
  type PlayerAttributes,
  type PositionCode,
  type PreferredFoot,
  type SimPlayerInput,
  type SimTeamInput,
  type SubstitutionRequest,
  type TacticConfig,
  type TeamSide,
} from '@pitch-command/shared';
import { generatePostMatchSocialAndPress } from '../world-simulation/social-service.js';

export interface ActiveMatchSession {
  matchId: string;
  saveId: string;
  fixtureId: string;
  userSide: TeamSide | null;
  homeTeam: SimTeamInput;
  awayTeam: SimTeamInput;
  engine: MatchSimulationEngine;
  paused: boolean;
  speed: number; // 0.5 | 1 | 2 | 4 | 8 | 16
  timer: ReturnType<typeof setInterval> | null;
  subscribers: Set<(payload: string) => void>;
  settling: boolean;
  settled: boolean;
}

export async function buildSimTeamInput(
  prisma: PrismaClient,
  saveId: string,
  gameClubId: string
): Promise<SimTeamInput> {
  const club = await prisma.gameClub.findUniqueOrThrow({
    where: { id: gameClubId },
    include: {
      players: {
        include: { attributes: true, condition: true },
        orderBy: { currentAbility: 'desc' },
      },
      tactics: {
        where: { isActive: true },
        take: 1,
      },
    },
  });

  const activeTacticRow = club.tactics[0];
  let tactic: TacticConfig;
  if (activeTacticRow) {
    tactic = activeTacticRow.lineupJson as unknown as TacticConfig;
  } else {
    const starterIds = club.players.slice(0, 11).map((p) => p.id);
    const subIds = club.players.slice(11, 20).map((p) => p.id);
    tactic = createDefaultTacticFromFormation('4-3-3', starterIds, subIds);
  }

  const playerMap = new Map(club.players.map((p) => [p.id, p]));
  const usedIds = new Set<string>();

  const toSimPlayer = (
    p: (typeof club.players)[number],
    slotIndex: number,
    slot?: TacticConfig['starters'][number]
  ): SimPlayerInput => {
    const a = p.attributes!;
    const attrs: PlayerAttributes = {
      passing: a.passing, finishing: a.finishing, dribbling: a.dribbling, firstTouch: a.firstTouch,
      crossing: a.crossing, heading: a.heading, tackling: a.tackling, marking: a.marking,
      technique: a.technique, freeKick: a.freeKick, corners: a.corners, penalty: a.penalty,
      decisions: a.decisions, anticipation: a.anticipation, vision: a.vision, composure: a.composure,
      concentration: a.concentration, teamwork: a.teamwork, leadership: a.leadership,
      determination: a.determination, workRate: a.workRate, aggression: a.aggression, positioning: a.positioning,
      pace: a.pace, acceleration: a.acceleration, stamina: a.stamina, strength: a.strength,
      balance: a.balance, agility: a.agility, jumping: a.jumping, naturalFitness: a.naturalFitness,
      gkReflexes: a.gkReflexes, gkHandling: a.gkHandling, gkOneOnOnes: a.gkOneOnOnes,
      gkRushingOut: a.gkRushingOut, gkAerialReach: a.gkAerialReach, gkPositioning: a.gkPositioning,
      gkKicking: a.gkKicking, gkThrowing: a.gkThrowing,
    };

    return {
      id: p.id,
      name: p.name,
      nameZh: p.nameZh,
      shirtNumber: p.shirtNumber ?? 99,
      primaryPos: p.primaryPos as PositionCode,
      secondaryPos: p.secondaryPos as PositionCode[],
      preferredFoot: p.preferredFoot as PreferredFoot,
      attributes: attrs,
      fitness: p.condition?.fitness ?? 90,
      morale: p.condition?.morale ?? 75,
      slotIndex,
      role: slot?.role ?? 'CM',
      duty: slot?.duty ?? 'SUPPORT',
      inPosX: slot?.inPosX ?? 0.5,
      inPosY: slot?.inPosY ?? 0.5,
      outPosX: slot?.outPosX ?? 0.4,
      outPosY: slot?.outPosY ?? 0.5,
      instructions: slot?.instructions ?? {},
    };
  };

  const starters: SimPlayerInput[] = [];
  for (let i = 0; i < 11; i++) {
    const slot = tactic.starters[i];
    let p = slot?.playerId ? playerMap.get(slot.playerId) : undefined;
    if (!p || usedIds.has(p.id) || !p.attributes) {
      p = club.players.find((cand) => !usedIds.has(cand.id) && cand.attributes);
    }
    if (!p) continue;
    usedIds.add(p.id);
    starters.push(toSimPlayer(p, i, slot));
  }

  const bench: SimPlayerInput[] = [];
  for (const subId of tactic.substitutes ?? []) {
    const p = playerMap.get(subId);
    if (p && !usedIds.has(p.id) && p.attributes) {
      usedIds.add(p.id);
      bench.push(toSimPlayer(p, -1));
    }
  }
  for (const p of club.players) {
    if (bench.length >= 9) break;
    if (!usedIds.has(p.id) && p.attributes) {
      usedIds.add(p.id);
      bench.push(toSimPlayer(p, -1));
    }
  }

  return {
    clubId: club.id,
    name: club.name,
    nameZh: club.nameZh,
    tla: club.tla,
    primaryColor: club.primaryColor,
    secondaryColor: club.secondaryColor,
    tactic,
    starters,
    bench,
  };
}

export class MatchSessionManager {
  private sessions = new Map<string, ActiveMatchSession>();

  constructor(private readonly prisma: PrismaClient) {}

  getSession(matchId: string): ActiveMatchSession | undefined {
    return this.sessions.get(matchId);
  }

  async openOrCreateMatchForFixture(saveId: string, fixtureId: string) {
    const fixture = await this.prisma.saveFixture.findUniqueOrThrow({
      where: { id: fixtureId },
      include: { homeClub: true, awayClub: true, match: true },
    });
    if (fixture.saveId !== saveId) {
      throw new Error('比赛不属于当前存档。');
    }

    if (fixture.match && fixture.match.status === 'FINISHED') {
      return { match: fixture.match, session: null };
    }

    const idempotencyKey = `fixture:${fixture.id}`;
    const seed = Math.abs(
      fixture.id.split('').reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 2025)
    );

    const match =
      fixture.match ??
      (await this.prisma.match.create({
        data: {
          saveId,
          fixtureId: fixture.id,
          seed,
          status: 'LIVE',
          idempotencyKey,
        },
      }));

    let session = this.sessions.get(match.id);
    if (!session) {
      const [homeTeam, awayTeam] = await Promise.all([
        buildSimTeamInput(this.prisma, saveId, fixture.homeClubId),
        buildSimTeamInput(this.prisma, saveId, fixture.awayClubId),
      ]);
      const engine = new MatchSimulationEngine(homeTeam, awayTeam, match.seed);
      const userSide: TeamSide | null = fixture.homeClub.isUserControlled
        ? 'HOME'
        : fixture.awayClub.isUserControlled
        ? 'AWAY'
        : null;

      session = {
        matchId: match.id,
        saveId,
        fixtureId: fixture.id,
        userSide,
        homeTeam,
        awayTeam,
        engine,
        paused: true,
        speed: 4,
        timer: null,
        subscribers: new Set(),
        settling: false,
        settled: false,
      };
      this.sessions.set(match.id, session);
      this.startLoop(session);
    }

    return { match, session };
  }

  private startLoop(session: ActiveMatchSession) {
    if (session.timer) clearInterval(session.timer);
    // 100ms wall-clock loop -> smooth streaming frames to Canvas 2D renderer
    session.timer = setInterval(async () => {
      if (session.paused || session.settled) return;

      // Speed mapping: speed=1 => 10 ticks/sec (1x real time), speed=4 => 40 ticks/sec (4x), speed=16 => 160 ticks/sec (~33s full match)
      const ticksPerInterval = Math.max(1, Math.round(session.speed * 2));
      const frame = session.engine.step(ticksPerInterval);
      this.broadcast(session, { type: 'FRAME', frame });

      if (frame.phase === 'FINISHED' && !session.settling) {
        await this.settleSession(session);
      }
    }, 100);
  }

  private broadcast(session: ActiveMatchSession, msg: unknown) {
    const text = JSON.stringify(msg);
    for (const send of session.subscribers) {
      try {
        send(text);
      } catch {
        // ignore broken socket
      }
    }
  }

  subscribe(matchId: string, send: (payload: string) => void): () => void {
    const session = this.sessions.get(matchId);
    if (!session) return () => {};
    session.subscribers.add(send);

    // Send initial metadata + current frame
    send(
      JSON.stringify({
        type: 'INIT',
        userSide: session.userSide,
        paused: session.paused,
        speed: session.speed,
        homeTeam: {
          clubId: session.homeTeam.clubId,
          nameZh: session.homeTeam.nameZh,
          tla: session.homeTeam.tla,
          primaryColor: session.homeTeam.primaryColor,
          secondaryColor: session.homeTeam.secondaryColor,
          tactic: session.homeTeam.tactic,
          bench: session.homeTeam.bench.map((b) => ({
            id: b.id,
            nameZh: b.nameZh || b.name,
            shirtNumber: b.shirtNumber,
            primaryPos: b.primaryPos,
            fitness: b.fitness,
          })),
        },
        awayTeam: {
          clubId: session.awayTeam.clubId,
          nameZh: session.awayTeam.nameZh,
          tla: session.awayTeam.tla,
          primaryColor: session.awayTeam.primaryColor,
          secondaryColor: session.awayTeam.secondaryColor,
          tactic: session.awayTeam.tactic,
          bench: session.awayTeam.bench.map((b) => ({
            id: b.id,
            nameZh: b.nameZh || b.name,
            shirtNumber: b.shirtNumber,
            primaryPos: b.primaryPos,
            fitness: b.fitness,
          })),
        },
        frame: session.engine.getFrame(),
      })
    );

    return () => {
      session.subscribers.delete(send);
    };
  }

  async handleCommand(
    matchId: string,
    cmd:
      | { type: 'PAUSE' }
      | { type: 'RESUME' }
      | { type: 'SET_SPEED'; speed: number }
      | { type: 'PATCH_TACTIC'; side: TeamSide; patch: LiveTacticPatch }
      | { type: 'SUBSTITUTE'; req: SubstitutionRequest }
      | { type: 'FINISH_NOW' }
  ): Promise<MatchFrame | null> {
    const session = this.sessions.get(matchId);
    if (!session) return null;

    switch (cmd.type) {
      case 'PAUSE':
        session.paused = true;
        this.broadcast(session, { type: 'CONTROL', paused: true, speed: session.speed });
        break;
      case 'RESUME':
        session.paused = false;
        this.broadcast(session, { type: 'CONTROL', paused: false, speed: session.speed });
        break;
      case 'SET_SPEED':
        session.speed = Math.max(0.5, Math.min(32, cmd.speed));
        this.broadcast(session, { type: 'CONTROL', paused: session.paused, speed: session.speed });
        break;
      case 'PATCH_TACTIC':
        session.engine.applyTacticPatch(cmd.side, cmd.patch);
        this.broadcast(session, { type: 'TACTIC_UPDATED', side: cmd.side, patch: cmd.patch });
        break;
      case 'SUBSTITUTE':
        session.engine.applySubstitution(cmd.req);
        this.broadcast(session, { type: 'FRAME', frame: session.engine.getFrame() });
        break;
      case 'FINISH_NOW':
        session.paused = true;
        session.engine.runToEnd();
        this.broadcast(session, { type: 'FRAME', frame: session.engine.getFrame() });
        await this.settleSession(session);
        break;
    }

    return session.engine.getFrame();
  }

  /** Idempotently settles a completed match into PostgreSQL and simulates sibling matchday AI fixtures */
  async settleSession(session: ActiveMatchSession) {
    if (session.settling || session.settled) return;
    session.settling = true;

    try {
      const summary = session.engine.getResultSummary();
      await this.persistMatchResultIdempotent(session.saveId, session.fixtureId, session.matchId, summary);
      await generatePostMatchSocialAndPress(this.prisma, session.saveId, session.matchId, summary);
      session.settled = true;
      if (session.timer) clearInterval(session.timer);
      this.broadcast(session, { type: 'SETTLED', summary });

      // Simulate remaining AI fixtures of the same matchday
      const fixture = await this.prisma.saveFixture.findUnique({ where: { id: session.fixtureId } });
      if (fixture) {
        await this.simulateRemainingMatchdayFixtures(session.saveId, fixture.matchday);
      }
    } finally {
      session.settling = false;
    }
  }

  async persistMatchResultIdempotent(
    saveId: string,
    fixtureId: string,
    matchId: string,
    summary: MatchResultSummary
  ) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.match.findUnique({ where: { id: matchId } });
      if (!existing || existing.settledAt) {
        return; // Idempotency guard: already settled
      }

      const fixture = await tx.saveFixture.findUniqueOrThrow({
        where: { id: fixtureId },
        include: { homeClub: true, awayClub: true },
      });

      await tx.match.update({
        where: { id: matchId },
        data: {
          status: 'FINISHED',
          homeGoals: summary.homeGoals,
          awayGoals: summary.awayGoals,
          homePossession: summary.stats.home.possessionPct,
          awayPossession: summary.stats.away.possessionPct,
          homeXg: summary.stats.home.xg,
          awayXg: summary.stats.away.xg,
          statsJson: summary.stats as unknown as object,
          settledAt: new Date(),
        },
      });

      await tx.saveFixture.update({
        where: { id: fixtureId },
        data: {
          status: 'FINISHED',
          homeGoals: summary.homeGoals,
          awayGoals: summary.awayGoals,
        },
      });

      if (summary.events.length > 0) {
        await tx.matchEvent.createMany({
          data: summary.events.map((e) => ({
            matchId,
            sequence: e.sequence,
            minute: e.minute,
            second: e.second,
            tick: e.tick,
            type: e.type,
            teamSide: e.teamSide,
            primaryPlayerId: e.primaryPlayerId,
            secondaryPlayerId: e.secondaryPlayerId,
            posX: e.posX,
            posY: e.posY,
            xg: e.xg,
            description: e.description,
          })),
        });
      }

      for (const ps of summary.playerStats) {
        await tx.matchPlayerStats.upsert({
          where: { matchId_gamePlayerId: { matchId, gamePlayerId: ps.playerId } },
          update: {
            minutesPlayed: ps.minutesPlayed,
            goals: ps.goals,
            assists: ps.assists,
            shots: ps.shots,
            shotsOnTarget: ps.shotsOnTarget,
            xg: ps.xg,
            xa: ps.xa,
            passesAttempted: ps.passesAttempted,
            passesCompleted: ps.passesCompleted,
            tackles: ps.tackles,
            interceptions: ps.interceptions,
            saves: ps.saves,
            fouls: ps.fouls,
            yellowCards: ps.yellowCards,
            redCards: ps.redCards,
            rating: ps.rating,
            staminaEnd: ps.staminaEnd,
            heatmapJson: ps.heatmapBins as unknown as object,
          },
          create: {
            matchId,
            gamePlayerId: ps.playerId,
            teamSide: ps.side,
            minutesPlayed: ps.minutesPlayed,
            goals: ps.goals,
            assists: ps.assists,
            shots: ps.shots,
            shotsOnTarget: ps.shotsOnTarget,
            xg: ps.xg,
            xa: ps.xa,
            passesAttempted: ps.passesAttempted,
            passesCompleted: ps.passesCompleted,
            tackles: ps.tackles,
            interceptions: ps.interceptions,
            saves: ps.saves,
            fouls: ps.fouls,
            yellowCards: ps.yellowCards,
            redCards: ps.redCards,
            rating: ps.rating,
            staminaEnd: ps.staminaEnd,
            heatmapJson: ps.heatmapBins as unknown as object,
          },
        });

        // Update player post-match fitness & recent form
        const cond = await tx.gamePlayerCondition.findUnique({ where: { gamePlayerId: ps.playerId } });
        if (cond) {
          const nextForm = [...cond.formLast5, ps.rating].slice(-5);
          await tx.gamePlayerCondition.update({
            where: { gamePlayerId: ps.playerId },
            data: {
              fitness: Math.max(55, Math.min(96, Math.round(ps.staminaEnd + 18))),
              fatigue: Math.min(85, cond.fatigue + 12),
              formLast5: nextForm,
            },
          });
        }
      }

      // Update standings for both clubs
      await this.applyStandingDelta(tx, saveId, fixture.seasonYear, fixture.homeClubId, summary.homeGoals, summary.awayGoals);
      await this.applyStandingDelta(tx, saveId, fixture.seasonYear, fixture.awayClubId, summary.awayGoals, summary.homeGoals);

      // Generate match report news if user club participated
      if (fixture.homeClub.isUserControlled || fixture.awayClub.isUserControlled) {
        const save = await tx.saveGame.findUniqueOrThrow({ where: { id: saveId } });
        await tx.gameNews.create({
          data: {
            saveId,
            gameDate: fixture.kickoffAt > save.currentDate ? fixture.kickoffAt : save.currentDate,
            category: 'MATCH_REPORT',
            title: `英超第 ${fixture.matchday} 轮战报：${fixture.homeClub.nameZh} ${summary.homeGoals}-${summary.awayGoals} ${fixture.awayClub.nameZh}`,
            body: `本场比赛控球率 ${summary.stats.home.possessionPct}% : ${summary.stats.away.possessionPct}%，射门 ${summary.stats.home.shots} : ${summary.stats.away.shots}，预期进球 xG ${summary.stats.home.xg.toFixed(2)} : ${summary.stats.away.xg.toFixed(2)}。`,
          },
        });

        await tx.saveGame.update({
          where: { id: saveId },
          data: {
            currentDate: new Date(fixture.kickoffAt.getTime() + 24 * 3600 * 1000),
            currentMatchday: Math.min(38, fixture.matchday + 1),
          },
        });
      }

      await tx.saveEvent.create({
        data: {
          saveId,
          gameDate: fixture.kickoffAt,
          type: 'MATCH_SETTLED',
          payload: {
            matchId,
            fixtureId,
            homeClub: fixture.homeClub.nameZh,
            awayClub: fixture.awayClub.nameZh,
            homeGoals: summary.homeGoals,
            awayGoals: summary.awayGoals,
          },
        },
      });
    });
  }

  private async applyStandingDelta(
    tx: Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>,
    saveId: string,
    seasonYear: number,
    clubId: string,
    gf: number,
    ga: number
  ) {
    const row = await tx.leagueStanding.findUnique({
      where: { saveId_seasonYear_gameClubId: { saveId, seasonYear, gameClubId: clubId } },
    });
    if (!row) return;
    const result = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
    const pts = result === 'W' ? 3 : result === 'D' ? 1 : 0;
    const nextForm = [...row.form, result].slice(-5);

    await tx.leagueStanding.update({
      where: { id: row.id },
      data: {
        played: row.played + 1,
        won: row.won + (result === 'W' ? 1 : 0),
        drawn: row.drawn + (result === 'D' ? 1 : 0),
        lost: row.lost + (result === 'L' ? 1 : 0),
        goalsFor: row.goalsFor + gf,
        goalsAgainst: row.goalsAgainst + ga,
        goalDifference: row.goalDifference + (gf - ga),
        points: row.points + pts,
        form: nextForm,
      },
    });
  }

  async simulateRemainingMatchdayFixtures(saveId: string, matchday: number) {
    const pending = await this.prisma.saveFixture.findMany({
      where: { saveId, matchday, status: 'SCHEDULED' },
      include: { homeClub: true, awayClub: true, match: true },
    });

    for (const f of pending) {
      if (f.homeClub.isUserControlled || f.awayClub.isUserControlled) continue;
      const seed = Math.abs(f.id.split('').reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 777));
      const match =
        f.match ??
        (await this.prisma.match.create({
          data: {
            saveId,
            fixtureId: f.id,
            seed,
            status: 'LIVE',
            idempotencyKey: `fixture:${f.id}`,
          },
        }));
      const [homeTeam, awayTeam] = await Promise.all([
        buildSimTeamInput(this.prisma, saveId, f.homeClubId),
        buildSimTeamInput(this.prisma, saveId, f.awayClubId),
      ]);
      const engine = new MatchSimulationEngine(homeTeam, awayTeam, seed);
      const summary = engine.runToEnd();
      await this.persistMatchResultIdempotent(saveId, f.id, match.id, summary);
    }
  }
}
