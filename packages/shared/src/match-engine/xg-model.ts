import { PITCH_LENGTH, PITCH_WIDTH } from '../types/domain.js';

export type ShotType = 'NORMAL' | 'HEADER' | 'ONE_ON_ONE' | 'PENALTY';

export interface XgContext {
  /** Logical distance from goal center (in pitch units where 1600 = ~105m, so 1m ≈ 15.24 units) */
  shotX: number;
  shotY: number;
  attackingRight: boolean;
  defenderDistance: number;
  defendersInCone: number;
  gkDistanceFromIdeal: number;
  shotType: ShotType;
}

const GOAL_HALF_WIDTH = 56; // ~7.32m scaled to 1000 width (1m ≈ 14.7 units)

/**
 * Computes real environmental Expected Goals (xG) in [0.01, 0.92].
 * Purely deterministic from geometry, defensive pressure, shot type, and GK positioning.
 */
export function computeEnvironmentalXg(ctx: XgContext): number {
  if (ctx.shotType === 'PENALTY') {
    return 0.78;
  }

  const goalX = ctx.attackingRight ? PITCH_LENGTH : 0;
  const goalY = PITCH_WIDTH / 2;

  const dx = Math.abs(goalX - ctx.shotX);
  const dy = Math.abs(goalY - ctx.shotY);
  const distUnits = Math.hypot(dx, dy);
  const distMeters = Math.max(1.5, distUnits / 15.2);

  // Subtended angle between the two goal posts (radians)
  const post1Y = goalY - GOAL_HALF_WIDTH;
  const post2Y = goalY + GOAL_HALF_WIDTH;
  const a1 = Math.atan2(post1Y - ctx.shotY, goalX - ctx.shotX);
  const a2 = Math.atan2(post2Y - ctx.shotY, goalX - ctx.shotX);
  let angle = Math.abs(a2 - a1);
  if (angle > Math.PI) angle = 2 * Math.PI - angle;

  // Logistic regression style xG curve calibrated to Premier League averages (~0.10-0.12 avg xG/shot)
  let logit = -0.35 - 0.125 * distMeters + 1.85 * angle;

  if (ctx.shotType === 'ONE_ON_ONE') logit += 0.85;
  if (ctx.shotType === 'HEADER') logit -= 0.55;

  // Defensive pressure penalty
  if (ctx.defenderDistance < 28) {
    logit -= 0.65;
  } else if (ctx.defenderDistance < 55) {
    logit -= 0.30;
  }
  logit -= Math.min(0.9, ctx.defendersInCone * 0.25);

  // GK out of ideal position bonus
  logit += Math.min(0.55, (ctx.gkDistanceFromIdeal / 90) * 0.45);

  const xg = 1 / (1 + Math.exp(-logit));
  return Math.max(0.01, Math.min(0.92, Number(xg.toFixed(3))));
}
