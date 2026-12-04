import type { PrismaClient } from '@prisma/client';
import {
  computePositionFit,
  createDefaultTacticFromFormation,
  FORMATION_TEMPLATES,
  generatePlayerAttributes,
  type PositionCode,
} from '@pitch-command/shared';
import { ensureInitialSocialFeed } from '../world-simulation/social-service.js';

export interface CreateSaveInput {
  userId: string;
  saveName: string;
  managerName: string;
  managerNationality?: string;
  realClubId: string;
  providerCode?: string;
}

const BUDGET_DEFAULTS: Record<
  string,
  { balance: number; transfer: number; wageWeekly: number; sponsor: number; objective: string; fac: number }
> = {
  giant: {
    balance: 185_000_000,
    transfer: 95_000_000,
    wageWeekly: 4_200_000,
    sponsor: 95_000_000,
    objective: '争夺英超冠军并确保欧冠资格',
    fac: 18,
  },
  europe: {
    balance: 110_000_000,
    transfer: 55_000_000,
    wageWeekly: 2_600_000,
    sponsor: 52_000_000,
    objective: '力争英超前六并锁定欧战席位',
    fac: 16,
  },
  'mid-table': {
    balance: 68_000_000,
    transfer: 32_000_000,
    wageWeekly: 1_750_000,
    sponsor: 32_000_000,
    objective: '稳居英超中游并避免卷入保级战',
    fac: 14,
  },
  relegation: {
    balance: 42_000_000,
    transfer: 22_000_000,
    wageWeekly: 1_100_000,
    sponsor: 20_000_000,
    objective: '全力完成英超保级目标',
    fac: 12,
  },
};

function pickBestLineup(
  players: Array<{ id: string; primaryPos: string; secondaryPos: string[]; currentAbility: number; squadUnit: string }>,
  formationKey = '4-3-3'
): { starterIds: Array<string | null>; subIds: string[] } {
  const tpl = FORMATION_TEMPLATES[formationKey] ?? FORMATION_TEMPLATES['4-3-3'];
  const pool = [...players].sort((a, b) => b.currentAbility - a.currentAbility);
  const used = new Set<string>();
  const starterIds: Array<string | null> = [];

  for (const slot of tpl.slots) {
    let bestPlayer: (typeof pool)[number] | null = null;
    let bestScore = -1;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      const fit = computePositionFit(
        slot.position,
        p.primaryPos as PositionCode,
        p.secondaryPos as PositionCode[]
      );
      if (slot.position === 'GK' && p.primaryPos !== 'GK') continue;
      if (slot.position !== 'GK' && p.primaryPos === 'GK') continue;
      const score = fit * 100 + p.currentAbility * 0.65 + (p.squadUnit === 'FIRST_TEAM' ? 12 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestPlayer = p;
      }
    }
    if (bestPlayer) {
      used.add(bestPlayer.id);
      starterIds.push(bestPlayer.id);
    } else {
      starterIds.push(null);
    }
  }

  const subIds = pool
    .filter((p) => !used.has(p.id))
    .slice(0, 9)
    .map((p) => p.id);

  return { starterIds, subIds };
}

/**
 * Clones the latest Real Football Data snapshot into an isolated SaveGame.
 * Real data remains untouched by all future in-game mutations.
 */
export async function createSaveGameFromRealSnapshot(
  prisma: PrismaClient,
  input: CreateSaveInput
) {
  const targetClub = await prisma.realClub.findUnique({
    where: { id: input.realClubId },
    include: { provider: true, competition: true },
  });
  if (!targetClub) {
    throw new Error('所选俱乐部不存在于真实数据库中。');
  }

  const realClubs = await prisma.realClub.findMany({
    where: { providerId: targetClub.providerId, competitionId: targetClub.competitionId },
    include: {
      memberships: {
        where: { isActive: true },
        include: { realPlayer: true },
      },
    },
    orderBy: { name: 'asc' },
  });

  if (realClubs.length < 2) {
    throw new Error('真实数据库尚未导入完整英超球队，请先执行数据同步。');
  }

  const realSeason = await prisma.realSeason.findFirst({
    where: { competitionId: targetClub.competitionId ?? undefined, isCurrent: true },
    include: { fixtures: { orderBy: [{ matchday: 'asc' }, { kickoffAt: 'asc' }] } },
  });

  const seasonYear = realSeason?.year ?? 2025;
  const seasonLabel = realSeason?.label ?? '2025/26';
  const startDate = new Date(Date.UTC(seasonYear, 7, 10, 9, 0, 0)); // 2025-08-10

  const save = await prisma.saveGame.create({
    data: {
      userId: input.userId,
      name: input.saveName.trim() || `${targetClub.nameZh} 执教存档`,
      currentDate: startDate,
      seasonYear,
      seasonLabel,
      currentMatchday: 1,
      realDataSnapshotVer: targetClub.dataVersion,
      realDataProvider: targetClub.provider.code,
      rngSeed: Math.floor(Date.now() % 1_000_000_000),
    },
  });

  const manager = await prisma.manager.create({
    data: {
      saveId: save.id,
      userId: input.userId,
      name: input.managerName.trim() || '主教练',
      nationality: input.managerNationality ?? 'CN',
      reputation: 60,
    },
  });

  const gameClubIdByReal = new Map<string, string>();
  let userGameClubId = '';

  for (const rc of realClubs) {
    const budget = BUDGET_DEFAULTS[rc.budgetTier] ?? BUDGET_DEFAULTS['mid-table'];
    const isUser = rc.id === targetClub.id;
    const gc = await prisma.gameClub.create({
      data: {
        saveId: save.id,
        realClubId: rc.id,
        name: rc.name,
        nameZh: rc.nameZh,
        shortName: rc.shortName,
        tla: rc.tla,
        primaryColor: rc.primaryColor,
        secondaryColor: rc.secondaryColor,
        stadiumName: rc.stadiumName ?? `${rc.name} Stadium`,
        stadiumCapacity: rc.stadiumCapacity ?? 40000,
        reputation: rc.reputation,
        clubArchetype: rc.budgetTier,
        trainingFacility: budget.fac,
        youthFacility: Math.max(10, budget.fac - 1),
        boardObjective: budget.objective,
        isUserControlled: isUser,
      },
    });
    gameClubIdByReal.set(rc.id, gc.id);
    if (isUser) userGameClubId = gc.id;

    let totalWage = 0;
    const clubGamePlayers: Array<{
      id: string;
      primaryPos: string;
      secondaryPos: string[];
      currentAbility: number;
      squadUnit: string;
    }> = [];

    for (const m of rc.memberships) {
      const rp = m.realPlayer;
      const age = Math.max(16, seasonYear - rp.dateOfBirth.getUTCFullYear());
      const modelOut = generatePlayerAttributes({
        externalId: rp.externalId,
        primaryPos: rp.primaryPos as PositionCode,
        age,
        baseCa: rp.baseCa,
        heightCm: rp.heightCm,
      });

      const gp = await prisma.gamePlayer.create({
        data: {
          saveId: save.id,
          realPlayerId: rp.id,
          gameClubId: gc.id,
          name: rp.name,
          nameZh: rp.nameZh,
          age,
          dateOfBirth: rp.dateOfBirth,
          nationality: rp.nationality,
          primaryPos: rp.primaryPos,
          secondaryPos: rp.secondaryPos,
          preferredFoot: rp.preferredFoot,
          squadUnit: m.squadUnit,
          shirtNumber: m.shirtNumber,
          marketValueEur: rp.marketValueEur,
          currentAbility: rp.baseCa,
          potentialAbility: rp.basePa,
          reputation: Math.min(99, Math.round(rp.baseCa / 2)),
          attributes: {
            create: {
              ...modelOut.attributes,
              modelVersion: modelOut.modelVersion,
              confidence: modelOut.confidence,
              estimationNote: modelOut.estimationNote,
            },
          },
          development: {
            create: {
              trainingFocus: 'BALANCED',
              growthTrend: age <= 23 ? 0.4 : age >= 31 ? -0.25 : 0.05,
              professionalism: 12 + (rp.baseCa % 7),
            },
          },
          condition: {
            create: {
              fitness: 94,
              sharpness: 86,
              fatigue: 10,
              morale: 76,
              injuryRisk: 8,
              formLast5: [],
            },
          },
          contracts: {
            create: {
              version: 1,
              wageWeeklyEur: rp.estimatedWageEur,
              appearanceBonus: Math.round(rp.estimatedWageEur * 0.08),
              goalBonus: rp.primaryPos === 'ST' || rp.primaryPos === 'LW' || rp.primaryPos === 'RW' ? Math.round(rp.estimatedWageEur * 0.1) : 0,
              squadRole:
                m.squadUnit !== 'FIRST_TEAM'
                  ? 'YOUTH'
                  : rp.baseCa >= 162
                  ? 'STAR_PLAYER'
                  : rp.baseCa >= 150
                  ? 'IMPORTANT'
                  : 'REGULAR_STARTER',
              startedAt: new Date(Date.UTC(seasonYear - 1, 6, 1)),
              expiresAt: m.contractEnd ?? new Date(Date.UTC(seasonYear + 3, 5, 30)),
              isActive: true,
            },
          },
        },
      });
      totalWage += rp.estimatedWageEur;
      clubGamePlayers.push({
        id: gp.id,
        primaryPos: gp.primaryPos,
        secondaryPos: gp.secondaryPos,
        currentAbility: gp.currentAbility,
        squadUnit: gp.squadUnit,
      });
    }

    await prisma.gameClubFinances.create({
      data: {
        gameClubId: gc.id,
        balanceEur: budget.balance,
        transferBudgetEur: budget.transfer,
        wageBudgetWeeklyEur: Math.max(budget.wageWeekly, Math.round(totalWage * 1.15)),
        currentWageWeeklyEur: totalWage,
        sponsorIncomeAnnualEur: budget.sponsor,
      },
    });

    await prisma.leagueStanding.create({
      data: {
        saveId: save.id,
        seasonYear,
        gameClubId: gc.id,
      },
    });

    // Create default staff for user club (and minimal for AI clubs)
    await prisma.gameStaff.create({
      data: {
        saveId: save.id,
        gameClubId: gc.id,
        name: `${rc.shortName} 助理教练`,
        role: 'ASSISTANT_MANAGER',
        attributes: { create: { tactical: 14, coaching: 14, judgingCa: 14, judgingPa: 14 } },
      },
    });

    // Pick best default formation and lineup
    const defaultForm =
      rc.budgetTier === 'relegation' ? '4-4-2' : rc.reputation >= 85 ? '4-3-3' : '4-2-3-1';
    const { starterIds, subIds } = pickBestLineup(clubGamePlayers, defaultForm);
    const tacticCfg = createDefaultTacticFromFormation(defaultForm, starterIds, subIds);

    await prisma.saveTactic.create({
      data: {
        saveId: save.id,
        gameClubId: gc.id,
        slotIndex: 0,
        name: tacticCfg.name,
        isActive: true,
        formationKey: tacticCfg.formationKey,
        inPossessionKey: tacticCfg.inPossessionKey,
        outPossessionKey: tacticCfg.outPossessionKey,
        mentality: tacticCfg.mentality,
        width: tacticCfg.width,
        passingDirectness: tacticCfg.passingDirectness,
        tempo: tacticCfg.tempo,
        pressingIntensity: tacticCfg.pressingIntensity,
        defensiveLine: tacticCfg.defensiveLine,
        pressingTrigger: tacticCfg.pressingTrigger,
        transitionAttack: tacticCfg.transitionAttack,
        transitionDefense: tacticCfg.transitionDefense,
        wingStrategy: tacticCfg.wingStrategy,
        setPieceFocus: tacticCfg.setPieceFocus,
        familiarity: tacticCfg.familiarity,
        complexityScore: 48,
        lineupJson: tacticCfg as unknown as object,
      },
    });
  }

  await prisma.managerClub.create({
    data: {
      managerId: manager.id,
      gameClubId: userGameClubId,
      startedAt: startDate,
      isCurrent: true,
    },
  });

  // Clone fixtures
  if (realSeason && realSeason.fixtures.length > 0) {
    const fixtureRows = realSeason.fixtures
      .map((rf) => {
        const homeClubId = gameClubIdByReal.get(rf.homeClubId);
        const awayClubId = gameClubIdByReal.get(rf.awayClubId);
        if (!homeClubId || !awayClubId) return null;
        return {
          saveId: save.id,
          seasonYear,
          matchday: rf.matchday,
          kickoffAt: rf.kickoffAt,
          homeClubId,
          awayClubId,
          status: 'SCHEDULED',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (fixtureRows.length > 0) {
      await prisma.saveFixture.createMany({ data: fixtureRows });
    }
  }

  // Initial inbox / news
  await prisma.gameNews.createMany({
    data: [
      {
        saveId: save.id,
        gameDate: startDate,
        category: 'BOARD',
        title: `欢迎执教 ${targetClub.nameZh}！`,
        body: `董事会正式任命 ${manager.name} 出任 ${targetClub.nameZh} 主教练。本赛季英超目标：${(BUDGET_DEFAULTS[targetClub.budgetTier] ?? BUDGET_DEFAULTS['mid-table']).objective}。请尽快熟悉阵容并在揭幕战前敲定主力战术。`,
        requiresAction: false,
      },
      {
        saveId: save.id,
        gameDate: startDate,
        category: 'INBOX',
        title: '助理教练：季前阵容与战术简报',
        body: '一线队 20 名主力与青年队新星均已报到。建议您前往「战术」模块检查控球与无球阶段的阵型站位，并确认揭幕战首发 11 人。',
        requiresAction: true,
      },
    ],
  });

  await prisma.saveEvent.create({
    data: {
      saveId: save.id,
      gameDate: startDate,
      type: 'SAVE_CREATED',
      actorId: manager.id,
      payload: {
        clubName: targetClub.nameZh,
        provider: targetClub.provider.code,
        snapshotVersion: targetClub.dataVersion,
      },
    },
  });

  await ensureInitialSocialFeed(prisma, save.id);

  return save;
}
