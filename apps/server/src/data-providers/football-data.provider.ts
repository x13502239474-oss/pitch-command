import type { PositionCode } from '@pitch-command/shared';
import { EPL_20_CLUBS } from './epl-snapshot-data.js';
import type {
  DataProviderAdapter,
  ProviderClubDTO,
  ProviderCompetitionSnapshot,
  ProviderFixtureDTO,
  ProviderPlayerDTO,
} from './types.js';

const EPL_CLUB_META_BY_TLA = new Map(EPL_20_CLUBS.map((c) => [c.tla.toUpperCase(), c]));

function mapFootballDataPosition(pos: string | null | undefined): PositionCode {
  const v = (pos ?? '').toLowerCase();
  if (v.includes('goalkeeper')) return 'GK';
  if (v.includes('left-back')) return 'LB';
  if (v.includes('right-back')) return 'RB';
  if (v.includes('centre-back') || v.includes('defence') || v.includes('defender')) return 'CB';
  if (v.includes('defensive midfield')) return 'DM';
  if (v.includes('attacking midfield')) return 'AM';
  if (v.includes('midfield')) return 'CM';
  if (v.includes('left winger')) return 'LW';
  if (v.includes('right winger')) return 'RW';
  if (v.includes('forward') || v.includes('offence') || v.includes('striker')) return 'ST';
  return 'CM';
}

/**
 * Real football-data.org (v4) adapter.
 * Free tier includes Premier League teams, squads, and fixtures (10 req/min).
 */
export class FootballDataProvider implements DataProviderAdapter {
  readonly code = 'football-data';
  readonly name = 'football-data.org (v4)';
  readonly isLive = true;
  readonly baseUrl: string;
  readonly dailyQuota = 14400; // 10 req/min
  readonly licenseNote = '受 football-data.org 授权条款约束；免费档包含英超 20 队、名单与赛程（10 次/分钟）。';
  private readonly apiKey: string;

  constructor(
    apiKey = process.env.FOOTBALL_DATA_ORG_KEY ?? '',
    baseUrl = process.env.FOOTBALL_DATA_ORG_BASE_URL ?? 'https://api.football-data.org/v4'
  ) {
    this.apiKey = apiKey.trim();
    this.baseUrl = baseUrl;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  private async request<T>(path: string): Promise<T> {
    if (!this.isConfigured()) {
      throw new Error(
        'football-data.org 未配置：请在 .env 中设置 FOOTBALL_DATA_ORG_KEY（可在 https://www.football-data.org/client/register 免费注册）。'
      );
    }
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        'X-Auth-Token': this.apiKey,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`football-data.org 请求失败 (${res.status}): ${await res.text()}`);
    }
    return (await res.json()) as T;
  }

  async fetchPremierLeagueSnapshot(seasonYear = 2025): Promise<ProviderCompetitionSnapshot> {
    const teamsRes = await this.request<{
      teams: Array<{
        id: number;
        name: string;
        shortName: string;
        tla: string;
        venue: string | null;
        founded: number | null;
        squad: Array<{
          id: number;
          name: string;
          position: string | null;
          dateOfBirth: string | null;
          nationality: string | null;
        }>;
      }>;
    }>(`/competitions/PL/teams?season=${seasonYear}`);

    const matchesRes = await this.request<{
      matches: Array<{
        id: number;
        matchday: number;
        utcDate: string;
        status: string;
        homeTeam: { id: number };
        awayTeam: { id: number };
      }>;
    }>(`/competitions/PL/matches?season=${seasonYear}`);

    const clubs: ProviderClubDTO[] = [];
    const players: ProviderPlayerDTO[] = [];

    for (const t of teamsRes.teams) {
      const tla = (t.tla || t.name.slice(0, 3)).toUpperCase();
      const meta = EPL_CLUB_META_BY_TLA.get(tla);
      clubs.push({
        externalId: String(t.id),
        name: t.name,
        nameZh: meta?.nameZh ?? t.shortName ?? t.name,
        shortName: t.shortName || t.name,
        tla,
        country: 'England',
        stadiumName: t.venue ?? meta?.stadiumName ?? `${t.shortName} Stadium`,
        stadiumCapacity: meta?.stadiumCapacity ?? 42000,
        foundedYear: t.founded ?? meta?.foundedYear,
        primaryColor: meta?.primaryColor ?? '#1d4ed8',
        secondaryColor: meta?.secondaryColor ?? '#ffffff',
        reputation: meta?.reputation ?? 75,
        budgetTier: meta?.budgetTier ?? 'mid-table',
      });

      t.squad.forEach((p, idx) => {
        players.push({
          externalId: String(p.id),
          clubExternalId: String(t.id),
          name: p.name,
          dateOfBirth: p.dateOfBirth ?? '2000-01-01',
          nationality: (p.nationality ?? 'ENG').slice(0, 3).toUpperCase(),
          primaryPos: mapFootballDataPosition(p.position),
          secondaryPos: [],
          preferredFoot: 'right',
          shirtNumber: idx + 1,
          squadUnit: 'FIRST_TEAM',
          marketValueEur: 15_000_000,
          estimatedWageEur: 65_000,
          baseCa: 132,
          basePa: 145,
          contractEnd: `${seasonYear + 3}-06-30`,
        });
      });
    }

    const fixtures: ProviderFixtureDTO[] = matchesRes.matches.map((m) => ({
      externalId: String(m.id),
      matchday: m.matchday,
      kickoffAt: m.utcDate,
      homeClubExternalId: String(m.homeTeam.id),
      awayClubExternalId: String(m.awayTeam.id),
      status: m.status === 'FINISHED' ? 'FINISHED' : 'SCHEDULED',
    }));

    return {
      competitionExternalId: 'PL',
      competitionCode: 'PL',
      competitionName: 'Premier League',
      competitionNameZh: '英格兰足球超级联赛',
      country: 'England',
      seasonYear,
      seasonLabel: `${seasonYear}/${String((seasonYear + 1) % 100).padStart(2, '0')}`,
      seasonStart: `${seasonYear}-08-15`,
      seasonEnd: `${seasonYear + 1}-05-25`,
      dataVersion: `football-data-${new Date().toISOString().slice(0, 10)}`,
      apiCallsUsed: 2,
      clubs,
      players,
      fixtures,
    };
  }
}
