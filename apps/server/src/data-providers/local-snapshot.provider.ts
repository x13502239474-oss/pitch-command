import {
  buildEplDoubleRoundRobinFixtures,
  buildEplSnapshotPlayers,
  EPL_20_CLUBS,
} from './epl-snapshot-data.js';
import type { DataProviderAdapter, ProviderCompetitionSnapshot } from './types.js';

/**
 * Explicit local Premier League 20-club development snapshot provider.
 * Marked isLive=false so the system NEVER pretends unconfigured local data is a live API feed.
 */
export class LocalEplSnapshotProvider implements DataProviderAdapter {
  readonly code = 'local-snapshot';
  readonly name = '英超 20 队开发快照 (非 Live，配置 Key 后可切换 API-Football / football-data)';
  readonly isLive = false;
  readonly baseUrl = null;
  readonly dailyQuota = 999999;
  readonly licenseNote = '开发验证用英超 20 队公开结构快照；生产环境请配置 API_FOOTBALL_KEY 或 FOOTBALL_DATA_ORG_KEY。';

  isConfigured(): boolean {
    return true;
  }

  async fetchPremierLeagueSnapshot(seasonYear = 2025): Promise<ProviderCompetitionSnapshot> {
    const clubs = EPL_20_CLUBS;
    const players = buildEplSnapshotPlayers();
    const fixtures = buildEplDoubleRoundRobinFixtures(
      clubs.map((c) => c.externalId),
      seasonYear
    );

    return {
      competitionExternalId: 'epl-pl',
      competitionCode: 'PL',
      competitionName: 'Premier League',
      competitionNameZh: '英格兰足球超级联赛',
      country: 'England',
      seasonYear,
      seasonLabel: `${seasonYear}/${String((seasonYear + 1) % 100).padStart(2, '0')}`,
      seasonStart: `${seasonYear}-08-15`,
      seasonEnd: `${seasonYear + 1}-05-25`,
      dataVersion: 'epl-snapshot-2025.1',
      apiCallsUsed: 0,
      clubs,
      players,
      fixtures,
    };
  }
}
