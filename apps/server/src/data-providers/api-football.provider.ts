import type { PositionCode } from '@pitch-command/shared';
import type {
  DataProviderAdapter,
  ProviderClubDTO,
  ProviderCompetitionSnapshot,
  ProviderFixtureDTO,
  ProviderPlayerDTO,
} from './types.js';

function mapApiFootballPosition(pos: string | undefined): PositionCode {
  switch ((pos ?? '').toLowerCase()) {
    case 'goalkeeper':
      return 'GK';
    case 'defender':
      return 'CB';
    case 'midfielder':
      return 'CM';
    case 'attacker':
      return 'ST';
    default:
      return 'CM';
  }
}

/**
 * Real API-Football (v3.football.api-sports.io) adapter.
 * Requires API_FOOTBALL_KEY in .env. Never fabricates live responses if unconfigured.
 */
export class ApiFootballProvider implements DataProviderAdapter {
  readonly code = 'api-football';
  readonly name = 'API-Football (API-Sports v3)';
  readonly isLive = true;
  readonly baseUrl: string;
  readonly dailyQuota: number;
  readonly licenseNote = '受 API-Sports 服务条款约束；免费档 100 次/天、10 次/分钟，商业使用需升级对应授权套餐。';
  private readonly apiKey: string;

  constructor(
    apiKey = process.env.API_FOOTBALL_KEY ?? '',
    baseUrl = process.env.API_FOOTBALL_BASE_URL ?? 'https://v3.football.api-sports.io',
    dailyQuota = Number(process.env.API_FOOTBALL_DAILY_QUOTA ?? 100)
  ) {
    this.apiKey = apiKey.trim();
    this.baseUrl = baseUrl;
    this.dailyQuota = dailyQuota;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  private async request<T>(path: string): Promise<T> {
    if (!this.isConfigured()) {
      throw new Error(
        'API-Football 未配置：请在 .env 中设置 API_FOOTBALL_KEY（可在 https://dashboard.api-football.com/ 免费获取）。'
      );
    }
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        'x-apisports-key': this.apiKey,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`API-Football 请求失败 (${res.status}): ${await res.text()}`);
    }
    const json = (await res.json()) as { errors?: Record<string, string>; response: T };
    if (json.errors && Object.keys(json.errors).length > 0) {
      throw new Error(`API-Football 返回错误: ${JSON.stringify(json.errors)}`);
    }
    return json.response;
  }

  async fetchPremierLeagueSnapshot(seasonYear = 2025): Promise<ProviderCompetitionSnapshot> {
    let apiCalls = 0;
    // Premier League id = 39 in API-Football
    const teamsRaw = await this.request<
      Array<{
        team: { id: number; name: string; code: string | null; country: string; founded: number | null };
        venue: { name: string | null; city: string | null; capacity: number | null };
      }>
    >(`/teams?league=39&season=${seasonYear}`);
    apiCalls++;

    const clubs: ProviderClubDTO[] = teamsRaw.map((item) => ({
      externalId: String(item.team.id),
      name: item.team.name,
      nameZh: item.team.name,
      shortName: item.team.name.slice(0, 14),
      tla: item.team.code ?? item.team.name.slice(0, 3).toUpperCase(),
      country: item.team.country || 'England',
      city: item.venue.city ?? undefined,
      stadiumName: item.venue.name ?? `${item.team.name} Stadium`,
      stadiumCapacity: item.venue.capacity ?? 40000,
      foundedYear: item.team.founded ?? undefined,
      primaryColor: '#1d4ed8',
      secondaryColor: '#ffffff',
      reputation: 75,
      budgetTier: 'mid-table',
    }));

    const players: ProviderPlayerDTO[] = [];
    for (const club of clubs) {
      const squadRes = await this.request<
        Array<{
          players: Array<{
            id: number;
            name: string;
            age: number | null;
            number: number | null;
            position: string;
          }>;
        }>
      >(`/players/squads?team=${club.externalId}`);
      apiCalls++;

      const squadList = squadRes[0]?.players ?? [];
      for (const p of squadList) {
        const approxBirthYear = new Date().getFullYear() - (p.age ?? 24);
        players.push({
          externalId: String(p.id),
          clubExternalId: club.externalId,
          name: p.name,
          dateOfBirth: `${approxBirthYear}-06-15`,
          nationality: 'ENG',
          primaryPos: mapApiFootballPosition(p.position),
          secondaryPos: [],
          preferredFoot: 'right',
          shirtNumber: p.number ?? 99,
          squadUnit: 'FIRST_TEAM',
          marketValueEur: 15_000_000,
          estimatedWageEur: 65_000,
          baseCa: 132,
          basePa: 145,
          contractEnd: `${seasonYear + 3}-06-30`,
        });
      }
    }

    const fixturesRaw = await this.request<
      Array<{
        fixture: { id: number; date: string; status: { short: string } };
        league: { round: string };
        teams: { home: { id: number }; away: { id: number } };
      }>
    >(`/fixtures?league=39&season=${seasonYear}`);
    apiCalls++;

    const fixtures: ProviderFixtureDTO[] = fixturesRaw.map((f, idx) => {
      const roundMatch = f.league.round.match(/(\d+)/);
      return {
        externalId: String(f.fixture.id),
        matchday: roundMatch ? Number(roundMatch[1]) : Math.floor(idx / 10) + 1,
        kickoffAt: f.fixture.date,
        homeClubExternalId: String(f.teams.home.id),
        awayClubExternalId: String(f.teams.away.id),
        status: f.fixture.status.short === 'FT' ? 'FINISHED' : 'SCHEDULED',
      };
    });

    return {
      competitionExternalId: '39',
      competitionCode: 'PL',
      competitionName: 'Premier League',
      competitionNameZh: '英格兰足球超级联赛',
      country: 'England',
      seasonYear,
      seasonLabel: `${seasonYear}/${String((seasonYear + 1) % 100).padStart(2, '0')}`,
      seasonStart: `${seasonYear}-08-15`,
      seasonEnd: `${seasonYear + 1}-05-25`,
      dataVersion: `api-football-${new Date().toISOString().slice(0, 10)}`,
      apiCallsUsed: apiCalls,
      clubs,
      players,
      fixtures,
    };
  }
}
