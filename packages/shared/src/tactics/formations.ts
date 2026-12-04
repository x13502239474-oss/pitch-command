import type {
  PlayerAttributes,
  PlayerDuty,
  PlayerRoleCode,
  PositionCode,
  TacticConfig,
  TacticalEffectivenessReport,
  TacticalSlot,
} from '../types/domain.js';

export interface FormationTemplate {
  key: string;
  label: string;
  description: string;
  slots: Array<{
    position: PositionCode;
    role: PlayerRoleCode;
    duty: PlayerDuty;
    inPosX: number;
    inPosY: number;
    outPosX: number;
    outPosY: number;
  }>;
}

export const ROLE_LABELS_ZH: Record<PlayerRoleCode, string> = {
  GK: '门将',
  SK: '清道夫门将',
  CD: '中后卫',
  BPD: '出球中卫',
  FB: '边后卫',
  WB: '翼卫',
  IWB: '内收边后卫',
  DM: '后腰',
  DLP: '拖后组织核心',
  BWM: '抢球机器',
  BBM: '全能中场',
  CM: '中前卫',
  MEZ: '肋部中场',
  AP: '前场组织核心',
  SS: '影锋',
  W: '边锋',
  IW: '内切边锋',
  IF: '内锋',
  AF: '突前前锋',
  PF: '压迫型前锋',
  DLF: '拖后前锋',
  TF: '站桩中锋',
};

export const DUTY_LABELS_ZH: Record<PlayerDuty, string> = {
  DEFEND: '防守',
  SUPPORT: '策应',
  ATTACK: '进攻',
};

export const FORMATION_TEMPLATES: Record<string, FormationTemplate> = {
  '4-3-3': {
    key: '4-3-3',
    label: '4-3-3 控球高压',
    description: '单后腰 + 双八号位 + 三叉戟，攻守均衡且易于高位压迫',
    slots: [
      { position: 'GK', role: 'SK', duty: 'SUPPORT', inPosX: 0.08, inPosY: 0.50, outPosX: 0.06, outPosY: 0.50 },
      { position: 'LB', role: 'WB', duty: 'SUPPORT', inPosX: 0.42, inPosY: 0.14, outPosX: 0.25, outPosY: 0.18 },
      { position: 'CB', role: 'BPD', duty: 'DEFEND', inPosX: 0.28, inPosY: 0.38, outPosX: 0.21, outPosY: 0.39 },
      { position: 'CB', role: 'CD', duty: 'DEFEND', inPosX: 0.28, inPosY: 0.62, outPosX: 0.21, outPosY: 0.61 },
      { position: 'RB', role: 'FB', duty: 'SUPPORT', inPosX: 0.42, inPosY: 0.86, outPosX: 0.25, outPosY: 0.82 },
      { position: 'DM', role: 'DLP', duty: 'DEFEND', inPosX: 0.43, inPosY: 0.50, outPosX: 0.35, outPosY: 0.50 },
      { position: 'CM', role: 'BBM', duty: 'SUPPORT', inPosX: 0.58, inPosY: 0.34, outPosX: 0.46, outPosY: 0.36 },
      { position: 'CM', role: 'MEZ', duty: 'ATTACK', inPosX: 0.61, inPosY: 0.66, outPosX: 0.46, outPosY: 0.64 },
      { position: 'LW', role: 'IF', duty: 'ATTACK', inPosX: 0.76, inPosY: 0.22, outPosX: 0.56, outPosY: 0.20 },
      { position: 'RW', role: 'IW', duty: 'SUPPORT', inPosX: 0.75, inPosY: 0.78, outPosX: 0.56, outPosY: 0.80 },
      { position: 'ST', role: 'AF', duty: 'ATTACK', inPosX: 0.84, inPosY: 0.50, outPosX: 0.66, outPosY: 0.50 },
    ],
  },
  '4-2-3-1': {
    key: '4-2-3-1',
    label: '4-2-3-1 双后腰前腰',
    description: '双后腰稳固中路屏障，10号位连接锋线与两翼',
    slots: [
      { position: 'GK', role: 'SK', duty: 'DEFEND', inPosX: 0.08, inPosY: 0.50, outPosX: 0.06, outPosY: 0.50 },
      { position: 'LB', role: 'FB', duty: 'SUPPORT', inPosX: 0.40, inPosY: 0.14, outPosX: 0.24, outPosY: 0.18 },
      { position: 'CB', role: 'BPD', duty: 'DEFEND', inPosX: 0.27, inPosY: 0.38, outPosX: 0.20, outPosY: 0.39 },
      { position: 'CB', role: 'CD', duty: 'DEFEND', inPosX: 0.27, inPosY: 0.62, outPosX: 0.20, outPosY: 0.61 },
      { position: 'RB', role: 'FB', duty: 'SUPPORT', inPosX: 0.40, inPosY: 0.86, outPosX: 0.24, outPosY: 0.82 },
      { position: 'DM', role: 'DLP', duty: 'DEFEND', inPosX: 0.45, inPosY: 0.38, outPosX: 0.36, outPosY: 0.40 },
      { position: 'DM', role: 'BWM', duty: 'SUPPORT', inPosX: 0.47, inPosY: 0.62, outPosX: 0.36, outPosY: 0.60 },
      { position: 'LW', role: 'IW', duty: 'SUPPORT', inPosX: 0.72, inPosY: 0.18, outPosX: 0.48, outPosY: 0.18 },
      { position: 'AM', role: 'AP', duty: 'SUPPORT', inPosX: 0.68, inPosY: 0.50, outPosX: 0.56, outPosY: 0.50 },
      { position: 'RW', role: 'IF', duty: 'ATTACK', inPosX: 0.74, inPosY: 0.82, outPosX: 0.48, outPosY: 0.82 },
      { position: 'ST', role: 'PF', duty: 'ATTACK', inPosX: 0.84, inPosY: 0.50, outPosX: 0.66, outPosY: 0.50 },
    ],
  },
  '4-4-2': {
    key: '4-4-2',
    label: '4-4-2 经典双前锋',
    description: '两道紧凑四人防线 + 双前锋直接反击，执行门槛低且防线稳固',
    slots: [
      { position: 'GK', role: 'GK', duty: 'DEFEND', inPosX: 0.07, inPosY: 0.50, outPosX: 0.05, outPosY: 0.50 },
      { position: 'LB', role: 'FB', duty: 'DEFEND', inPosX: 0.36, inPosY: 0.16, outPosX: 0.22, outPosY: 0.18 },
      { position: 'CB', role: 'CD', duty: 'DEFEND', inPosX: 0.24, inPosY: 0.39, outPosX: 0.19, outPosY: 0.39 },
      { position: 'CB', role: 'CD', duty: 'DEFEND', inPosX: 0.24, inPosY: 0.61, outPosX: 0.19, outPosY: 0.61 },
      { position: 'RB', role: 'FB', duty: 'DEFEND', inPosX: 0.36, inPosY: 0.84, outPosX: 0.22, outPosY: 0.82 },
      { position: 'LW', role: 'W', duty: 'SUPPORT', inPosX: 0.62, inPosY: 0.14, outPosX: 0.40, outPosY: 0.16 },
      { position: 'CM', role: 'BWM', duty: 'DEFEND', inPosX: 0.48, inPosY: 0.39, outPosX: 0.38, outPosY: 0.40 },
      { position: 'CM', role: 'BBM', duty: 'SUPPORT', inPosX: 0.52, inPosY: 0.61, outPosX: 0.38, outPosY: 0.60 },
      { position: 'RW', role: 'W', duty: 'SUPPORT', inPosX: 0.62, inPosY: 0.86, outPosX: 0.40, outPosY: 0.84 },
      { position: 'ST', role: 'DLF', duty: 'SUPPORT', inPosX: 0.76, inPosY: 0.40, outPosX: 0.58, outPosY: 0.40 },
      { position: 'ST', role: 'AF', duty: 'ATTACK', inPosX: 0.84, inPosY: 0.60, outPosX: 0.62, outPosY: 0.60 },
    ],
  },
  '3-4-2-1': {
    key: '3-4-2-1',
    label: '3-4-2-1 三中卫双影锋',
    description: '三中卫组织出球，双翼卫拉满宽度，双10号位攻击肋部',
    slots: [
      { position: 'GK', role: 'SK', duty: 'SUPPORT', inPosX: 0.08, inPosY: 0.50, outPosX: 0.06, outPosY: 0.50 },
      { position: 'CB', role: 'BPD', duty: 'DEFEND', inPosX: 0.28, inPosY: 0.26, outPosX: 0.20, outPosY: 0.30 },
      { position: 'CB', role: 'CD', duty: 'DEFEND', inPosX: 0.25, inPosY: 0.50, outPosX: 0.18, outPosY: 0.50 },
      { position: 'CB', role: 'BPD', duty: 'DEFEND', inPosX: 0.28, inPosY: 0.74, outPosX: 0.20, outPosY: 0.70 },
      { position: 'LB', role: 'WB', duty: 'ATTACK', inPosX: 0.58, inPosY: 0.10, outPosX: 0.28, outPosY: 0.14 },
      { position: 'CM', role: 'DLP', duty: 'DEFEND', inPosX: 0.47, inPosY: 0.40, outPosX: 0.38, outPosY: 0.40 },
      { position: 'CM', role: 'BBM', duty: 'SUPPORT', inPosX: 0.49, inPosY: 0.60, outPosX: 0.38, outPosY: 0.60 },
      { position: 'RB', role: 'WB', duty: 'ATTACK', inPosX: 0.58, inPosY: 0.90, outPosX: 0.28, outPosY: 0.86 },
      { position: 'AM', role: 'SS', duty: 'ATTACK', inPosX: 0.72, inPosY: 0.34, outPosX: 0.54, outPosY: 0.34 },
      { position: 'AM', role: 'AP', duty: 'SUPPORT', inPosX: 0.72, inPosY: 0.66, outPosX: 0.54, outPosY: 0.66 },
      { position: 'ST', role: 'AF', duty: 'ATTACK', inPosX: 0.84, inPosY: 0.50, outPosX: 0.66, outPosY: 0.50 },
    ],
  },
  '3-5-2': {
    key: '3-5-2',
    label: '3-5-2 中场控制双锋',
    description: '三中卫 + 三中场人数优势 + 双前锋配合',
    slots: [
      { position: 'GK', role: 'SK', duty: 'DEFEND', inPosX: 0.08, inPosY: 0.50, outPosX: 0.06, outPosY: 0.50 },
      { position: 'CB', role: 'BPD', duty: 'DEFEND', inPosX: 0.28, inPosY: 0.26, outPosX: 0.20, outPosY: 0.30 },
      { position: 'CB', role: 'CD', duty: 'DEFEND', inPosX: 0.25, inPosY: 0.50, outPosX: 0.18, outPosY: 0.50 },
      { position: 'CB', role: 'BPD', duty: 'DEFEND', inPosX: 0.28, inPosY: 0.74, outPosX: 0.20, outPosY: 0.70 },
      { position: 'LB', role: 'WB', duty: 'SUPPORT', inPosX: 0.55, inPosY: 0.10, outPosX: 0.28, outPosY: 0.14 },
      { position: 'DM', role: 'DLP', duty: 'DEFEND', inPosX: 0.43, inPosY: 0.50, outPosX: 0.35, outPosY: 0.50 },
      { position: 'CM', role: 'BBM', duty: 'SUPPORT', inPosX: 0.58, inPosY: 0.34, outPosX: 0.44, outPosY: 0.36 },
      { position: 'CM', role: 'MEZ', duty: 'ATTACK', inPosX: 0.60, inPosY: 0.66, outPosX: 0.44, outPosY: 0.64 },
      { position: 'RB', role: 'WB', duty: 'SUPPORT', inPosX: 0.55, inPosY: 0.90, outPosX: 0.28, outPosY: 0.86 },
      { position: 'ST', role: 'DLF', duty: 'SUPPORT', inPosX: 0.77, inPosY: 0.38, outPosX: 0.60, outPosY: 0.38 },
      { position: 'ST', role: 'AF', duty: 'ATTACK', inPosX: 0.84, inPosY: 0.62, outPosX: 0.64, outPosY: 0.62 },
    ],
  },
};

export function createDefaultTacticFromFormation(
  formationKey: string,
  starterIds: Array<string | null>,
  subIds: string[] = []
): TacticConfig {
  const tpl = FORMATION_TEMPLATES[formationKey] ?? FORMATION_TEMPLATES['4-3-3'];
  const starters: TacticalSlot[] = tpl.slots.map((s, idx) => ({
    slotIndex: idx,
    position: s.position,
    playerId: starterIds[idx] ?? null,
    role: s.role,
    duty: s.duty,
    inPosX: s.inPosX,
    inPosY: s.inPosY,
    outPosX: s.outPosX,
    outPosY: s.outPosY,
    instructions: {},
  }));

  return {
    slotIndex: 0,
    name: `${tpl.label}`,
    formationKey: tpl.key,
    inPossessionKey: tpl.key,
    outPossessionKey: tpl.key === '4-3-3' ? '4-4-2' : tpl.key,
    mentality: 'BALANCED',
    width: 55,
    passingDirectness: 48,
    tempo: 55,
    pressingIntensity: 60,
    defensiveLine: 55,
    pressingTrigger: 'MID_BLOCK',
    transitionAttack: 'COUNTER',
    transitionDefense: 'COUNTER_PRESS',
    wingStrategy: 'MIXED',
    setPieceFocus: 'BALANCED',
    familiarity: 68,
    starters,
    substitutes: subIds.slice(0, 9),
  };
}

const POSITION_COMPATIBILITY: Record<PositionCode, Partial<Record<PositionCode, number>>> = {
  GK: { GK: 1.0 },
  CB: { CB: 1.0, DM: 0.72, LB: 0.65, RB: 0.65 },
  LB: { LB: 1.0, RB: 0.78, CB: 0.68, LW: 0.72, DM: 0.6 },
  RB: { RB: 1.0, LB: 0.78, CB: 0.68, RW: 0.72, DM: 0.6 },
  DM: { DM: 1.0, CM: 0.88, CB: 0.76, AM: 0.65 },
  CM: { CM: 1.0, DM: 0.85, AM: 0.85, LW: 0.65, RW: 0.65 },
  AM: { AM: 1.0, CM: 0.82, LW: 0.8, RW: 0.8, ST: 0.74 },
  LW: { LW: 1.0, RW: 0.88, AM: 0.8, ST: 0.78, LB: 0.65 },
  RW: { RW: 1.0, LW: 0.88, AM: 0.8, ST: 0.78, RB: 0.65 },
  ST: { ST: 1.0, LW: 0.76, RW: 0.76, AM: 0.74 },
};

export function computePositionFit(
  slotPos: PositionCode,
  primaryPos: PositionCode,
  secondaryPos: PositionCode[]
): number {
  if (primaryPos === slotPos) return 1.0;
  if (secondaryPos.includes(slotPos)) return 0.9;
  return POSITION_COMPATIBILITY[primaryPos]?.[slotPos] ?? 0.35;
}

/**
 * Evaluates tactical complexity vs squad execution capacity.
 * Ensures complex/extreme tactics penalize teams lacking mental/technical/physical attributes.
 */
export function evaluateTacticalEffectiveness(
  tactic: TacticConfig,
  starterPlayers: Array<{
    id: string;
    primaryPos: PositionCode;
    secondaryPos: PositionCode[];
    attributes: PlayerAttributes;
  }>
): TacticalEffectivenessReport {
  const playerMap = new Map(starterPlayers.map((p) => [p.id, p]));
  const warnings: string[] = [];
  const strengths: string[] = [];

  // 1. Tactical complexity score (0..100)
  let complexity = 30;
  if (tactic.inPossessionKey !== tactic.outPossessionKey) complexity += 14;
  if (tactic.pressingIntensity >= 75) complexity += 12;
  if (tactic.defensiveLine >= 75) complexity += 10;
  if (tactic.tempo >= 75) complexity += 8;
  if (tactic.passingDirectness <= 30) complexity += 8; // short tiki-taka requires high tech
  if (tactic.pressingTrigger === 'GEGENPRESS') complexity += 10;

  let specialistRoles = 0;
  let totalInstructions = 0;
  for (const slot of tactic.starters) {
    if (['IWB', 'MEZ', 'BPD', 'SK', 'SS', 'DLP'].includes(slot.role)) specialistRoles++;
    totalInstructions += Object.values(slot.instructions ?? {}).filter(Boolean).length;
  }
  complexity += Math.min(18, specialistRoles * 2.5 + totalInstructions * 1.2);
  complexity = Math.min(100, Math.round(complexity));

  // 2. Positional fit & squad execution capacity
  let fitSum = 0;
  let mentalSum = 0;
  let techSum = 0;
  let staminaSum = 0;
  let paceCbSum = 0;
  let cbCount = 0;
  let validCount = 0;

  for (const slot of tactic.starters) {
    const p = slot.playerId ? playerMap.get(slot.playerId) : undefined;
    if (!p) continue;
    validCount++;
    const fit = computePositionFit(slot.position, p.primaryPos, p.secondaryPos);
    fitSum += fit;
    mentalSum += (p.attributes.decisions + p.attributes.teamwork + p.attributes.positioning + p.attributes.anticipation) / 4;
    techSum += (p.attributes.passing + p.attributes.firstTouch + p.attributes.technique) / 3;
    staminaSum += (p.attributes.stamina + p.attributes.workRate) / 2;
    if (slot.position === 'CB') {
      paceCbSum += p.attributes.pace;
      cbCount++;
    }
  }

  const positionalFitScore = validCount > 0 ? Math.round((fitSum / validCount) * 100) : 50;
  const avgMental = validCount > 0 ? mentalSum / validCount : 10;
  const avgTech = validCount > 0 ? techSum / validCount : 10;
  const avgStamina = validCount > 0 ? staminaSum / validCount : 10;
  const avgCbPace = cbCount > 0 ? paceCbSum / cbCount : 11;

  // Execution capacity: how well this squad can handle the chosen complexity
  let executionCapacity = ((avgMental * 0.45 + avgTech * 0.35 + avgStamina * 0.2) / 20) * 100;

  // Specific realistic tactical mismatches
  if (tactic.defensiveLine >= 70 && avgCbPace < 12.5) {
    executionCapacity -= 12;
    warnings.push(`防线高度(${tactic.defensiveLine})偏高，但中卫平均速度(${avgCbPace.toFixed(1)})不足，易被打身后。`);
  }
  if (tactic.pressingIntensity >= 75 && avgStamina < 13) {
    executionCapacity -= 10;
    warnings.push(`高位压迫强度(${tactic.pressingIntensity})过高，阵容平均体能/拼搏(${avgStamina.toFixed(1)})支撑不足，下半场易崩盘。`);
  }
  if (complexity > executionCapacity + 15) {
    executionCapacity -= (complexity - executionCapacity - 15) * 0.4;
    warnings.push(`战术复杂度(${complexity})超出当前阵容战术理解与执行上限，场上可能出现跑位重叠与传接失误。`);
  }
  if (positionalFitScore < 85) {
    warnings.push(`部分首发球员处于非熟悉位置，整体位置适应度仅 ${positionalFitScore}%。`);
  }

  if (positionalFitScore >= 95) strengths.push('首发 11 人位置适应度极高，阵型站位默契。');
  if (tactic.familiarity >= 75) strengths.push('球队对当前战术体系熟悉度良好。');
  if (tactic.pressingIntensity >= 65 && avgStamina >= 13.5) strengths.push('阵容体能与拼搏充沛，能够高质量执行高压逼抢。');

  const executionCapacityScore = Math.max(20, Math.min(100, Math.round(executionCapacity)));
  const familiarityScore = Math.round(tactic.familiarity);
  const overallScore = Math.max(
    20,
    Math.min(
      100,
      Math.round(
        positionalFitScore * 0.35 +
          executionCapacityScore * 0.40 +
          familiarityScore * 0.25
      )
    )
  );

  return {
    overallScore,
    complexityScore: complexity,
    familiarityScore,
    positionalFitScore,
    executionCapacityScore,
    warnings,
    strengths,
  };
}
