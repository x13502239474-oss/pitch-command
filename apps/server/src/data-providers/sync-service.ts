import type { PrismaClient } from '@prisma/client';
import { ApiFootballProvider } from './api-football.provider.js';
import { FootballDataProvider } from './football-data.provider.js';
import { LocalEplSnapshotProvider } from './local-snapshot.provider.js';
import type { DataProviderAdapter } from './types.js';

export function resolveDataProvider(code?: string): DataProviderAdapter {
  const chosen = (code ?? process.env.FOOTBALL_DATA_PROVIDER ?? 'local-snapshot').toLowerCase();
  switch (chosen) {
    case 'api-football':
      return new ApiFootballProvider();
    case 'football-data':
      return new FootballDataProvider();
    case 'local-snapshot':
    default:
      return new LocalEplSnapshotProvider();
  }
}

export function listAvailableProviders() {
  const providers: DataProviderAdapter[] = [
    new ApiFootballProvider(),
    new FootballDataProvider(),
    new LocalEplSnapshotProvider(),
  ];
  return providers.map((p) => ({
    code: p.code,
    name: p.name,
    isLive: p.isLive,
    configured: p.isConfigured(),
    dailyQuota: p.dailyQuota,
    licenseNote: p.licenseNote,
  }));
}

export interface SyncReport {
  syncLogId: string;
  providerCode: string;
  isLive: boolean;
  dataVersion: string;
  clubsUpserted: number;
  playersUpserted: number;
  fixturesUpserted: number;
  apiCallsUsed: number;
}

/**
 * Idempotent synchronization from any DataProviderAdapter into the Real Data Layer.
 * Guarantees deduplication via (providerId, externalId), provenance logging, and zero mutation
 * of existing SaveGame / GamePlayer records.
 */
export async function syncPremierLeagueRealData(
  prisma: PrismaClient,
  providerCode?: string,
  seasonYear = 2025
): Promise<SyncReport> {
  const adapter = resolveDataProvider(providerCode);
  if (!adapter.isConfigured()) {
    throw new Error(`数据源 ${adapter.code} 尚未配置 API Key，请检查 .env 配置。`);
  }

  const provider = await prisma.dataProvider.upsert({
    where: { code: adapter.code },
    update: {
      name: adapter.name,
      baseUrl: adapter.baseUrl,
      isLive: adapter.isLive,
      dailyQuota: adapter.dailyQuota,
      licenseNote: adapter.licenseNote,
    },
    create: {
      code: adapter.code,
      name: adapter.name,
      baseUrl: adapter.baseUrl,
      isLive: adapter.isLive,
      dailyQuota: adapter.dailyQuota,
      licenseNote: adapter.licenseNote,
    },
  });

  const syncLog = await prisma.dataSyncLog.create({
    data: {
      providerId: provider.id,
      scope: 'epl-full',
      status: 'running',
      dataVersion: 'pending',
    },
  });

  try {
    const snapshot = await adapter.fetchPremierLeagueSnapshot(seasonYear);

    const competition = await prisma.realCompetition.upsert({
      where: {
        providerId_externalId: {
          providerId: provider.id,
          externalId: snapshot.competitionExternalId,
        },
      },
      update: {
        code: snapshot.competitionCode,
        name: snapshot.competitionName,
        nameZh: snapshot.competitionNameZh,
        country: snapshot.country,
        isPlayable: true,
        dataVersion: snapshot.dataVersion,
      },
      create: {
        providerId: provider.id,
        externalId: snapshot.competitionExternalId,
        code: snapshot.competitionCode,
        name: snapshot.competitionName,
        nameZh: snapshot.competitionNameZh,
        country: snapshot.country,
        isPlayable: true,
        dataVersion: snapshot.dataVersion,
      },
    });

    const season = await prisma.realSeason.upsert({
      where: {
        competitionId_year: {
          competitionId: competition.id,
          year: snapshot.seasonYear,
        },
      },
      update: {
        label: snapshot.seasonLabel,
        startDate: new Date(snapshot.seasonStart),
        endDate: new Date(snapshot.seasonEnd),
        isCurrent: true,
      },
      create: {
        competitionId: competition.id,
        year: snapshot.seasonYear,
        label: snapshot.seasonLabel,
        startDate: new Date(snapshot.seasonStart),
        endDate: new Date(snapshot.seasonEnd),
        isCurrent: true,
      },
    });

    // 1. Upsert clubs
    const clubIdByExternal = new Map<string, string>();
    for (const c of snapshot.clubs) {
      const club = await prisma.realClub.upsert({
        where: {
          providerId_externalId: {
            providerId: provider.id,
            externalId: c.externalId,
          },
        },
        update: {
          competitionId: competition.id,
          name: c.name,
          nameZh: c.nameZh,
          shortName: c.shortName,
          tla: c.tla,
          country: c.country,
          city: c.city,
          stadiumName: c.stadiumName,
          stadiumCapacity: c.stadiumCapacity,
          foundedYear: c.foundedYear,
          primaryColor: c.primaryColor,
          secondaryColor: c.secondaryColor,
          reputation: c.reputation,
          budgetTier: c.budgetTier,
          dataVersion: snapshot.dataVersion,
        },
        create: {
          providerId: provider.id,
          externalId: c.externalId,
          competitionId: competition.id,
          name: c.name,
          nameZh: c.nameZh,
          shortName: c.shortName,
          tla: c.tla,
          country: c.country,
          city: c.city,
          stadiumName: c.stadiumName,
          stadiumCapacity: c.stadiumCapacity,
          foundedYear: c.foundedYear,
          primaryColor: c.primaryColor,
          secondaryColor: c.secondaryColor,
          reputation: c.reputation,
          budgetTier: c.budgetTier,
          dataVersion: snapshot.dataVersion,
        },
      });
      clubIdByExternal.set(c.externalId, club.id);
    }

    // 2. Upsert players + memberships
    let playersUpserted = 0;
    for (const p of snapshot.players) {
      const realClubId = clubIdByExternal.get(p.clubExternalId);
      if (!realClubId) continue;

      const player = await prisma.realPlayer.upsert({
        where: {
          providerId_externalId: {
            providerId: provider.id,
            externalId: p.externalId,
          },
        },
        update: {
          name: p.name,
          nameZh: p.nameZh,
          dateOfBirth: new Date(p.dateOfBirth),
          nationality: p.nationality,
          primaryPos: p.primaryPos,
          secondaryPos: p.secondaryPos,
          preferredFoot: p.preferredFoot,
          heightCm: p.heightCm,
          weightKg: p.weightKg,
          marketValueEur: p.marketValueEur,
          estimatedWageEur: p.estimatedWageEur,
          baseCa: p.baseCa,
          basePa: p.basePa,
          dataVersion: snapshot.dataVersion,
        },
        create: {
          providerId: provider.id,
          externalId: p.externalId,
          name: p.name,
          nameZh: p.nameZh,
          dateOfBirth: new Date(p.dateOfBirth),
          nationality: p.nationality,
          primaryPos: p.primaryPos,
          secondaryPos: p.secondaryPos,
          preferredFoot: p.preferredFoot,
          heightCm: p.heightCm,
          weightKg: p.weightKg,
          marketValueEur: p.marketValueEur,
          estimatedWageEur: p.estimatedWageEur,
          baseCa: p.baseCa,
          basePa: p.basePa,
          dataVersion: snapshot.dataVersion,
        },
      });

      await prisma.realSquadMembership.upsert({
        where: {
          realClubId_realPlayerId: {
            realClubId,
            realPlayerId: player.id,
          },
        },
        update: {
          squadUnit: p.squadUnit,
          shirtNumber: p.shirtNumber,
          contractEnd: new Date(p.contractEnd),
          isActive: true,
        },
        create: {
          realClubId,
          realPlayerId: player.id,
          squadUnit: p.squadUnit,
          shirtNumber: p.shirtNumber,
          contractEnd: new Date(p.contractEnd),
          isActive: true,
        },
      });
      playersUpserted++;
    }

    // 3. Upsert fixtures
    let fixturesUpserted = 0;
    for (const f of snapshot.fixtures) {
      const homeClubId = clubIdByExternal.get(f.homeClubExternalId);
      const awayClubId = clubIdByExternal.get(f.awayClubExternalId);
      if (!homeClubId || !awayClubId) continue;

      await prisma.realFixture.upsert({
        where: {
          providerId_externalId: {
            providerId: provider.id,
            externalId: f.externalId,
          },
        },
        update: {
          seasonId: season.id,
          matchday: f.matchday,
          kickoffAt: new Date(f.kickoffAt),
          homeClubId,
          awayClubId,
          status: f.status,
        },
        create: {
          providerId: provider.id,
          externalId: f.externalId,
          seasonId: season.id,
          matchday: f.matchday,
          kickoffAt: new Date(f.kickoffAt),
          homeClubId,
          awayClubId,
          status: f.status,
        },
      });
      fixturesUpserted++;
    }

    const totalUpserted = snapshot.clubs.length + playersUpserted + fixturesUpserted;
    await prisma.dataSyncLog.update({
      where: { id: syncLog.id },
      data: {
        status: 'success',
        dataVersion: snapshot.dataVersion,
        recordsFetched: snapshot.clubs.length + snapshot.players.length + snapshot.fixtures.length,
        recordsUpserted: totalUpserted,
        apiCallsUsed: snapshot.apiCallsUsed,
        finishedAt: new Date(),
      },
    });

    await prisma.dataProvider.update({
      where: { id: provider.id },
      data: {
        usedQuotaToday: { increment: snapshot.apiCallsUsed },
      },
    });

    return {
      syncLogId: syncLog.id,
      providerCode: adapter.code,
      isLive: adapter.isLive,
      dataVersion: snapshot.dataVersion,
      clubsUpserted: snapshot.clubs.length,
      playersUpserted,
      fixturesUpserted,
      apiCallsUsed: snapshot.apiCallsUsed,
    };
  } catch (err) {
    await prisma.dataSyncLog.update({
      where: { id: syncLog.id },
      data: {
        status: 'failed',
        errorMessage: err instanceof Error ? err.message : String(err),
        finishedAt: new Date(),
      },
    });
    throw err;
  }
}
