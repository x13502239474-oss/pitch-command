import type { PrismaClient } from '@prisma/client';
import { SeededRNG } from '@pitch-command/shared';

export interface TrainingConfigInput {
  intensity: 'LIGHT' | 'NORMAL' | 'HEAVY';
  focus: 'TACTICAL' | 'PHYSICAL' | 'TECHNICAL' | 'SET_PIECES';
}

export async function getOrCreateTrainingPlan(
  prisma: PrismaClient,
  saveId: string,
  gameClubId: string
) {
  const existing = await prisma.gameTrainingPlan.findFirst({
    where: { saveId, gameClubId },
    orderBy: { weekStart: 'desc' },
  });
  if (existing) return existing;

  const save = await prisma.saveGame.findUniqueOrThrow({ where: { id: saveId } });
  return prisma.gameTrainingPlan.create({
    data: {
      saveId,
      gameClubId,
      weekStart: save.currentDate,
      intensity: 'NORMAL',
      focus: 'TACTICAL',
    },
  });
}

export async function updateTrainingPlan(
  prisma: PrismaClient,
  saveId: string,
  gameClubId: string,
  input: TrainingConfigInput
) {
  const plan = await getOrCreateTrainingPlan(prisma, saveId, gameClubId);
  return prisma.gameTrainingPlan.update({
    where: { id: plan.id },
    data: {
      intensity: input.intensity,
      focus: input.focus,
    },
  });
}

/**
 * Executes a weekly training & medical cycle for the user club:
 * - Updates tactical familiarity
 * - Grows young high-PA players slightly (never unconditionally)
 * - Heavy intensity raises fatigue & real training injury risk
 * - Resolves recovered injuries
 */
export async function runWeeklyTrainingCycle(
  prisma: PrismaClient,
  saveId: string,
  gameClubId: string,
  currentDate: Date
) {
  const [plan, players, club] = await Promise.all([
    getOrCreateTrainingPlan(prisma, saveId, gameClubId),
    prisma.gamePlayer.findMany({
      where: { saveId, gameClubId },
      include: { attributes: true, condition: true, development: true, injuries: { where: { isActive: true } } },
    }),
    prisma.gameClub.findUniqueOrThrow({ where: { id: gameClubId } }),
  ]);

  const rng = new SeededRNG(SeededRNG.hashString(`${saveId}:${currentDate.toISOString().slice(0, 10)}`));

  // 1. Tactical familiarity boost
  const famDelta = plan.focus === 'TACTICAL' ? 3.5 : 1.2;
  const activeTactic = await prisma.saveTactic.findFirst({
    where: { saveId, gameClubId, isActive: true },
  });
  if (activeTactic) {
    await prisma.saveTactic.update({
      where: { id: activeTactic.id },
      data: { familiarity: Math.min(100, activeTactic.familiarity + famDelta) },
    });
  }

  // 2. Process players: injury recovery, fatigue, growth & training injury risk
  const fatigueDelta = plan.intensity === 'HEAVY' ? 9 : plan.intensity === 'NORMAL' ? 2 : -8;
  const injuryProbBase = plan.intensity === 'HEAVY' ? 0.035 : plan.intensity === 'NORMAL' ? 0.01 : 0.002;
  let newInjuries = 0;

  for (const p of players) {
    // Recover expired injuries
    for (const inj of p.injuries) {
      if (currentDate >= inj.expectedReturn) {
        await prisma.gamePlayerInjury.update({
          where: { id: inj.id },
          data: { isActive: false },
        });
      }
    }

    if (p.condition) {
      const nextFatigue = Math.max(0, Math.min(95, p.condition.fatigue + fatigueDelta));
      const nextFitness = Math.max(55, Math.min(98, 100 - Math.round(nextFatigue * 0.45)));
      await prisma.gamePlayerCondition.update({
        where: { id: p.condition.id },
        data: {
          fatigue: nextFatigue,
          fitness: nextFitness,
          injuryRisk: Math.min(90, Math.round(nextFatigue * 0.8 + (plan.intensity === 'HEAVY' ? 20 : 5))),
        },
      });

      // Realistic training injury check when overtrained
      if (p.injuries.length === 0 && rng.next() < injuryProbBase * (nextFatigue > 60 ? 2.2 : 1.0)) {
        const daysOut = rng.int(7, 28);
        await prisma.gamePlayerInjury.create({
          data: {
            gamePlayerId: p.id,
            injuryType: daysOut > 18 ? '腿筋拉伤' : '肌肉轻微拉伤',
            severity: daysOut > 18 ? 'MODERATE' : 'MINOR',
            occurredAt: currentDate,
            expectedReturn: new Date(currentDate.getTime() + daysOut * 24 * 3600 * 1000),
            isActive: true,
          },
        });
        newInjuries++;
      }
    }

    // Young player attribute development (facility + professionalism + PA headroom)
    if (p.attributes && p.age <= 24 && p.currentAbility < p.potentialAbility) {
      const growChance = 0.14 + (club.trainingFacility / 20) * 0.12;
      if (rng.next() < growChance) {
        const attrKey =
          plan.focus === 'PHYSICAL' ? 'stamina' :
          plan.focus === 'TECHNICAL' ? 'passing' :
          plan.focus === 'SET_PIECES' ? 'freeKick' : 'decisions';
        const curVal = Number((p.attributes as Record<string, unknown>)[attrKey] ?? 10);
        if (curVal < 20) {
          await prisma.gamePlayerAttributes.update({
            where: { id: p.attributes.id },
            data: { [attrKey]: curVal + 1 },
          });
          await prisma.gamePlayer.update({
            where: { id: p.id },
            data: { currentAbility: Math.min(p.potentialAbility, p.currentAbility + 1) },
          });
        }
      }
    }
  }

  return { intensity: plan.intensity, focus: plan.focus, newInjuries };
}

/** Promote or demote a player between FIRST_TEAM / U21 / U18 */
export async function updatePlayerSquadUnit(
  prisma: PrismaClient,
  saveId: string,
  gamePlayerId: string,
  squadUnit: 'FIRST_TEAM' | 'U21' | 'U18'
) {
  return prisma.gamePlayer.updateMany({
    where: { id: gamePlayerId, saveId },
    data: { squadUnit },
  });
}
