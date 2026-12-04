import type { PrismaClient } from '@prisma/client';
import {
  generatePlayerAttributes,
  SeededRNG,
  type PositionCode,
} from '@pitch-command/shared';
import { buildEplDoubleRoundRobinFixtures } from '../data-providers/epl-snapshot-data.js';
import { MatchSessionManager } from '../match-engine/session-manager.js';

const YOUTH_SURNAMES = [
  'Walker', 'Bennett', 'Hughes', 'Clarke', 'Foster', 'Palmer', 'Brooks', 'Reid',
  'Ward', 'Collins', 'Price', 'Morris', 'Powell', 'Shaw', 'Barker', 'Ellis',
  'Gomez', 'Silva', 'Diallo', 'Kone', 'Larsen', 'Lindholm', 'Kowalski', 'Novak',
];
const YOUTH_FIRST = [
  'Jack', 'Oliver', 'Harry', 'George', 'Noah', 'Leo', 'Theo', 'Alfie',
  'Callum', 'Finley', 'Lucas', 'Mateo', 'Enzo', 'Sami', 'Rayan', 'Luka',
];
const POSITIONS: PositionCode[] = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];

/**
 * Aggregated EPL season player leaderboards (scorers, assists, avg rating)
 * strictly computed from real MatchPlayerStats rows.
 */
export async function getSeasonLeaderboards(prisma: PrismaClient, saveId: string) {
  const stats = await prisma.matchPlayerStats.findMany({
    where: { match: { saveId, status: 'FINISHED' } },
    include: {
      gamePlayer: {
        select: {
          id: true,
          name: true,
          nameZh: true,
          primaryPos: true,
          gameClub: { select: { id: true, nameZh: true, tla: true, primaryColor: true } },
        },
      },
    },
  });

  const agg = new Map<
    string,
    {
      playerId: string;
      name: string;
      nameZh: string | null;
      primaryPos: string;
      clubNameZh: string;
      clubTla: string;
      clubColor: string;
      appearances: number;
      minutes: number;
      goals: number;
      assists: number;
      xg: number;
      ratingSum: number;
      yellowCards: number;
      redCards: number;
    }
  >();

  for (const s of stats) {
    const cur = agg.get(s.gamePlayerId) ?? {
      playerId: s.gamePlayerId,
      name: s.gamePlayer.name,
      nameZh: s.gamePlayer.nameZh,
      primaryPos: s.gamePlayer.primaryPos,
      clubNameZh: s.gamePlayer.gameClub?.nameZh ?? '-',
      clubTla: s.gamePlayer.gameClub?.tla ?? '-',
      clubColor: s.gamePlayer.gameClub?.primaryColor ?? '#10b981',
      appearances: 0,
      minutes: 0,
      goals: 0,
      assists: 0,
      xg: 0,
      ratingSum: 0,
      yellowCards: 0,
      redCards: 0,
    };
    cur.appearances++;
    cur.minutes += s.minutesPlayed;
    cur.goals += s.goals;
    cur.assists += s.assists;
    cur.xg = Number((cur.xg + s.xg).toFixed(2));
    cur.ratingSum += s.rating;
    cur.yellowCards += s.yellowCards;
    cur.redCards += s.redCards;
    agg.set(s.gamePlayerId, cur);
  }

  const all = [...agg.values()].map((r) => ({
    ...r,
    avgRating: r.appearances > 0 ? Number((r.ratingSum / r.appearances).toFixed(2)) : 0,
  }));

  return {
    topScorers: [...all].sort((a, b) => b.goals - a.goals || b.xg - a.xg).slice(0, 20),
    topAssists: [...all].sort((a, b) => b.assists - a.assists || b.goals - a.goals).slice(0, 20),
    topRatings: [...all]
      .filter((a) => a.appearances >= 1)
      .sort((a, b) => b.avgRating - a.avgRating || b.appearances - a.appearances)
      .slice(0, 20),
  };
}

/**
 * Simulates all scheduled matches for a given matchday (including user match if requested)
 * or fast-forwards remaining season fixtures for multi-season testing.
 */
export async function simulateMatchdayAll(
  prisma: PrismaClient,
  matchManager: MatchSessionManager,
  saveId: string,
  matchday: number
) {
  const fixtures = await prisma.saveFixture.findMany({
    where: { saveId, matchday, status: 'SCHEDULED' },
    include: { homeClub: true, awayClub: true },
  });

  for (const f of fixtures) {
    const { match } = await matchManager.openOrCreateMatchForFixture(saveId, f.id);
    await matchManager.handleCommand(match.id, { type: 'FINISH_NOW' });
  }
}

/**
 * End-of-season settlement & next-season rollover:
 * - Crowns EPL champion & awards league prize money
 * - Records PlayerCareerHistory from actual MatchPlayerStats
 * - Ages all players by +1, handles retirements (age >= 35)
 * - Generates new U18 youth intake for every club
 * - Generates new 38-matchday 380-fixture schedule & fresh LeagueStanding rows
 * - Real Data Layer remains 100% untouched
 */
export async function rollOverToNextSeason(prisma: PrismaClient, saveId: string) {
  const save = await prisma.saveGame.findUniqueOrThrow({
    where: { id: saveId },
    include: { clubs: { include: { finances: true } } },
  });

  const pendingCount = await prisma.saveFixture.count({
    where: { saveId, seasonYear: save.seasonYear, status: { not: 'FINISHED' } },
  });
  if (pendingCount > 0) {
    throw new Error(`本赛季尚有 ${pendingCount} 场比赛未完成，无法进行赛季结算。`);
  }

  const standings = await prisma.leagueStanding.findMany({
    where: { saveId, seasonYear: save.seasonYear },
    include: { gameClub: true },
    orderBy: [{ points: 'desc' }, { goalDifference: 'desc' }, { goalsFor: 'desc' }],
  });

  const champion = standings[0]?.gameClub;
  const nextYear = save.seasonYear + 1;
  const nextLabel = `${nextYear}/${String((nextYear + 1) % 100).padStart(2, '0')}`;
  const rng = new SeededRNG(save.rngSeed + nextYear * 997);

  // 1. Award prize money based on final rank (1st: €65M -> 20th: €18M)
  for (let i = 0; i < standings.length; i++) {
    const s = standings[i];
    const prize = Math.round((65 - i * 2.4) * 1_000_000);
    await prisma.gameClubFinances.updateMany({
      where: { gameClubId: s.gameClubId },
      data: {
        balanceEur: { increment: prize },
        transferBudgetEur: { increment: Math.round(prize * 0.45) },
      },
    });
  }

  // 2. Archive PlayerCareerHistory for this season
  const leaderboards = await getSeasonLeaderboards(prisma, saveId);
  const allMatchStats = await prisma.matchPlayerStats.findMany({
    where: { match: { saveId, status: 'FINISHED', fixture: { seasonYear: save.seasonYear } } },
    include: { gamePlayer: { include: { gameClub: true } } },
  });
  const careerAgg = new Map<string, { clubName: string; apps: number; goals: number; assists: number; ratingSum: number }>();
  for (const ms of allMatchStats) {
    const c = careerAgg.get(ms.gamePlayerId) ?? {
      clubName: ms.gamePlayer.gameClub?.nameZh ?? '-',
      apps: 0,
      goals: 0,
      assists: 0,
      ratingSum: 0,
    };
    c.apps++;
    c.goals += ms.goals;
    c.assists += ms.assists;
    c.ratingSum += ms.rating;
    careerAgg.set(ms.gamePlayerId, c);
  }
  if (careerAgg.size > 0) {
    await prisma.playerCareerHistory.createMany({
      data: [...careerAgg.entries()].map(([gamePlayerId, v]) => ({
        gamePlayerId,
        seasonLabel: save.seasonLabel,
        clubName: v.clubName,
        appearances: v.apps,
        goals: v.goals,
        assists: v.assists,
        avgRating: Number((v.ratingSum / Math.max(1, v.apps)).toFixed(2)),
      })),
    });
  }

  // 3. Age players +1, process retirements & aging decline
  const allPlayers = await prisma.gamePlayer.findMany({ where: { saveId } });
  let retiredCount = 0;
  for (const p of allPlayers) {
    const newAge = p.age + 1;
    const retireProb = newAge >= 38 ? 0.85 : newAge >= 36 ? 0.45 : newAge >= 35 ? 0.2 : 0;
    if (retireProb > 0 && rng.next() < retireProb) {
      await prisma.gamePlayer.update({
        where: { id: p.id },
        data: { age: newAge, gameClubId: null, squadUnit: 'RETIRED' },
      });
      retiredCount++;
    } else {
      const caDelta = newAge <= 22 ? 2 : newAge >= 32 ? -2 : 0;
      await prisma.gamePlayer.update({
        where: { id: p.id },
        data: {
          age: newAge,
          currentAbility: Math.max(85, Math.min(p.potentialAbility, p.currentAbility + caDelta)),
        },
      });
    }
  }

  // 4. Generate 2 new U18 youth intake players per club
  let youthGenerated = 0;
  for (const club of save.clubs) {
    for (let k = 0; k < 2; k++) {
      const pos = POSITIONS[rng.int(0, POSITIONS.length - 1)];
      const first = YOUTH_FIRST[rng.int(0, YOUTH_FIRST.length - 1)];
      const last = YOUTH_SURNAMES[rng.int(0, YOUTH_SURNAMES.length - 1)];
      const name = `${first} ${last}`;
      const baseCa = Math.min(130, 95 + Math.round(club.youthFacility * 1.4) + rng.int(-5, 10));
      const basePa = Math.min(185, baseCa + rng.int(18, 48));
      const dob = new Date(Date.UTC(nextYear - 17, rng.int(0, 11), rng.int(1, 28)));
      const attrOut = generatePlayerAttributes({
        externalId: `youth-${saveId}-${nextYear}-${club.tla}-${k}`,
        primaryPos: pos,
        age: 17,
        baseCa,
      });

      await prisma.gamePlayer.create({
        data: {
          saveId,
          gameClubId: club.id,
          name,
          nameZh: name,
          age: 17,
          dateOfBirth: dob,
          nationality: 'ENG',
          primaryPos: pos,
          secondaryPos: [],
          preferredFoot: rng.next() < 0.25 ? 'left' : 'right',
          squadUnit: 'U18',
          shirtNumber: 70 + rng.int(1, 28),
          marketValueEur: 1_500_000 + (basePa - 120) * 80_000,
          currentAbility: baseCa,
          potentialAbility: basePa,
          reputation: 35,
          attributes: {
            create: {
              ...attrOut.attributes,
              modelVersion: attrOut.modelVersion,
              confidence: 0.65,
              estimationNote: `${nextLabel} 青训营新晋球员`,
            },
          },
          development: { create: { trainingFocus: 'BALANCED', growthTrend: 0.7, professionalism: rng.int(10, 18) } },
          condition: { create: { fitness: 96, sharpness: 82, fatigue: 5, morale: 80, formLast5: [] } },
          contracts: {
            create: {
              version: 1,
              wageWeeklyEur: 4_500,
              squadRole: 'YOUTH',
              startedAt: new Date(Date.UTC(nextYear, 6, 1)),
              expiresAt: new Date(Date.UTC(nextYear + 3, 5, 30)),
              isActive: true,
            },
          },
        },
      });
      youthGenerated++;
    }
  }

  // 5. Generate next season's 380 fixtures & fresh standings
  const clubIds = save.clubs.map((c) => c.id);
  const newFixtures = buildEplDoubleRoundRobinFixtures(clubIds, nextYear);
  await prisma.saveFixture.createMany({
    data: newFixtures.map((f) => ({
      saveId,
      seasonYear: nextYear,
      matchday: f.matchday,
      kickoffAt: new Date(f.kickoffAt),
      homeClubId: f.homeClubExternalId,
      awayClubId: f.awayClubExternalId,
      status: 'SCHEDULED',
    })),
  });

  await prisma.leagueStanding.createMany({
    data: clubIds.map((gameClubId) => ({
      saveId,
      seasonYear: nextYear,
      gameClubId,
    })),
  });

  // Reset player condition/yellows for new season
  await prisma.gamePlayerCondition.updateMany({
    where: { gamePlayer: { saveId } },
    data: { fitness: 96, fatigue: 5, yellowCardsSeason: 0, suspendedMatches: 0, formLast5: [] },
  });

  const nextStartDate = new Date(Date.UTC(nextYear, 7, 10, 9, 0, 0));
  await prisma.saveGame.update({
    where: { id: saveId },
    data: {
      seasonYear: nextYear,
      seasonLabel: nextLabel,
      currentMatchday: 1,
      currentDate: nextStartDate,
    },
  });

  const topScorer = leaderboards.topScorers[0];
  await prisma.gameNews.create({
    data: {
      saveId,
      gameDate: nextStartDate,
      category: 'BOARD',
      title: `${save.seasonLabel} 赛季圆满收官，${nextLabel} 新赛季启航！`,
      body: `${champion?.nameZh ?? '冠军球队'} 夺得 ${save.seasonLabel} 英超冠军！金靴得主：${topScorer ? `${topScorer.nameZh || topScorer.name} (${topScorer.goals}球)` : '暂无'}。休赛期共有 ${retiredCount} 名老将退役，各队青训营提拔 ${youthGenerated} 名 U18 新星。`,
    },
  });

  await prisma.saveEvent.create({
    data: {
      saveId,
      gameDate: nextStartDate,
      type: 'SEASON_ROLLOVER',
      payload: {
        completedSeason: save.seasonLabel,
        nextSeason: nextLabel,
        champion: champion?.nameZh,
        retiredCount,
        youthGenerated,
      },
    },
  });

  return {
    completedSeason: save.seasonLabel,
    nextSeason: nextLabel,
    champion: champion?.nameZh,
    retiredCount,
    youthGenerated,
  };
}
