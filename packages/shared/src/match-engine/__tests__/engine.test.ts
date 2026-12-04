import { describe, expect, it } from 'vitest';
import {
  createDefaultTacticFromFormation,
  evaluateTacticalEffectiveness,
  generatePlayerAttributes,
  MatchSimulationEngine,
  type PositionCode,
  type SimPlayerInput,
  type SimTeamInput,
} from '../../index.js';

function makeSquad(
  prefix: string,
  baseCa: number,
  formationKey = '4-3-3',
  overrides?: { pace?: number; stamina?: number; pressing?: number; defLine?: number }
): SimTeamInput {
  const positions: PositionCode[] = ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CM', 'LW', 'RW', 'ST'];
  const starterIds = positions.map((_, i) => `${prefix}-p${i + 1}`);
  const benchIds = ['GK', 'CB', 'CM', 'LW', 'ST'].map((_, i) => `${prefix}-b${i + 1}`);
  const tactic = createDefaultTacticFromFormation(formationKey, starterIds, benchIds);
  if (overrides?.pressing !== undefined) tactic.pressingIntensity = overrides.pressing;
  if (overrides?.defLine !== undefined) tactic.defensiveLine = overrides.defLine;

  const makePlayer = (id: string, pos: PositionCode, idx: number, slotIndex: number): SimPlayerInput => {
    const attrOut = generatePlayerAttributes({
      externalId: id,
      primaryPos: pos,
      age: 25,
      baseCa,
    });
    const attrs = { ...attrOut.attributes };
    if (overrides?.pace !== undefined) attrs.pace = overrides.pace;
    if (overrides?.stamina !== undefined) attrs.stamina = overrides.stamina;

    const slot = tactic.starters[slotIndex] ?? tactic.starters[10];
    return {
      id,
      name: `${prefix} Player ${idx}`,
      nameZh: `${prefix}球员${idx}`,
      shirtNumber: idx,
      primaryPos: pos,
      secondaryPos: [],
      preferredFoot: 'right',
      attributes: attrs,
      fitness: 95,
      morale: 80,
      slotIndex,
      role: slot.role,
      duty: slot.duty,
      inPosX: slot.inPosX,
      inPosY: slot.inPosY,
      outPosX: slot.outPosX,
      outPosY: slot.outPosY,
      instructions: {},
    };
  };

  const starters = positions.map((pos, i) => makePlayer(starterIds[i], pos, i + 1, i));
  const benchPositions: PositionCode[] = ['GK', 'CB', 'CM', 'LW', 'ST'];
  const bench = benchPositions.map((pos, i) => makePlayer(benchIds[i], pos, 12 + i, -1));

  return {
    clubId: prefix,
    name: `${prefix} FC`,
    nameZh: `${prefix}联`,
    tla: prefix.slice(0, 3).toUpperCase(),
    primaryColor: '#ef0107',
    secondaryColor: '#ffffff',
    tactic,
    starters,
    bench,
  };
}

describe('MatchSimulationEngine — Determinism, Tactics & Realism', () => {
  it('reproduces identical score, stats, and events with the same seed', () => {
    const home = makeSquad('ars', 165, '4-3-3');
    const away = makeSquad('che', 158, '4-2-3-1');

    const r1 = new MatchSimulationEngine(home, away, 20260501).runToEnd();
    const r2 = new MatchSimulationEngine(home, away, 20260501).runToEnd();

    expect(r1.homeGoals).toBe(r2.homeGoals);
    expect(r1.awayGoals).toBe(r2.awayGoals);
    expect(r1.stats.home.shots).toBe(r2.stats.home.shots);
    expect(r1.stats.home.xg).toBe(r2.stats.home.xg);
    expect(r1.events.length).toBe(r2.events.length);
  });

  it('moves all 22 players dynamically and responds to live tactical changes & substitutions', () => {
    const home = makeSquad('liv', 168, '4-3-3');
    const away = makeSquad('mci', 168, '4-3-3');
    const engine = new MatchSimulationEngine(home, away, 99123);

    const f0 = engine.getFrame();
    const f1 = engine.step(200); // 20s match time
    let movedCount = 0;
    for (const p1 of f1.players) {
      const p0 = f0.players.find((x) => x.id === p1.id)!;
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 2) movedCount++;
    }
    expect(movedCount).toBeGreaterThanOrEqual(18);

    // Live tactic change + substitution
    engine.applyTacticPatch('HOME', { pressingIntensity: 90, defensiveLine: 80, mentality: 'ATTACKING' });
    const subOk = engine.applySubstitution({
      side: 'HOME',
      outPlayerId: home.starters[10].id,
      inPlayerId: home.bench[4].id,
    });
    expect(subOk).toBe(true);
    const final = engine.runToEnd();
    expect(final.events.some((e) => e.type === 'SUBSTITUTION')).toBe(true);
    expect(final.events.some((e) => e.type === 'FULLTIME')).toBe(true);
  });

  it('penalizes overly complex / extreme tactics for weaker squads in effectiveness report', () => {
    const weak = makeSquad('bur', 120, '3-4-2-1', { pace: 9, stamina: 10, pressing: 90, defLine: 85 });
    weak.tactic.pressingTrigger = 'GEGENPRESS';
    weak.tactic.inPossessionKey = '3-4-2-1';
    weak.tactic.outPossessionKey = '4-4-2';

    const report = evaluateTacticalEffectiveness(
      weak.tactic,
      weak.starters.map((s) => ({
        id: s.id,
        primaryPos: s.primaryPos,
        secondaryPos: s.secondaryPos,
        attributes: s.attributes,
      }))
    );
    expect(report.complexityScore).toBeGreaterThanOrEqual(70);
    expect(report.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('high pressing drains noticeably more stamina than low block', () => {
    const highPress = makeSquad('hp', 150, '4-3-3', { pressing: 92 });
    const lowBlock = makeSquad('lb', 150, '4-4-2', { pressing: 20 });
    const res = new MatchSimulationEngine(highPress, lowBlock, 777).runToEnd();

    const avgStamHome =
      res.playerStats.filter((p) => p.side === 'HOME').reduce((s, p) => s + p.staminaEnd, 0) / 11;
    const avgStamAway =
      res.playerStats.filter((p) => p.side === 'AWAY').reduce((s, p) => s + p.staminaEnd, 0) / 11;
    expect(avgStamHome).toBeLessThan(avgStamAway);
  });

  it('batch simulation: strong team significantly outperforms weak team with realistic goal averages', () => {
    const strong = makeSquad('mci', 172, '4-3-3');
    const weak = makeSquad('sun', 128, '4-4-2');

    let strongWins = 0;
    let weakWins = 0;
    let totalGoals = 0;
    let totalShots = 0;
    const N = 30;

    for (let i = 0; i < N; i++) {
      const res = new MatchSimulationEngine(strong, weak, 10000 + i).runToEnd();
      if (res.homeGoals > res.awayGoals) strongWins++;
      else if (res.awayGoals > res.homeGoals) weakWins++;
      totalGoals += res.homeGoals + res.awayGoals;
      totalShots += res.stats.home.shots + res.stats.away.shots;
    }

    const avgGoals = totalGoals / N;
    const avgShots = totalShots / N;

    expect(strongWins).toBeGreaterThan(weakWins);
    expect(avgGoals).toBeGreaterThan(1.0);
    expect(avgGoals).toBeLessThan(5.5);
    expect(avgShots).toBeGreaterThan(8);
  }, 60000);
});
