import type { PositionCode, PreferredFoot } from '@pitch-command/shared';

export interface ProviderClubDTO {
  externalId: string;
  name: string;
  nameZh: string;
  shortName: string;
  tla: string;
  country: string;
  city?: string;
  stadiumName: string;
  stadiumCapacity: number;
  foundedYear?: number;
  primaryColor: string;
  secondaryColor: string;
  reputation: number; // 1..100
  budgetTier: 'giant' | 'europe' | 'mid-table' | 'relegation';
}

export interface ProviderPlayerDTO {
  externalId: string;
  clubExternalId: string;
  name: string;
  nameZh?: string;
  dateOfBirth: string; // ISO YYYY-MM-DD
  nationality: string;
  primaryPos: PositionCode;
  secondaryPos: PositionCode[];
  preferredFoot: PreferredFoot;
  heightCm?: number;
  weightKg?: number;
  shirtNumber: number;
  squadUnit: 'FIRST_TEAM' | 'U21' | 'U18';
  marketValueEur: number;
  estimatedWageEur: number;
  baseCa: number;
  basePa: number;
  contractEnd: string; // ISO YYYY-MM-DD
}

export interface ProviderFixtureDTO {
  externalId: string;
  matchday: number;
  kickoffAt: string; // ISO datetime
  homeClubExternalId: string;
  awayClubExternalId: string;
  status: string;
}

export interface ProviderCompetitionSnapshot {
  competitionExternalId: string;
  competitionCode: string;
  competitionName: string;
  competitionNameZh: string;
  country: string;
  seasonYear: number;
  seasonLabel: string;
  seasonStart: string;
  seasonEnd: string;
  dataVersion: string;
  apiCallsUsed: number;
  clubs: ProviderClubDTO[];
  players: ProviderPlayerDTO[];
  fixtures: ProviderFixtureDTO[];
}

export interface DataProviderAdapter {
  readonly code: string;
  readonly name: string;
  readonly isLive: boolean;
  readonly baseUrl: string | null;
  readonly dailyQuota: number;
  readonly licenseNote: string;
  isConfigured(): boolean;
  fetchPremierLeagueSnapshot(seasonYear?: number): Promise<ProviderCompetitionSnapshot>;
}
