import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { FORMATION_TEMPLATES, type TacticConfig } from '@pitch-command/shared';
import { prisma } from '../database/prisma.js';
import { getAuthUser, hashPassword, requireAuth, verifyPassword } from '../security/auth.js';
import { listAvailableProviders, syncPremierLeagueRealData } from '../data-providers/sync-service.js';
import { createSaveGameFromRealSnapshot } from '../game-engine/save-factory.js';
import { getClubTacticsWithEffectiveness, saveClubTactic } from '../game-engine/tactic-service.js';
import { MatchSessionManager } from '../match-engine/session-manager.js';
import { getSeasonLeaderboards, rollOverToNextSeason } from '../world-simulation/season-engine.js';
import { generateScoutReport, renewPlayerContract, submitTransferOffer } from '../transfer-engine/transfer-service.js';
import {
  getOrCreateTrainingPlan,
  runWeeklyTrainingCycle,
  updatePlayerSquadUnit,
  updateTrainingPlan,
} from '../training-engine/training-service.js';
import {
  createSaveSnapshot,
  generateAssistantBriefing,
  runAiClubMarketTick,
} from '../ai-clubs/ai-club-service.js';
import {
  ensureInitialSocialFeed,
  submitPressConferenceAnswers,
} from '../world-simulation/social-service.js';

export async function registerApiRoutes(app: FastifyInstance, matchManager: MatchSessionManager) {
  // Health & Data Provider Status
  app.get('/api/health', async () => {
    const [clubCount, playerCount, lastSync] = await Promise.all([
      prisma.realClub.count(),
      prisma.realPlayer.count(),
      prisma.dataSyncLog.findFirst({ orderBy: { startedAt: 'desc' }, include: { provider: true } }),
    ]);
    return {
      ok: true,
      service: 'pitch-command-server',
      realData: { clubCount, playerCount, lastSync },
      providers: listAvailableProviders(),
    };
  });

  // Real clubs list (for creating a new save; defaults to active provider so no duplicate clubs appear)
  app.get('/api/real/clubs', async (req) => {
    const query = req.query as { provider?: string };
    const preferredCode = query.provider || process.env.FOOTBALL_DATA_PROVIDER || 'local-snapshot';
    let provider = await prisma.dataProvider.findUnique({ where: { code: preferredCode } });
    if (!provider) {
      provider = await prisma.dataProvider.findFirst({ orderBy: { updatedAt: 'desc' } });
    }
    const clubs = await prisma.realClub.findMany({
      where: provider ? { providerId: provider.id } : undefined,
      include: {
        provider: { select: { code: true, isLive: true } },
        _count: { select: { memberships: true } },
      },
      orderBy: [{ reputation: 'desc' }, { name: 'asc' }],
    });
    return { provider: provider?.code ?? null, isLive: provider?.isLive ?? false, clubs };
  });

  // Trigger real data sync
  app.post('/api/real/sync', async (req, reply) => {
    const body = z.object({ providerCode: z.string().optional() }).parse(req.body ?? {});
    try {
      const report = await syncPremierLeagueRealData(prisma, body.providerCode);
      return { ok: true, report };
    } catch (err) {
      return reply.status(400).send({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // ============================================================================
  // AUTH
  // ============================================================================

  app.post('/api/auth/register', async (req, reply) => {
    const schema = z.object({
      email: z.string().email(),
      username: z.string().min(2).max(24),
      password: z.string().min(6).max(64),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: '请填写有效的邮箱、用户名（至少2位）与密码（至少6位）。' });
    }
    const { email, username, password } = parsed.data;
    const exists = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });
    if (exists) {
      return reply.status(409).send({ error: '该邮箱或用户名已被注册。' });
    }

    const user = await prisma.user.create({
      data: {
        email,
        username,
        passwordHash: await hashPassword(password),
      },
    });
    const token = app.jwt.sign({ userId: user.id, username: user.username, email: user.email });
    return { token, user: { id: user.id, username: user.username, email: user.email } };
  });

  app.post('/api/auth/login', async (req, reply) => {
    const schema = z.object({
      identifier: z.string().min(1),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: '请输入账号和密码。' });
    }
    const { identifier, password } = parsed.data;
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }] },
    });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return reply.status(401).send({ error: '账号或密码错误。' });
    }
    const token = app.jwt.sign({ userId: user.id, username: user.username, email: user.email });
    return { token, user: { id: user.id, username: user.username, email: user.email } };
  });

  app.get('/api/auth/me', { preHandler: [requireAuth] }, async (req) => {
    const auth = getAuthUser(req);
    return { user: { id: auth.userId, username: auth.username, email: auth.email } };
  });

  // ============================================================================
  // SAVES
  // ============================================================================

  app.get('/api/saves', { preHandler: [requireAuth] }, async (req) => {
    const auth = getAuthUser(req);
    const saves = await prisma.saveGame.findMany({
      where: { userId: auth.userId, status: 'ACTIVE' },
      include: {
        clubs: {
          where: { isUserControlled: true },
          select: { id: true, nameZh: true, tla: true, primaryColor: true, secondaryColor: true },
        },
        managers: { select: { name: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return { saves };
  });

  app.post('/api/saves', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const schema = z.object({
      saveName: z.string().min(1).max(40),
      managerName: z.string().min(1).max(30),
      realClubId: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: '请填写存档名称、主教练姓名并选择执教俱乐部。' });
    }
    try {
      const save = await createSaveGameFromRealSnapshot(prisma, {
        userId: auth.userId,
        ...parsed.data,
      });
      return { save };
    } catch (err) {
      return reply.status(400).send({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.delete('/api/saves/:saveId', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });
    await prisma.saveGame.delete({ where: { id: saveId } });
    return { ok: true };
  });

  // ============================================================================
  // PORTAL, SQUAD, PLAYER, CLUB, STANDINGS, FIXTURES
  // ============================================================================

  app.get('/api/saves/:saveId/portal', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: {
        managers: true,
        clubs: {
          where: { isUserControlled: true },
          include: { finances: true },
        },
      },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });
    const userClub = save.clubs[0];

    const [nextFixture, recentFixtures, news, injuredPlayers, standings] = await Promise.all([
      prisma.saveFixture.findFirst({
        where: {
          saveId,
          status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
          OR: [{ homeClubId: userClub.id }, { awayClubId: userClub.id }],
        },
        include: { homeClub: true, awayClub: true, match: true },
        orderBy: { matchday: 'asc' },
      }),
      prisma.saveFixture.findMany({
        where: {
          saveId,
          status: 'FINISHED',
          OR: [{ homeClubId: userClub.id }, { awayClubId: userClub.id }],
        },
        include: { homeClub: true, awayClub: true },
        orderBy: { matchday: 'desc' },
        take: 5,
      }),
      prisma.gameNews.findMany({
        where: { saveId },
        orderBy: [{ gameDate: 'desc' }, { createdAt: 'desc' }],
        take: 12,
      }),
      prisma.gamePlayerInjury.findMany({
        where: { isActive: true, gamePlayer: { saveId, gameClubId: userClub.id } },
        include: { gamePlayer: { select: { id: true, name: true, nameZh: true, primaryPos: true } } },
      }),
      prisma.leagueStanding.findMany({
        where: { saveId, seasonYear: save.seasonYear },
        include: { gameClub: { select: { id: true, nameZh: true, tla: true, primaryColor: true } } },
        orderBy: [{ points: 'desc' }, { goalDifference: 'desc' }, { goalsFor: 'desc' }],
      }),
    ]);

    const userRank = standings.findIndex((s) => s.gameClubId === userClub.id) + 1;

    return {
      save: {
        id: save.id,
        name: save.name,
        currentDate: save.currentDate,
        seasonLabel: save.seasonLabel,
        currentMatchday: save.currentMatchday,
        realDataProvider: save.realDataProvider,
        realDataSnapshotVer: save.realDataSnapshotVer,
      },
      manager: save.managers[0],
      club: userClub,
      userRank,
      nextFixture,
      recentFixtures,
      news,
      injuredPlayers,
      topStandings: standings.slice(0, 6),
    };
  });

  // Advance game date toward next matchday (training recovery + date progression)
  app.post('/api/saves/:saveId/continue', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { clubs: { where: { isUserControlled: true } } },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });
    const userClub = save.clubs[0];

    const nextFixture = await prisma.saveFixture.findFirst({
      where: {
        saveId,
        status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
        OR: [{ homeClubId: userClub.id }, { awayClubId: userClub.id }],
      },
      orderBy: { matchday: 'asc' },
    });

    if (!nextFixture) {
      return { action: 'SEASON_COMPLETE', currentDate: save.currentDate };
    }

    // Jump to matchday kickoff date & execute weekly training/medical + AI market tick
    const targetDate = nextFixture.kickoffAt;
    if (targetDate > save.currentDate) {
      await prisma.saveGame.update({
        where: { id: saveId },
        data: { currentDate: targetDate },
      });
      await runWeeklyTrainingCycle(prisma, saveId, userClub.id, targetDate);
      await runAiClubMarketTick(prisma, saveId);
    }

    return {
      action: 'MATCH_READY',
      fixtureId: nextFixture.id,
      matchday: nextFixture.matchday,
      currentDate: targetDate,
    };
  });

  app.get('/api/saves/:saveId/squad', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const query = req.query as { clubId?: string; unit?: string; pos?: string; q?: string };

    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { clubs: { where: { isUserControlled: true } } },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });

    const clubId = query.clubId || save.clubs[0].id;
    const players = await prisma.gamePlayer.findMany({
      where: {
        saveId,
        gameClubId: clubId,
        ...(query.unit && query.unit !== 'ALL' ? { squadUnit: query.unit } : {}),
        ...(query.pos && query.pos !== 'ALL' ? { primaryPos: query.pos } : {}),
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' } },
                { nameZh: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        condition: true,
        contracts: { where: { isActive: true }, take: 1 },
        injuries: { where: { isActive: true }, take: 1 },
        attributes: true,
      },
      orderBy: [{ squadUnit: 'asc' }, { currentAbility: 'desc' }],
    });

    return { clubId, players };
  });

  app.get('/api/saves/:saveId/players/:playerId', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId, playerId } = req.params as { saveId: string; playerId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const player = await prisma.gamePlayer.findFirst({
      where: { id: playerId, saveId },
      include: {
        gameClub: true,
        realPlayer: { include: { provider: { select: { code: true, name: true, isLive: true } } } },
        attributes: true,
        development: true,
        condition: true,
        injuries: { orderBy: { occurredAt: 'desc' } },
        contracts: { orderBy: { version: 'desc' } },
        matchStats: {
          include: { match: { include: { fixture: { include: { homeClub: true, awayClub: true } } } } },
          orderBy: { match: { createdAt: 'desc' } },
          take: 10,
        },
      },
    });
    if (!player) return reply.status(404).send({ error: '球员不存在。' });
    return { player };
  });

  app.get('/api/saves/:saveId/standings', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const standings = await prisma.leagueStanding.findMany({
      where: { saveId, seasonYear: save.seasonYear },
      include: {
        gameClub: {
          select: { id: true, name: true, nameZh: true, tla: true, primaryColor: true, isUserControlled: true },
        },
      },
      orderBy: [{ points: 'desc' }, { goalDifference: 'desc' }, { goalsFor: 'desc' }],
    });
    return { seasonLabel: save.seasonLabel, standings };
  });

  app.get('/api/saves/:saveId/fixtures', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const { matchday, clubId } = req.query as { matchday?: string; clubId?: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const fixtures = await prisma.saveFixture.findMany({
      where: {
        saveId,
        ...(matchday ? { matchday: Number(matchday) } : {}),
        ...(clubId ? { OR: [{ homeClubId: clubId }, { awayClubId: clubId }] } : {}),
      },
      include: {
        homeClub: { select: { id: true, nameZh: true, tla: true, primaryColor: true, isUserControlled: true } },
        awayClub: { select: { id: true, nameZh: true, tla: true, primaryColor: true, isUserControlled: true } },
        match: { select: { id: true, status: true, homeXg: true, awayXg: true } },
      },
      orderBy: [{ matchday: 'asc' }, { kickoffAt: 'asc' }],
    });
    return { currentMatchday: save.currentMatchday, fixtures };
  });

  app.get('/api/saves/:saveId/club', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const club = await prisma.gameClub.findFirst({
      where: { saveId, isUserControlled: true },
      include: {
        finances: true,
        staff: { include: { attributes: true } },
      },
    });
    return { club };
  });

  // Recruitment search across all 20 EPL clubs in save
  app.get('/api/saves/:saveId/recruitment/search', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const q = req.query as { pos?: string; maxAge?: string; maxVal?: string; query?: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const players = await prisma.gamePlayer.findMany({
      where: {
        saveId,
        ...(q.pos && q.pos !== 'ALL' ? { primaryPos: q.pos } : {}),
        ...(q.maxAge ? { age: { lte: Number(q.maxAge) } } : {}),
        ...(q.maxVal ? { marketValueEur: { lte: Number(q.maxVal) * 1_000_000 } } : {}),
        ...(q.query
          ? {
              OR: [
                { name: { contains: q.query, mode: 'insensitive' } },
                { nameZh: { contains: q.query, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        gameClub: { select: { id: true, nameZh: true, tla: true, primaryColor: true } },
        contracts: { where: { isActive: true }, take: 1 },
      },
      orderBy: { marketValueEur: 'desc' },
      take: 60,
    });
    return { players };
  });

  // ============================================================================
  // TACTICS (STAGE 2)
  // ============================================================================

  app.get('/api/saves/:saveId/tactics', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { clubs: { where: { isUserControlled: true } } },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });

    const tactics = await getClubTacticsWithEffectiveness(prisma, saveId, save.clubs[0].id);
    return { tactics, templates: FORMATION_TEMPLATES };
  });

  app.put('/api/saves/:saveId/tactics', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { clubs: { where: { isUserControlled: true } } },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });

    const body = req.body as { config: TacticConfig; activate?: boolean };
    if (!body?.config || !Array.isArray(body.config.starters)) {
      return reply.status(400).send({ error: '无效的战术配置数据。' });
    }
    const result = await saveClubTactic(prisma, saveId, save.clubs[0].id, body.config, body.activate ?? true);
    return result;
  });

  // ============================================================================
  // LIVE 2D MATCH ENGINE (STAGE 3)
  // ============================================================================

  app.post('/api/saves/:saveId/fixtures/:fixtureId/start', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId, fixtureId } = req.params as { saveId: string; fixtureId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    try {
      const { match, session } = await matchManager.openOrCreateMatchForFixture(saveId, fixtureId);
      return {
        matchId: match.id,
        status: match.status,
        live: Boolean(session),
      };
    } catch (err) {
      return reply.status(400).send({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/saves/:saveId/matches/:matchId', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId, matchId } = req.params as { saveId: string; matchId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const match = await prisma.match.findFirst({
      where: { id: matchId, saveId },
      include: {
        fixture: { include: { homeClub: true, awayClub: true } },
        events: { orderBy: { sequence: 'asc' } },
        playerStats: { include: { gamePlayer: { select: { name: true, nameZh: true, shirtNumber: true, primaryPos: true } } } },
      },
    });
    if (!match) return reply.status(404).send({ error: '比赛不存在。' });
    return { match };
  });

  app.post('/api/matches/:matchId/command', { preHandler: [requireAuth] }, async (req, reply) => {
    const { matchId } = req.params as { matchId: string };
    const frame = await matchManager.handleCommand(matchId, req.body as never);
    if (!frame) return reply.status(404).send({ error: '比赛会话未运行或已结束。' });
    return { frame };
  });

  // WebSocket stream for live 2D match frames & real-time commands
  app.get('/ws/matches/:matchId', { websocket: true }, (socket, req) => {
    const { matchId } = req.params as { matchId: string };
    const unsubscribe = matchManager.subscribe(matchId, (payload) => {
      if (socket.readyState === 1) {
        socket.send(payload);
      }
    });

    socket.on('message', async (raw: Buffer | string) => {
      try {
        const msg = JSON.parse(raw.toString());
        await matchManager.handleCommand(matchId, msg);
      } catch {
        // ignore malformed commands
      }
    });

    socket.on('close', () => {
      unsubscribe();
    });
  });

  // ============================================================================
  // STAGE 4-7: LEADERBOARDS, SEASON ROLLOVER, TRANSFERS, TRAINING, AI & SNAPSHOTS
  // ============================================================================

  app.get('/api/saves/:saveId/leaderboards', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });
    return getSeasonLeaderboards(prisma, saveId);
  });

  app.post('/api/saves/:saveId/season/rollover', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });
    try {
      const result = await rollOverToNextSeason(prisma, saveId);
      return result;
    } catch (err) {
      return reply.status(400).send({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/saves/:saveId/transfers/offer', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { clubs: { where: { isUserControlled: true } } },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });

    const schema = z.object({
      gamePlayerId: z.string().min(1),
      feeEur: z.number().int().min(0),
      installmentsEur: z.number().int().min(0).optional(),
      offeredWageWeeklyEur: z.number().int().min(1000),
      contractYears: z.number().int().min(1).max(6).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: '无效的转会报价参数。' });

    try {
      const res = await submitTransferOffer(prisma, {
        saveId,
        buyerClubId: save.clubs[0].id,
        ...parsed.data,
      });
      return res;
    } catch (err) {
      return reply.status(400).send({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/saves/:saveId/scouting/:playerId', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId, playerId } = req.params as { saveId: string; playerId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { clubs: { where: { isUserControlled: true } } },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });
    return generateScoutReport(prisma, saveId, save.clubs[0].id, playerId);
  });

  app.post('/api/saves/:saveId/players/:playerId/renew', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId, playerId } = req.params as { saveId: string; playerId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const body = z
      .object({
        newWageWeeklyEur: z.number().int().min(1000),
        years: z.number().int().min(1).max(6),
        squadRole: z.string().default('REGULAR_STARTER'),
      })
      .parse(req.body);
    return renewPlayerContract(prisma, saveId, playerId, body.newWageWeeklyEur, body.years, body.squadRole);
  });

  app.post('/api/saves/:saveId/players/:playerId/unit', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId, playerId } = req.params as { saveId: string; playerId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });
    const { squadUnit } = z.object({ squadUnit: z.enum(['FIRST_TEAM', 'U21', 'U18']) }).parse(req.body);
    await updatePlayerSquadUnit(prisma, saveId, playerId, squadUnit);
    return { ok: true, squadUnit };
  });

  app.get('/api/saves/:saveId/training', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { clubs: { where: { isUserControlled: true } } },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });
    const plan = await getOrCreateTrainingPlan(prisma, saveId, save.clubs[0].id);
    return { plan };
  });

  app.put('/api/saves/:saveId/training', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { clubs: { where: { isUserControlled: true } } },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });
    const body = z
      .object({
        intensity: z.enum(['LIGHT', 'NORMAL', 'HEAVY']),
        focus: z.enum(['TACTICAL', 'PHYSICAL', 'TECHNICAL', 'SET_PIECES']),
      })
      .parse(req.body);
    const plan = await updateTrainingPlan(prisma, saveId, save.clubs[0].id, body);
    return { plan };
  });

  app.get('/api/saves/:saveId/assistant', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { clubs: { where: { isUserControlled: true } } },
    });
    if (!save || !save.clubs[0]) return reply.status(404).send({ error: '存档不存在。' });
    return generateAssistantBriefing(prisma, saveId, save.clubs[0].id);
  });

  app.get('/api/saves/:saveId/snapshots', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });
    const snapshots = await prisma.saveSnapshot.findMany({
      where: { saveId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return { snapshots };
  });

  app.post('/api/saves/:saveId/snapshots', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });
    const { label } = z.object({ label: z.string().optional() }).parse(req.body ?? {});
    const snapshot = await createSaveSnapshot(prisma, saveId, label);
    return { snapshot };
  });

  // ============================================================================
  // FC26/27-STYLE SOCIAL MEDIA FEED & POST-MATCH PRESS CONFERENCES
  // ============================================================================

  app.get('/api/saves/:saveId/social', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId } = req.params as { saveId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    await ensureInitialSocialFeed(prisma, saveId);

    const [posts, pressConferences] = await Promise.all([
      prisma.socialPost.findMany({
        where: { saveId },
        include: { comments: { orderBy: { createdAt: 'asc' } } },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.pressConference.findMany({
        where: { saveId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    return { posts, pressConferences };
  });

  app.post('/api/saves/:saveId/social/:postId/like', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId, postId } = req.params as { saveId: string; postId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const post = await prisma.socialPost.findFirst({ where: { id: postId, saveId } });
    if (!post) return reply.status(404).send({ error: '动态不存在。' });

    const nextLiked = !post.userLiked;
    const updated = await prisma.socialPost.update({
      where: { id: postId },
      data: {
        userLiked: nextLiked,
        likesCount: { increment: nextLiked ? 1 : -1 },
      },
    });

    if (nextLiked && post.authorPlayerId) {
      await prisma.gamePlayerCondition.updateMany({
        where: { gamePlayerId: post.authorPlayerId },
        data: { morale: { increment: 2 } },
      });
    }

    return { post: updated };
  });

  app.post('/api/saves/:saveId/social/:postId/reply', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId, postId } = req.params as { saveId: string; postId: string };
    const save = await prisma.saveGame.findFirst({
      where: { id: saveId, userId: auth.userId },
      include: { managers: true },
    });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const { content } = z.object({ content: z.string().min(1).max(200) }).parse(req.body);
    const post = await prisma.socialPost.findFirst({ where: { id: postId, saveId } });
    if (!post) return reply.status(404).send({ error: '动态不存在。' });

    const managerName = save.managers[0]?.name ?? '主教练';
    const comment = await prisma.socialComment.create({
      data: {
        postId,
        authorType: 'MANAGER',
        authorName: `${managerName} (主教练)`,
        authorHandle: '@HeadCoach',
        content,
        likesCount: 420,
      },
    });

    await prisma.socialPost.update({
      where: { id: postId },
      data: { managerReply: content },
    });

    if (post.authorPlayerId) {
      await prisma.gamePlayerCondition.updateMany({
        where: { gamePlayerId: post.authorPlayerId },
        data: { morale: { increment: 3 } },
      });
    }

    return { comment };
  });

  app.post('/api/saves/:saveId/press/:pressId/answer', { preHandler: [requireAuth] }, async (req, reply) => {
    const auth = getAuthUser(req);
    const { saveId, pressId } = req.params as { saveId: string; pressId: string };
    const save = await prisma.saveGame.findFirst({ where: { id: saveId, userId: auth.userId } });
    if (!save) return reply.status(404).send({ error: '存档不存在。' });

    const { answers } = z.object({ answers: z.record(z.string(), z.string()) }).parse(req.body);
    try {
      return await submitPressConferenceAnswers(prisma, saveId, pressId, answers);
    } catch (err) {
      return reply.status(400).send({ error: err instanceof Error ? err.message : String(err) });
    }
  });
}
