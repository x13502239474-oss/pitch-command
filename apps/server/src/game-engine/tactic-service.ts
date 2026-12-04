import type { PrismaClient } from '@prisma/client';
import {
  evaluateTacticalEffectiveness,
  type PlayerAttributes,
  type PositionCode,
  type TacticConfig,
} from '@pitch-command/shared';

export async function getClubTacticsWithEffectiveness(
  prisma: PrismaClient,
  saveId: string,
  gameClubId: string
) {
  const [tactics, players] = await Promise.all([
    prisma.saveTactic.findMany({
      where: { saveId, gameClubId },
      orderBy: { slotIndex: 'asc' },
    }),
    prisma.gamePlayer.findMany({
      where: { saveId, gameClubId },
      include: { attributes: true },
    }),
  ]);

  const playerInfos = players
    .filter((p) => p.attributes !== null)
    .map((p) => ({
      id: p.id,
      primaryPos: p.primaryPos as PositionCode,
      secondaryPos: p.secondaryPos as PositionCode[],
      attributes: p.attributes as unknown as PlayerAttributes,
    }));

  return tactics.map((t) => {
    const config = t.lineupJson as unknown as TacticConfig;
    const report = evaluateTacticalEffectiveness(config, playerInfos);
    return {
      ...t,
      config,
      effectiveness: report,
    };
  });
}

export async function saveClubTactic(
  prisma: PrismaClient,
  saveId: string,
  gameClubId: string,
  config: TacticConfig,
  activate = true
) {
  const players = await prisma.gamePlayer.findMany({
    where: { saveId, gameClubId },
    include: { attributes: true },
  });

  const playerInfos = players
    .filter((p) => p.attributes !== null)
    .map((p) => ({
      id: p.id,
      primaryPos: p.primaryPos as PositionCode,
      secondaryPos: p.secondaryPos as PositionCode[],
      attributes: p.attributes as unknown as PlayerAttributes,
    }));

  const report = evaluateTacticalEffectiveness(config, playerInfos);

  if (activate) {
    await prisma.saveTactic.updateMany({
      where: { saveId, gameClubId },
      data: { isActive: false },
    });
  }

  const saved = await prisma.saveTactic.upsert({
    where: {
      saveId_gameClubId_slotIndex: {
        saveId,
        gameClubId,
        slotIndex: config.slotIndex,
      },
    },
    update: {
      name: config.name,
      isActive: activate,
      formationKey: config.formationKey,
      inPossessionKey: config.inPossessionKey,
      outPossessionKey: config.outPossessionKey,
      mentality: config.mentality,
      width: config.width,
      passingDirectness: config.passingDirectness,
      tempo: config.tempo,
      pressingIntensity: config.pressingIntensity,
      defensiveLine: config.defensiveLine,
      pressingTrigger: config.pressingTrigger,
      transitionAttack: config.transitionAttack,
      transitionDefense: config.transitionDefense,
      wingStrategy: config.wingStrategy,
      setPieceFocus: config.setPieceFocus,
      familiarity: config.familiarity,
      complexityScore: report.complexityScore,
      lineupJson: config as unknown as object,
    },
    create: {
      saveId,
      gameClubId,
      slotIndex: config.slotIndex,
      name: config.name,
      isActive: activate,
      formationKey: config.formationKey,
      inPossessionKey: config.inPossessionKey,
      outPossessionKey: config.outPossessionKey,
      mentality: config.mentality,
      width: config.width,
      passingDirectness: config.passingDirectness,
      tempo: config.tempo,
      pressingIntensity: config.pressingIntensity,
      defensiveLine: config.defensiveLine,
      pressingTrigger: config.pressingTrigger,
      transitionAttack: config.transitionAttack,
      transitionDefense: config.transitionDefense,
      wingStrategy: config.wingStrategy,
      setPieceFocus: config.setPieceFocus,
      familiarity: config.familiarity,
      complexityScore: report.complexityScore,
      lineupJson: config as unknown as object,
    },
  });

  return { tactic: saved, effectiveness: report };
}
