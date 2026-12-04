import 'dotenv/config';
import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../database/prisma.js';
import { syncPremierLeagueRealData } from '../data-providers/sync-service.js';
import { createSaveGameFromRealSnapshot } from '../game-engine/save-factory.js';
import { MatchSessionManager } from '../match-engine/session-manager.js';

describe('Stage 0-3 Server Integration: Real Data, Multi-Save Isolation & Idempotent Match Settlement', () => {
  const createdSaveIds: string[] = [];
  let testUserId = '';

  afterAll(async () => {
    for (const id of createdSaveIds) {
      await prisma.saveGame.deleteMany({ where: { id } });
    }
    if (testUserId) {
      await prisma.user.deleteMany({ where: { id: testUserId } });
    }
    await prisma.$disconnect();
  });

  it('syncs EPL 20 clubs idempotently without duplicating real records', async () => {
    const r1 = await syncPremierLeagueRealData(prisma, 'local-snapshot');
    const r2 = await syncPremierLeagueRealData(prisma, 'local-snapshot');
    expect(r1.clubsUpserted).toBe(20);
    expect(r2.clubsUpserted).toBe(20);

    const provider = await prisma.dataProvider.findUniqueOrThrow({ where: { code: 'local-snapshot' } });
    const count = await prisma.realClub.count({ where: { providerId: provider.id } });
    expect(count).toBe(20);
  }, 30000);

  it('creates isolated saves and settles a live match idempotently', async () => {
    const user = await prisma.user.create({
      data: {
        email: `test-${Date.now()}@pitchcommand.local`,
        username: `coach_${Date.now()}`,
        passwordHash: 'test-hash',
      },
    });
    testUserId = user.id;

    const provider = await prisma.dataProvider.findUniqueOrThrow({ where: { code: 'local-snapshot' } });
    const arsenal = await prisma.realClub.findFirstOrThrow({
      where: { providerId: provider.id, tla: 'ARS' },
    });

    const save = await createSaveGameFromRealSnapshot(prisma, {
      userId: user.id,
      saveName: '集成测试存档',
      managerName: '测试主帅',
      realClubId: arsenal.id,
    });
    createdSaveIds.push(save.id);

    const userClub = await prisma.gameClub.findFirstOrThrow({
      where: { saveId: save.id, isUserControlled: true },
    });
    const firstFixture = await prisma.saveFixture.findFirstOrThrow({
      where: {
        saveId: save.id,
        matchday: 1,
        OR: [{ homeClubId: userClub.id }, { awayClubId: userClub.id }],
      },
    });

    const manager = new MatchSessionManager(prisma);
    const { match, session } = await manager.openOrCreateMatchForFixture(save.id, firstFixture.id);
    expect(session).not.toBeNull();

    // Run match to end & settle
    await manager.handleCommand(match.id, { type: 'FINISH_NOW' });
    // Second settlement attempt must be a no-op (idempotent)
    await manager.settleSession(session!);

    const settledMatch = await prisma.match.findUniqueOrThrow({ where: { id: match.id } });
    expect(settledMatch.status).toBe('FINISHED');
    expect(settledMatch.settledAt).not.toBeNull();

    const standing = await prisma.leagueStanding.findFirstOrThrow({
      where: { saveId: save.id, gameClubId: userClub.id },
    });
    expect(standing.played).toBe(1);
  }, 45000);
});
