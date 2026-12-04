import type { PrismaClient } from '@prisma/client';
import { SeededRNG } from '@pitch-command/shared';
import { submitTransferOffer } from '../transfer-engine/transfer-service.js';

/**
 * Autonomous AI Club transfer activity.
 * Runs during transfer windows / periodic matchdays; strictly obeys club budgets & wages.
 */
export async function runAiClubMarketTick(prisma: PrismaClient, saveId: string) {
  const save = await prisma.saveGame.findUniqueOrThrow({ where: { id: saveId } });
  const rng = new SeededRNG(SeededRNG.hashString(`ai-market:${saveId}:${save.currentMatchday}`));

  // Only run active AI transfers in August (MD 1-4) and January (MD 20-24) windows
  const inWindow = save.currentMatchday <= 4 || (save.currentMatchday >= 20 && save.currentMatchday <= 24);
  if (!inWindow) return { completedTransfers: 0 };

  const aiClubs = await prisma.gameClub.findMany({
    where: { saveId, isUserControlled: false },
    include: { finances: true },
  });
  if (aiClubs.length < 2) return { completedTransfers: 0 };

  // Pick 1-2 AI clubs with healthy transfer budgets
  const wealthy = aiClubs.filter((c) => (c.finances?.transferBudgetEur ?? 0) >= 20_000_000);
  if (wealthy.length === 0) return { completedTransfers: 0 };

  const buyer = wealthy[rng.int(0, wealthy.length - 1)];
  const maxFee = Math.round((buyer.finances!.transferBudgetEur * 0.55) / 100_000) * 100_000;

  // Find a realistic target from another AI club
  const candidates = await prisma.gamePlayer.findMany({
    where: {
      saveId,
      gameClubId: { not: buyer.id },
      gameClub: { isUserControlled: false },
      age: { lte: 28 },
      marketValueEur: { lte: maxFee, gte: 8_000_000 },
    },
    include: { contracts: { where: { isActive: true }, take: 1 } },
    orderBy: { currentAbility: 'desc' },
    take: 15,
  });

  if (candidates.length === 0) return { completedTransfers: 0 };
  const target = candidates[rng.int(0, candidates.length - 1)];
  const curWage = target.contracts[0]?.wageWeeklyEur ?? 45_000;
  const offerFee = Math.min(buyer.finances!.transferBudgetEur, Math.round((target.marketValueEur * 1.18) / 100_000) * 100_000);
  const offerWage = Math.round((curWage * 1.2) / 1000) * 1000;

  try {
    const res = await submitTransferOffer(prisma, {
      saveId,
      buyerClubId: buyer.id,
      gamePlayerId: target.id,
      feeEur: offerFee,
      offeredWageWeeklyEur: offerWage,
      contractYears: 4,
    });
    return { completedTransfers: res.status === 'ACCEPTED' ? 1 : 0, lastResult: res };
  } catch {
    return { completedTransfers: 0 };
  }
}

/**
 * Structured, 100% DB-grounded Assistant Manager & Pre-Match Opponent Briefing.
 * Never fabricates players, stats, or match outcomes.
 */
export async function generateAssistantBriefing(
  prisma: PrismaClient,
  saveId: string,
  userClubId: string
) {
  const [club, players, nextFixture, standings] = await Promise.all([
    prisma.gameClub.findUniqueOrThrow({ where: { id: userClubId } }),
    prisma.gamePlayer.findMany({
      where: { saveId, gameClubId: userClubId, squadUnit: 'FIRST_TEAM' },
      include: { condition: true, injuries: { where: { isActive: true } } },
    }),
    prisma.saveFixture.findFirst({
      where: {
        saveId,
        status: 'SCHEDULED',
        OR: [{ homeClubId: userClubId }, { awayClubId: userClubId }],
      },
      include: {
        homeClub: true,
        awayClub: true,
      },
      orderBy: { matchday: 'asc' },
    }),
    prisma.leagueStanding.findMany({
      where: { saveId },
      orderBy: [{ points: 'desc' }, { goalDifference: 'desc' }],
    }),
  ]);

  const tired = players.filter((p) => (p.condition?.fitness ?? 90) < 75);
  const injured = players.filter((p) => p.injuries.length > 0);
  const rank = standings.findIndex((s) => s.gameClubId === userClubId) + 1;

  const tips: string[] = [];
  if (tired.length > 0) {
    tips.push(
      `体能预警：${tired.slice(0, 3).map((p) => p.nameZh || p.name).join('、')} 当前体能低于 75%，建议轮换或降低本周训练强度。`
    );
  } else {
    tips.push('一线队主力体能充沛，适合在下一轮保持既定比赛节奏与压迫强度。');
  }

  if (injured.length > 0) {
    tips.push(`医疗室提示：目前有 ${injured.length} 名一线队球员处于伤病恢复期，请提前检查替补席深度。`);
  }

  let opponentNote = '本赛季全部英超赛程已完成，可前往积分榜/俱乐部页面进行赛季结算。';
  if (nextFixture) {
    const opp = nextFixture.homeClubId === userClubId ? nextFixture.awayClub : nextFixture.homeClub;
    const isHome = nextFixture.homeClubId === userClubId;
    const oppStar = await prisma.gamePlayer.findFirst({
      where: { saveId, gameClubId: opp.id },
      orderBy: { currentAbility: 'desc' },
    });
    const oppRank = standings.findIndex((s) => s.gameClubId === opp.id) + 1;
    opponentNote = `第 ${nextFixture.matchday} 轮将${isHome ? '主场迎战' : '客场挑战'} ${opp.nameZh}（当前第 ${oppRank || '-'} 名，声望 ${opp.reputation}）。对方核心威胁球员为 ${oppStar ? `${oppStar.nameZh || oppStar.name} (${oppStar.primaryPos})` : '主力锋线'}，建议针对其活动区域安排贴身盯防。`;
  }

  // Dynamic board confidence note based on actual rank
  const boardNote =
    rank > 0 && rank <= 4
      ? `董事会对球队当前第 ${rank} 名的强势表现非常满意（信任度 ${club.boardConfidence}%）。`
      : rank >= 15
      ? `球队目前位列第 ${rank} 名，董事会要求尽快在接下来的联赛中抢分扭转颓势。`
      : `球队当前排名第 ${rank || '-'} 位，整体走势符合董事会预期（目标：${club.boardObjective}）。`;

  return {
    opponentNote,
    boardNote,
    tips,
  };
}

/**
 * Creates a persistent SaveSnapshot checkpoint for backup & audit.
 */
export async function createSaveSnapshot(prisma: PrismaClient, saveId: string, label?: string) {
  const [save, standings, clubs] = await Promise.all([
    prisma.saveGame.findUniqueOrThrow({ where: { id: saveId } }),
    prisma.leagueStanding.findMany({
      where: { saveId, seasonYear: undefined },
      include: { gameClub: { select: { nameZh: true, tla: true } } },
      orderBy: [{ points: 'desc' }, { goalDifference: 'desc' }],
    }),
    prisma.gameClub.findMany({
      where: { saveId, isUserControlled: true },
      include: { finances: true },
    }),
  ]);

  const snapshot = await prisma.saveSnapshot.create({
    data: {
      saveId,
      label: label?.trim() || `${save.seasonLabel} 第 ${save.currentMatchday} 轮备份`,
      gameDate: save.currentDate,
      payloadJson: {
        seasonLabel: save.seasonLabel,
        currentMatchday: save.currentMatchday,
        userClub: clubs[0]?.nameZh,
        balanceEur: clubs[0]?.finances?.balanceEur,
        top5: standings.slice(0, 5).map((s) => ({ club: s.gameClub.nameZh, pts: s.points })),
      },
    },
  });
  return snapshot;
}
