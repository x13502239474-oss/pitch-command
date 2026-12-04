export type PositionCode =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'DM'
  | 'CM'
  | 'AM'
  | 'LW'
  | 'RW'
  | 'ST';

export type PreferredFoot = 'right' | 'left' | 'both';

export interface PlayerAttributes {
  // Technical (1-20)
  passing: number;
  finishing: number;
  dribbling: number;
  firstTouch: number;
  crossing: number;
  heading: number;
  tackling: number;
  marking: number;
  technique: number;
  freeKick: number;
  corners: number;
  penalty: number;

  // Mental (1-20)
  decisions: number;
  anticipation: number;
  vision: number;
  composure: number;
  concentration: number;
  teamwork: number;
  leadership: number;
  determination: number;
  workRate: number;
  aggression: number;
  positioning: number;

  // Physical (1-20)
  pace: number;
  acceleration: number;
  stamina: number;
  strength: number;
  balance: number;
  agility: number;
  jumping: number;
  naturalFitness: number;

  // Goalkeeper (1-20)
  gkReflexes: number;
  gkHandling: number;
  gkOneOnOnes: number;
  gkRushingOut: number;
  gkAerialReach: number;
  gkPositioning: number;
  gkKicking: number;
  gkThrowing: number;
}

export type Mentality =
  | 'VERY_DEFENSIVE'
  | 'DEFENSIVE'
  | 'CAUTIOUS'
  | 'BALANCED'
  | 'POSITIVE'
  | 'ATTACKING'
  | 'VERY_ATTACKING';

export type PressingTrigger = 'LOW_BLOCK' | 'MID_BLOCK' | 'HIGH_PRESS' | 'GEGENPRESS';
export type TransitionAttack = 'COUNTER' | 'HOLD_SHAPE';
export type TransitionDefense = 'COUNTER_PRESS' | 'REGROUP';
export type WingStrategy = 'OVERLAP' | 'UNDERLAP' | 'MIXED' | 'CENTRAL';
export type PlayerDuty = 'DEFEND' | 'SUPPORT' | 'ATTACK';

export type PlayerRoleCode =
  | 'SK' // 门卫
  | 'GK' // 门将
  | 'BPD' // 出球中卫
  | 'CD' // 中后卫
  | 'FB' // 边后卫
  | 'WB' // 翼卫
  | 'IWB' // 内收边后卫
  | 'DM' // 后腰
  | 'DLP' // 拖后组织核心
  | 'BWM' // 抢球机器
  | 'BBM' // 全能中场
  | 'CM' // 中前卫
  | 'MEZ' // 伪边锋/梅扎拉
  | 'AP' // 前场组织核心
  | 'SS' // 影锋
  | 'W' // 传统边锋
  | 'IW' // 内切边锋
  | 'IF' // 内锋
  | 'AF' // 突前前锋
  | 'PF' // 压迫型前锋
  | 'DLF' // 拖后前锋
  | 'TF'; // 站桩中锋

export interface PlayerIndividualInstructions {
  shootMoreOften?: boolean;
  dribbleMore?: boolean;
  holdPosition?: boolean;
  roamFromPosition?: boolean;
  markTighter?: boolean;
  tackleHarder?: boolean;
  takeMoreRisks?: boolean;
  stayWider?: boolean;
  cutInside?: boolean;
}

export interface TacticalSlot {
  slotIndex: number; // 0..10 (0 is always GK)
  position: PositionCode;
  playerId: string | null;
  role: PlayerRoleCode;
  duty: PlayerDuty;
  // Normalized coordinates: x in [0, 1] (own goal -> opponent goal), y in [0, 1] (left -> right)
  inPosX: number;
  inPosY: number;
  outPosX: number;
  outPosY: number;
  instructions: PlayerIndividualInstructions;
}

export interface TacticConfig {
  id?: string;
  slotIndex: number;
  name: string;
  formationKey: string;
  inPossessionKey: string;
  outPossessionKey: string;
  mentality: Mentality;
  width: number; // 0..100
  passingDirectness: number; // 0..100
  tempo: number; // 0..100
  pressingIntensity: number; // 0..100
  defensiveLine: number; // 0..100
  pressingTrigger: PressingTrigger;
  transitionAttack: TransitionAttack;
  transitionDefense: TransitionDefense;
  wingStrategy: WingStrategy;
  setPieceFocus: string;
  familiarity: number; // 0..100
  starters: TacticalSlot[]; // length 11
  substitutes: string[]; // up to 9 playerIds
}

export interface TacticalEffectivenessReport {
  overallScore: number; // 0..100
  complexityScore: number; // 0..100
  familiarityScore: number; // 0..100
  positionalFitScore: number; // 0..100
  executionCapacityScore: number; // 0..100
  warnings: string[];
  strengths: string[];
}

// ============================================================================
// MATCH ENGINE PROTOCOL TYPES
// ============================================================================

export const PITCH_LENGTH = 1600;
export const PITCH_WIDTH = 1000;
export const ENGINE_VERSION = '1.0.0';
export const SIM_TICK_SECONDS = 0.1;

export type TeamSide = 'HOME' | 'AWAY';

export type PlayerActionState =
  | 'IDLE'
  | 'MOVING'
  | 'SPRINTING'
  | 'DRIBBLING'
  | 'PASSING'
  | 'SHOOTING'
  | 'PRESSING'
  | 'TACKLING'
  | 'MARKING'
  | 'GK_SAVE'
  | 'CELEBRATING'
  | 'INJURED';

export type MatchEventType =
  | 'KICKOFF'
  | 'PASS'
  | 'SHOT'
  | 'GOAL'
  | 'SAVE'
  | 'CORNER'
  | 'GOAL_KICK'
  | 'THROW_IN'
  | 'OFFSIDE'
  | 'FOUL'
  | 'YELLOW_CARD'
  | 'RED_CARD'
  | 'PENALTY'
  | 'SUBSTITUTION'
  | 'INJURY'
  | 'HALFTIME'
  | 'FULLTIME';

export interface SimPlayerInput {
  id: string;
  name: string;
  nameZh?: string | null;
  shirtNumber: number;
  primaryPos: PositionCode;
  secondaryPos: PositionCode[];
  preferredFoot: PreferredFoot;
  attributes: PlayerAttributes;
  fitness: number; // 0..100
  morale: number; // 0..100
  slotIndex: number; // 0..10 for starter, -1 for bench
  role: PlayerRoleCode;
  duty: PlayerDuty;
  inPosX: number;
  inPosY: number;
  outPosX: number;
  outPosY: number;
  instructions: PlayerIndividualInstructions;
}

export interface SimTeamInput {
  clubId: string;
  name: string;
  nameZh: string;
  tla: string;
  primaryColor: string;
  secondaryColor: string;
  tactic: TacticConfig;
  starters: SimPlayerInput[];
  bench: SimPlayerInput[];
}

export interface PlayerFrameSnapshot {
  id: string;
  side: TeamSide;
  shirtNumber: number;
  name: string;
  x: number; // 0..1600
  y: number; // 0..1000
  vx: number;
  vy: number;
  facing: number; // radians
  stamina: number; // 0..100
  action: PlayerActionState;
  hasBall: boolean;
  yellowCards: number;
  isSentOff: boolean;
  isInjured: boolean;
  role: PlayerRoleCode;
}

export interface BallFrameSnapshot {
  x: number;
  y: number;
  z: number; // height
  vx: number;
  vy: number;
  vz: number;
  ownerId: string | null;
  lastTouchSide: TeamSide | null;
}

export interface MatchEventRecord {
  sequence: number;
  tick: number;
  minute: number;
  second: number;
  type: MatchEventType;
  teamSide: TeamSide | 'NEUTRAL';
  primaryPlayerId: string | null;
  secondaryPlayerId: string | null;
  posX: number;
  posY: number;
  xg?: number;
  description: string;
}

export interface TeamMatchStats {
  goals: number;
  possessionTicks: number;
  possessionPct: number;
  shots: number;
  shotsOnTarget: number;
  xg: number;
  xa: number;
  passesAttempted: number;
  passesCompleted: number;
  passAccuracy: number;
  tackles: number;
  interceptions: number;
  fouls: number;
  offsides: number;
  corners: number;
  yellowCards: number;
  redCards: number;
  saves: number;
}

export interface PlayerMatchStatLine {
  playerId: string;
  side: TeamSide;
  name: string;
  shirtNumber: number;
  position: PositionCode;
  minutesPlayed: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  xg: number;
  xa: number;
  passesAttempted: number;
  passesCompleted: number;
  tackles: number;
  interceptions: number;
  saves: number;
  fouls: number;
  yellowCards: number;
  redCards: number;
  rating: number;
  staminaEnd: number;
  heatmapBins: number[]; // 8x5 = 40 spatial activity bins
}

export interface MatchFrame {
  tick: number;
  minute: number;
  second: number;
  phase: 'FIRST_HALF' | 'HALFTIME' | 'SECOND_HALF' | 'FINISHED';
  homeGoals: number;
  awayGoals: number;
  ball: BallFrameSnapshot;
  players: PlayerFrameSnapshot[];
  stats: {
    home: TeamMatchStats;
    away: TeamMatchStats;
  };
  recentEvents: MatchEventRecord[];
}

export interface MatchResultSummary {
  engineVersion: string;
  seed: number;
  homeGoals: number;
  awayGoals: number;
  stats: {
    home: TeamMatchStats;
    away: TeamMatchStats;
  };
  events: MatchEventRecord[];
  playerStats: PlayerMatchStatLine[];
}

export interface LiveTacticPatch {
  mentality?: Mentality;
  width?: number;
  passingDirectness?: number;
  tempo?: number;
  pressingIntensity?: number;
  defensiveLine?: number;
  pressingTrigger?: PressingTrigger;
  transitionAttack?: TransitionAttack;
  transitionDefense?: TransitionDefense;
  wingStrategy?: WingStrategy;
}

export interface SubstitutionRequest {
  side: TeamSide;
  outPlayerId: string;
  inPlayerId: string;
}
