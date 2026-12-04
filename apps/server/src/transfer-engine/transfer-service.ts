import type { PrismaClient } from '@prisma/client';
import { SeededRNG } from '@pitch-command/shared';

export interface TransferOfferInput {
  saveId: string;
  buyerClubId: string;
  gamePlayerId: string;
  feeEur: number;
  installmentsEur?: number;
  offeredWageWeeklyEur: number;
  contractYears?: number;
  offerType?: 'PERMANENT' | 'LOAN';
}

export interface TransferOfferResult {
  status: 'ACCEPTED' | 'REJECTED';
  reason: string;
  askingPriceEur: number;
  offerId: string;
}

/**
 * Evaluates and executes a transfer offer respecting buyer budget, seller willingness,
 * player willingness, and wage structure. Atomically moves player & versions contracts.
 */
export async function submitTransferOffer(
  prisma: PrismaClient,
  input: TransferOfferInput
): Promise<TransferOfferResult> {
  const [save, buyer, player] = await Promise.all([
    prisma.saveGame.findUniqueOrThrow({ where: { id: input.saveId } }),
    prisma.gameClub.findUniqueOrThrow({
      where: { id: input.buyerClubId },
      include: { finances: true },
    }),
    prisma.gamePlayer.findUniqueOrThrow({
      where: { id: input.gamePlayerId },
      include: {
        gameClub: { include: { finances: true } },
        contracts: { where: { isActive: true }, take: 1 },
      },
    }),
  ]);

  if (player.gameClubId === buyer.id) {
    throw new Error('该球员已在你的俱乐部阵中。');
  }
  const seller = player.gameClub;
  if (!buyer.finances) {
    throw new Error('买方财务数据缺失。');
  }

  const totalFee = input.feeEur + (input.installmentsEur ?? 0);
  if (input.feeEur > buyer.finances.transferBudgetEur) {
    throw new Error(
      `首付转会费 (€${(input.feeEur / 1e6).toFixed(1)}M) 超出当前转会预算 (€${(buyer.finances.transferBudgetEur / 1e6).toFixed(1)}M)。`
    );
  }

  const remainingWageRoom = buyer.finances.wageBudgetWeeklyEur - buyer.finances.currentWageWeeklyEur;
  if (input.offeredWageWeeklyEur > remainingWageRoom + 150_000) {
    throw new Error('报价周薪超出俱乐部工资预算上限，请先调整阵容或释放薪资空间。');
  }

  // Compute realistic asking price based on market value, seller reputation & contract length
  const currentContract = player.contracts[0];
  const yearsLeft = currentContract
    ? Math.max(0.5, (currentContract.expiresAt.getTime() - save.currentDate.getTime()) / (365 * 24 * 3600 * 1000))
    : 1;
  const contractFactor = yearsLeft >= 3 ? 1.22 : yearsLeft >= 2 ? 1.08 : 0.85;
  const askingPriceEur = seller
    ? Math.round((player.marketValueEur * contractFactor * (seller.reputation >= 88 ? 1.15 : 1.0)) / 100_000) * 100_000
    : 0;

  // Player willingness: reputation gap + wage improvement
  const currentWage = currentContract?.wageWeeklyEur ?? 30_000;
  const desiredWage = Math.round(currentWage * (buyer.reputation >= (seller?.reputation ?? 70) ? 1.08 : 1.25));
  const sellerAccepts = !seller || totalFee >= askingPriceEur * 0.92;
  const playerAccepts =
    input.offeredWageWeeklyEur >= desiredWage * 0.92 &&
    buyer.reputation >= (seller?.reputation ?? 60) - 12;

  const accepted = sellerAccepts && playerAccepts;
  const reason = accepted
    ? `转会达成！${seller?.nameZh ?? '自由市场'} 接受报价，${player.nameZh || player.name} 正式加盟 ${buyer.nameZh}！`
    : !sellerAccepts
    ? `${seller?.nameZh} 拒绝了报价：对方心理价位约 €${(askingPriceEur / 1e6).toFixed(1)}M。`
    : `${player.nameZh || player.name} 经纪人拒绝了个人条款：期望周薪至少 €${Math.round(desiredWage / 1000)}k 且看重俱乐部竞技地位。`;

  const offer = await prisma.gameTransferOffer.create({
    data: {
      saveId: input.saveId,
      gamePlayerId: player.id,
      fromClubId: seller?.id ?? 'FREE_AGENT',
      toClubId: buyer.id,
      feeEur: input.feeEur,
      installmentsEur: input.installmentsEur ?? 0,
      offerType: input.offerType ?? 'PERMANENT',
      status: accepted ? 'ACCEPTED' : 'REJECTED',
    },
  });

  if (accepted) {
    await prisma.$transaction(async (tx) => {
      // Deactivate old contracts
      await tx.gameContract.updateMany({
        where: { gamePlayerId: player.id, isActive: true },
        data: { isActive: false },
      });

      const maxVer = await tx.gameContract.aggregate({
        where: { gamePlayerId: player.id },
        _max: { version: true },
      });

      const years = input.contractYears ?? 4;
      await tx.gameContract.create({
        data: {
          gamePlayerId: player.id,
          version: (maxVer._max.version ?? 0) + 1,
          wageWeeklyEur: input.offeredWageWeeklyEur,
          appearanceBonus: Math.round(input.offeredWageWeeklyEur * 0.08),
          squadRole: input.offeredWageWeeklyEur >= 150_000 ? 'STAR_PLAYER' : 'REGULAR_STARTER',
          startedAt: save.currentDate,
          expiresAt: new Date(save.currentDate.getTime() + years * 365 * 24 * 3600 * 1000),
          isActive: true,
        },
      });

      await tx.gamePlayer.update({
        where: { id: player.id },
        data: {
          gameClubId: buyer.id,
          squadUnit: 'FIRST_TEAM',
        },
      });

      // Buyer finances
      await tx.gameClubFinances.update({
        where: { gameClubId: buyer.id },
        data: {
          balanceEur: { decrement: input.feeEur },
          transferBudgetEur: { decrement: input.feeEur },
          currentWageWeeklyEur: { increment: input.offeredWageWeeklyEur },
        },
      });

      // Seller finances
      if (seller?.finances) {
        await tx.gameClubFinances.update({
          where: { gameClubId: seller.id },
          data: {
            balanceEur: { increment: input.feeEur },
            transferBudgetEur: { increment: Math.round(input.feeEur * 0.7) },
            currentWageWeeklyEur: { decrement: Math.min(seller.finances.currentWageWeeklyEur, currentWage) },
          },
        });
      }

      await tx.gameNews.create({
        data: {
          saveId: input.saveId,
          gameDate: save.currentDate,
          category: 'TRANSFER',
          title: `官宣转会：${player.nameZh || player.name} 加盟 ${buyer.nameZh}`,
          body: `${buyer.nameZh} 以 €${(totalFee / 1e6).toFixed(1)}M 转会费从 ${seller?.nameZh ?? '自由身'} 签下 ${player.nameZh || player.name}，签约 ${years} 年，周薪 €${Math.round(input.offeredWageWeeklyEur / 1000)}k。`,
        },
      });

      await tx.saveEvent.create({
        data: {
          saveId: input.saveId,
          gameDate: save.currentDate,
          type: 'TRANSFER_COMPLETED',
          payload: {
            playerId: player.id,
            playerName: player.nameZh || player.name,
            fromClub: seller?.nameZh ?? 'FREE',
            toClub: buyer.nameZh,
            totalFee,
          },
        },
      });
    });
  }

  return {
    status: accepted ? 'ACCEPTED' : 'REJECTED',
    reason,
    askingPriceEur,
    offerId: offer.id,
  };
}

/**
 * Contract renewal with versioned history (never overwrites prior contracts).
 */
export async function renewPlayerContract(
  prisma: PrismaClient,
  saveId: string,
  gamePlayerId: string,
  newWageWeeklyEur: number,
  years: number,
  squadRole: string
) {
  const [save, player] = await Promise.all([
    prisma.saveGame.findUniqueOrThrow({ where: { id: saveId } }),
    prisma.gamePlayer.findUniqueOrThrow({
      where: { id: gamePlayerId },
      include: { contracts: { where: { isActive: true }, take: 1 } },
    }),
  ]);

  const oldWage = player.contracts[0]?.wageWeeklyEur ?? 0;
  const maxVer = await prisma.gameContract.aggregate({
    where: { gamePlayerId },
    _max: { version: true },
  });

  await prisma.$transaction(async (tx) => {
    await tx.gameContract.updateMany({
      where: { gamePlayerId, isActive: true },
      data: { isActive: false },
    });

    await tx.gameContract.create({
      data: {
        gamePlayerId,
        version: (maxVer._max.version ?? 0) + 1,
        wageWeeklyEur: newWageWeeklyEur,
        squadRole,
        startedAt: save.currentDate,
        expiresAt: new Date(save.currentDate.getTime() + years * 365 * 24 * 3600 * 1000),
        isActive: true,
      },
    });

    if (player.gameClubId) {
      await tx.gameClubFinances.updateMany({
        where: { gameClubId: player.gameClubId },
        data: { currentWageWeeklyEur: { increment: newWageWeeklyEur - oldWage } },
      });
    }
  });

  return { ok: true, newVersion: (maxVer._max.version ?? 0) + 1 };
}

/**
 * Scout report generator: accuracy depends on club scout's judgingCa/judgingPa,
 * intentionally hiding exact hidden PA behind a realistic scout range.
 */
export async function generateScoutReport(
  prisma: PrismaClient,
  saveId: string,
  userClubId: string,
  gamePlayerId: string
) {
  const [staff, player] = await Promise.all([
    prisma.gameStaff.findFirst({
      where: { saveId, gameClubId: userClubId },
      include: { attributes: true },
    }),
    prisma.gamePlayer.findUniqueOrThrow({
      where: { id: gamePlayerId },
      include: { gameClub: true, attributes: true, contracts: { where: { isActive: true }, take: 1 } },
    }),
  ]);

  const judgingPa = staff?.attributes?.judgingPa ?? 12;
  const uncertainty = Math.max(4, Math.round((20 - judgingPa) * 1.6));
  const rng = new SeededRNG(SeededRNG.hashString(`${saveId}:${gamePlayerId}:${judgingPa}`));
  const paOffset = rng.int(-Math.floor(uncertainty / 2), Math.floor(uncertainty / 2));

  const estPaLow = Math.max(80, player.potentialAbility + paOffset - uncertainty);
  const estPaHigh = Math.min(200, player.potentialAbility + paOffset + uncertainty);

  const grade =
    player.currentAbility >= 165 ? 'A+ 顶级核心' :
    player.currentAbility >= 152 ? 'A 英超主力' :
    player.potentialAbility >= 165 && player.age <= 22 ? 'A- 高潜新星' :
    player.currentAbility >= 140 ? 'B+ 合格轮换' : 'B 考察备用';

  const askingPriceEur = Math.round((player.marketValueEur * 1.12) / 100_000) * 100_000;

  return {
    playerId: player.id,
    playerName: player.nameZh || player.name,
    clubName: player.gameClub?.nameZh ?? '自由球员',
    scoutName: staff?.name ?? '首席球探',
    scoutJudgingPa: judgingPa,
    grade,
    estimatedCa: player.currentAbility + rng.int(-3, 3),
    estimatedPaRange: [estPaLow, estPaHigh] as [number, number],
    estimatedAskingPriceEur: askingPriceEur,
    summary: `球探评估（准确度 ${Math.round((judgingPa / 20) * 100)}%）：${player.nameZh || player.name} 当前处于${grade}水准，潜力区间约 ${estPaLow}–${estPaHigh}。预计转会谈判底价约 €${(askingPriceEur / 1e6).toFixed(1)}M。`,
  };
}
