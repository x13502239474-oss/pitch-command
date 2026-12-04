import type { PlayerAttributes, PositionCode } from '../types/domain.js';
import { SeededRNG } from '../utils/prng.js';

export const ATTRIBUTE_MODEL_VERSION = 'attr-v1.0';

export interface AbilityModelInput {
  externalId: string;
  primaryPos: PositionCode;
  age: number;
  baseCa: number; // 1..200
  heightCm?: number | null;
  seasonStats?: {
    appearances: number;
    minutes: number;
    goals: number;
    assists: number;
    passAccuracy: number;
    tackles: number;
    interceptions: number;
    saves: number;
    rating: number;
  } | null;
}

export interface AbilityModelOutput {
  attributes: PlayerAttributes;
  modelVersion: string;
  confidence: number;
  estimationNote: string;
}

type AttrKey = keyof PlayerAttributes;

// Position emphasis offsets (applied on top of CA-derived base value)
const POSITION_PROFILES: Record<PositionCode, Partial<Record<AttrKey, number>>> = {
  GK: {
    gkReflexes: 3.5, gkHandling: 3.2, gkOneOnOnes: 3.0, gkRushingOut: 2.2,
    gkAerialReach: 3.0, gkPositioning: 3.4, gkKicking: 2.4, gkThrowing: 2.4,
    positioning: 2.0, concentration: 2.0, composure: 1.5, decisions: 1.5,
    finishing: -8, dribbling: -6, crossing: -7, tackling: -6, marking: -6,
    pace: -4, acceleration: -3,
  },
  CB: {
    tackling: 3.0, marking: 3.0, heading: 3.0, positioning: 2.8, strength: 2.6,
    jumping: 2.6, concentration: 2.0, anticipation: 2.0, aggression: 1.5,
    passing: 0.4, composure: 1.0, finishing: -5, crossing: -3, dribbling: -2.5,
  },
  LB: {
    pace: 2.2, acceleration: 2.2, stamina: 2.6, crossing: 2.2, tackling: 1.8,
    marking: 1.5, positioning: 1.4, workRate: 2.0, passing: 1.0, dribbling: 1.0,
    finishing: -3, heading: -1,
  },
  RB: {
    pace: 2.2, acceleration: 2.2, stamina: 2.6, crossing: 2.2, tackling: 1.8,
    marking: 1.5, positioning: 1.4, workRate: 2.0, passing: 1.0, dribbling: 1.0,
    finishing: -3, heading: -1,
  },
  DM: {
    tackling: 2.4, marking: 2.0, positioning: 2.6, anticipation: 2.2, passing: 2.0,
    teamwork: 2.2, workRate: 2.2, stamina: 2.2, decisions: 2.0, strength: 1.5,
    composure: 1.6, finishing: -2.5, crossing: -1.5,
  },
  CM: {
    passing: 2.6, firstTouch: 2.0, vision: 2.0, decisions: 2.0, teamwork: 2.2,
    workRate: 2.2, stamina: 2.4, technique: 1.8, composure: 1.6, tackling: 0.8,
    anticipation: 1.4, finishing: -0.8,
  },
  AM: {
    vision: 2.8, passing: 2.6, technique: 2.6, firstTouch: 2.5, dribbling: 2.4,
    decisions: 2.2, composure: 1.8, agility: 1.8, finishing: 1.4, freeKick: 1.5,
    tackling: -3.0, marking: -3.2, heading: -2.0,
  },
  LW: {
    pace: 2.8, acceleration: 3.0, dribbling: 2.8, agility: 2.5, crossing: 2.0,
    technique: 2.2, firstTouch: 2.0, finishing: 1.5, balance: 1.6,
    tackling: -3.2, marking: -3.5, heading: -2.0,
  },
  RW: {
    pace: 2.8, acceleration: 3.0, dribbling: 2.8, agility: 2.5, crossing: 2.0,
    technique: 2.2, firstTouch: 2.0, finishing: 1.5, balance: 1.6,
    tackling: -3.2, marking: -3.5, heading: -2.0,
  },
  ST: {
    finishing: 3.2, composure: 2.4, anticipation: 2.4, firstTouch: 2.0,
    heading: 1.8, pace: 1.6, acceleration: 1.6, strength: 1.4, penalty: 2.0,
    dribbling: 1.2, technique: 1.4, tackling: -4.5, marking: -4.5, crossing: -2.0,
  },
};

const ALL_KEYS: AttrKey[] = [
  'passing', 'finishing', 'dribbling', 'firstTouch', 'crossing', 'heading',
  'tackling', 'marking', 'technique', 'freeKick', 'corners', 'penalty',
  'decisions', 'anticipation', 'vision', 'composure', 'concentration',
  'teamwork', 'leadership', 'determination', 'workRate', 'aggression', 'positioning',
  'pace', 'acceleration', 'stamina', 'strength', 'balance', 'agility', 'jumping', 'naturalFitness',
  'gkReflexes', 'gkHandling', 'gkOneOnOnes', 'gkRushingOut', 'gkAerialReach',
  'gkPositioning', 'gkKicking', 'gkThrowing',
];

const GK_KEYS = new Set<AttrKey>([
  'gkReflexes', 'gkHandling', 'gkOneOnOnes', 'gkRushingOut',
  'gkAerialReach', 'gkPositioning', 'gkKicking', 'gkThrowing',
]);

function clampAttr(v: number): number {
  return Math.max(1, Math.min(20, Math.round(v)));
}

/**
 * Generates a realistic, provenance-tracked 1-20 attribute profile.
 * Explicitly prevents naive "goals -> finishing=18" mapping by anchoring to CA,
 * position distribution, age curve, and bounded statistical adjustments.
 */
export function generatePlayerAttributes(input: AbilityModelInput): AbilityModelOutput {
  const rng = new SeededRNG(SeededRNG.hashString(`${ATTRIBUTE_MODEL_VERSION}:${input.externalId}`));
  // Map CA (80..190) -> base attribute mean (8.2..16.4)
  const baseMean = 4.0 + (Math.max(60, Math.min(195, input.baseCa)) / 200) * 12.8;
  const profile = POSITION_PROFILES[input.primaryPos] ?? {};

  // Age curves: mental peaks later, physical peaks 22-28
  const mentalAgeAdj = input.age >= 28 ? Math.min(1.5, (input.age - 26) * 0.25) : input.age < 21 ? -1.0 : 0;
  const physicalAgeAdj = input.age >= 32 ? -Math.min(3.0, (input.age - 30) * 0.55) : input.age <= 25 ? 0.4 : 0;

  // Bounded statistical refinements (max +/- 1.5 so small sample stats never break realism)
  const stats = input.seasonStats;
  const hasRichStats = Boolean(stats && stats.minutes >= 450);
  const per90Goals = hasRichStats && stats ? (stats.goals / stats.minutes) * 90 : 0;
  const per90Assists = hasRichStats && stats ? (stats.assists / stats.minutes) * 90 : 0;
  const per90Tackles = hasRichStats && stats ? (stats.tackles / stats.minutes) * 90 : 0;

  const raw: Partial<PlayerAttributes> = {};
  for (const key of ALL_KEYS) {
    if (input.primaryPos !== 'GK' && GK_KEYS.has(key)) {
      raw[key] = clampAttr(2 + rng.range(0, 3));
      continue;
    }

    let val = baseMean + (profile[key] ?? 0) + rng.gaussian(0, 0.95);

    // Age adjustments
    if (
      key === 'decisions' || key === 'composure' || key === 'positioning' ||
      key === 'leadership' || key === 'concentration' || key === 'anticipation'
    ) {
      val += mentalAgeAdj;
    }
    if (key === 'pace' || key === 'acceleration' || key === 'stamina' || key === 'agility') {
      val += physicalAgeAdj;
    }

    // Height influence on aerial/strength vs agility
    if (input.heightCm) {
      const hDelta = (input.heightCm - 180) / 10;
      if (key === 'jumping' || key === 'heading' || key === 'strength' || key === 'gkAerialReach') {
        val += hDelta * 0.9;
      }
      if (key === 'agility' || key === 'balance') {
        val -= hDelta * 0.5;
      }
    }

    // Bounded empirical statistical refinements
    if (hasRichStats && stats) {
      if (key === 'finishing') val += Math.min(1.5, per90Goals * 1.6);
      if (key === 'vision' || key === 'passing') {
        val += Math.min(1.2, per90Assists * 2.0) + (stats.passAccuracy - 0.80) * 6;
      }
      if (key === 'tackling') val += Math.min(1.4, (per90Tackles - 1.5) * 0.6);
    }

    raw[key] = clampAttr(val);
  }

  const confidence = hasRichStats ? 0.84 : 0.72;
  const estimationNote = hasRichStats
    ? `基于位置模型(${input.primaryPos})、CA锚点(${input.baseCa})、年龄曲线(${input.age}岁)与赛季统计(${stats!.minutes}分钟)综合估算`
    : `基于位置模型(${input.primaryPos})、CA锚点(${input.baseCa})与年龄曲线(${input.age}岁)估算（待Live统计进一步校准）`;

  return {
    attributes: raw as PlayerAttributes,
    modelVersion: ATTRIBUTE_MODEL_VERSION,
    confidence,
    estimationNote,
  };
}
