import 'dotenv/config';
import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../database/prisma.js';
import { createSaveGameFromRealSnapshot } from '../game-engine/save-factory.js';
import {
  generateScoutReport,
  renewPlayerContract,
  submitTransferOffer,
} from '../transfer-engine/transfer-service.js';
import {
  runWeeklyTrainingCycle,
  updatePlayerSquadUnit,
  updateTrainingPlan,
} from '../training-engine/training-service.js';
import {
  createSaveSnapshot,
  generateAssistantBriefing,
  runAiClubMarketTick,
} from '../ai-clubs/ai-club-service.js';
import { rollOverToNextSeason } from '../world-simulation/season-engine.js';

describe('Stage 4-7 Integration: Transfers, Contracts, Scouting, Training, AI Clubs, Snapshots & Multi-Season Rollover', () => {
  let saveId = '';
  let userId = '';

  afterAll(async () => {
    if (saveId) await prisma.saveGame.deleteMany({ where: { id: saveId } });
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it('runs complete management loop: scout -> transfer -> renew -> training -> AI market -> snapshot -> season rollover', async () => {
    const user = await prisma.user.create({
      data: {
        email: `s47-${Date.now()}@pitchcommand.local`,
        username: `mgr_${Date.now()}`,
        passwordHash: 'hash',
      },
    });
    userId = user.id;

    const provider = await prisma.dataProvider.findUniqueOrThrow({ where: { code: 'local-snapshot' } });
    const city = await prisma.realClub.findFirstOrThrow({
      where: { providerId: provider.id, tla: 'MCI' },
    });

    const save = await createSaveGameFromRealSnapshot(prisma, {
      userId: user.id,
      saveName: '阶段4-7全功能验收档',
      managerName: '验收主帅',
      realClubId: city.id,
    });
    saveId = save.id;

    const userClub = await prisma.gameClub.findFirstOrThrow({
      where: { saveId, isUserControlled: true },
      include: { finances: true },
    });

    // 1. Scout report + Transfer offer
    const target = await prisma.gamePlayer.findFirstOrThrow({
      where: {
        saveId,
        gameClubId: { not: userClub.id },
        marketValueEur: { lte: 25_000_000, gte: 5_000_000 },
      },
      include: { contracts: { where: { isActive: true }, take: 1 } },
    });

    const scout = await generateScoutReport(prisma, saveId, userClub.id, target.id);
    expect(scout.estimatedPaRange[0]).toBeLessThan(scout.estimatedPaRange[1]);

    const transferRes = await submitTransferOffer(prisma, {
      saveId,
      buyerClubId: userClub.id,
      gamePlayerId: target.id,
      feeEur: Math.round(target.marketValueEur * 1.4),
      offeredWageWeeklyEur: Math.round((target.contracts[0]?.wageWeeklyEur ?? 40_000) * 1.5),
      contractYears: 4,
    });
    expect(transferRes.status).toBe('ACCEPTED');

    const movedPlayer = await prisma.gamePlayer.findUniqueOrThrow({
      where: { id: target.id },
      include: { contracts: true },
    });
    expect(movedPlayer.gameClubId).toBe(userClub.id);
    expect(movedPlayer.contracts.length).toBe(2); // versioned contract history preserved!

    // 2. Contract renewal + Youth promotion
    const renewRes = await renewPlayerContract(prisma, saveId, target.id, 140_000, 5, 'IMPORTANT');
    expect(renewRes.newVersion).toBe(3);

    const youth = await prisma.gamePlayer.findFirstOrThrow({
      where: { saveId, gameClubId: userClub.id, squadUnit: 'U18' },
    });
    await updatePlayerSquadUnit(prisma, saveId, youth.id, 'FIRST_TEAM');
    const promoted = await prisma.gamePlayer.findUniqueOrThrow({ where: { id: youth.id } });
    expect(promoted.squadUnit).toBe('FIRST_TEAM');

    // 3. Training plan & weekly cycle
    const plan = await updateTrainingPlan(prisma, saveId, userClub.id, {
      intensity: 'HEAVY',
      focus: 'TACTICAL',
    });
    expect(plan.intensity).toBe('HEAVY');
    await runWeeklyTrainingCycle(prisma, saveId, userClub.id, save.currentDate);

    // 4. AI club market tick + Assistant briefing + SaveSnapshot
    await runAiClubMarketTick(prisma, saveId);
    const briefing = await generateAssistantBriefing(prisma, saveId, userClub.id);
    expect(briefing.opponentNote.length).toBeGreaterThan(10);

    const snap = await createSaveSnapshot(prisma, saveId, '阶段7验收快照');
    expect(snap.label).toBe('阶段7验收快照');

    // 5. Mark all season 1 fixtures finished and roll over to Season 2 (multi-season verification)
    await prisma.saveFixture.updateMany({
      where: { saveId, seasonYear: save.seasonYear },
      data: { status: 'FINISHED', homeGoals: 1, awayGoals: 0 },
    });

    const rollover = await rollOverToNextSeason(prisma, saveId);
    expect(rollover.nextSeason).toBe('2026/27');
    expect(rollover.youthGenerated).toBe(40); // 20 clubs * 2 U18 intake players

    const season2Fixtures = await prisma.saveFixture.count({
      where: { saveId, seasonYear: save.seasonYear + 1 },
    });
    expect(season2Fixtures).toBe(380);
  }, 60000);
});
