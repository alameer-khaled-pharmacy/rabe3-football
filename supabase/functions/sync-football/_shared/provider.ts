// Provider adapter: football-data.org (free tier).
// The rest of the app only knows the MatchProvider shape, so swapping the
// provider later is a change in this file plus the sync function wiring.
export interface ProviderTeam {
  id: string;
  name: string;
  shortName?: string | null;
  tla?: string | null;
  crest?: string | null;
}

export interface ProviderMatch {
  id: string;
  competitionId: string;
  competitionName: string;
  seasonStart?: number | null;
  matchday?: number | null;
  stage?: string | null;
  group?: string | null;
  utcDate: string;
  status: string;
  home: ProviderTeam;
  away: ProviderTeam;
  homeScore?: number | null;
  awayScore?: number | null;
  winner?: string | null;
  lastUpdated?: string | null;
}

export interface ProviderStandingRow {
  position: number;
  team: ProviderTeam;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form?: string | null;
  group?: string | null;
  stage?: string | null;
}

export interface MatchProvider {
  name: string;
  listCompetitions(): Promise<{ id: string; name: string; code?: string; area?: string; emblem?: string }[]>;
  listMatches(from: string, to: string): Promise<ProviderMatch[]>;
  getStandings(competitionId: string): Promise<{ seasonStart: number | null; rows: ProviderStandingRow[] }>;
}

const BASE = 'https://api.football-data.org/v4';

export class FootballDataOrg implements MatchProvider {
  name = 'football-data';
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  private async get<T>(path: string): Promise<T> {
    const res = await fetch(`${BASE}${path}`, {
      headers: { 'X-Auth-Token': this.token, Accept: 'application/json' },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`football-data ${path} -> ${res.status} ${body.slice(0, 200)}`);
    }
    return (await res.json()) as T;
  }

  async listCompetitions() {
    const data = await this.get<{ competitions: any[] }>('/competitions');
    return (data.competitions ?? []).map((c) => ({
      id: String(c.id ?? c.code),
      name: String(c.name ?? ''),
      code: c.code ? String(c.code) : undefined,
      area: c.area?.name ? String(c.area.name) : undefined,
      emblem: c.emblem ?? undefined,
    }));
  }

  async listMatches(from: string, to: string): Promise<ProviderMatch[]> {
    // One call for every competition the token can see, inside the date window.
    const data = await this.get<{ matches: any[] }>(`/matches?dateFrom=${from}&dateTo=${to}`);
    return (data.matches ?? []).map(mapMatch);
  }

  async getCompetitionMatches(competitionId: string): Promise<ProviderMatch[]> {
    // Full current season for one competition (the date-window call only sees ~1 week).
    const data = await this.get<{ matches: any[] }>(`/competitions/${competitionId}/matches`);
    return (data.matches ?? []).map(mapMatch);
  }

  async getStandings(competitionId: string) {
    const data = await this.get<any>(`/competitions/${competitionId}/standings`);
    const rows: ProviderStandingRow[] = [];
    let seasonStart: number | null = null;
    const season = data.season;
    if (season?.startDate) seasonStart = Number(String(season.startDate).slice(0, 4));
    for (const standing of data.standings ?? []) {
      for (const row of standing.table ?? []) {
        rows.push({
          position: row.position,
          team: {
            id: String(row.team?.id),
            name: row.team?.name ?? '',
            shortName: row.team?.shortName ?? null,
            tla: row.team?.tla ?? null,
            crest: row.team?.crest ?? null,
          },
          played: row.playedGames ?? 0,
          won: row.won ?? 0,
          drawn: row.draw ?? 0,
          lost: row.lost ?? 0,
          goalsFor: row.goalsFor ?? 0,
          goalsAgainst: row.goalsAgainst ?? 0,
          goalDifference: row.goalDifference ?? 0,
          points: row.points ?? 0,
          form: row.form ?? null,
          group: standing.group ?? null,
          stage: standing.stage ?? null,
        });
      }
    }
    return { seasonStart, rows };
  }
}

function mapMatch(m: any): ProviderMatch {
  return {
    id: String(m.id),
    competitionId: String(m.competition?.code ?? m.competition?.id ?? ''),
    competitionName: m.competition?.name ?? '',
    seasonStart: m.season?.startDate ? Number(String(m.season.startDate).slice(0, 4)) : null,
    matchday: m.matchday ?? null,
    stage: m.stage ?? null,
    group: m.group ?? null,
    utcDate: m.utcDate,
    status: m.status ?? 'SCHEDULED',
    home: {
      id: String(m.homeTeam?.id ?? ''),
      name: m.homeTeam?.name ?? '',
      shortName: m.homeTeam?.shortName ?? null,
      tla: m.homeTeam?.tla ?? null,
      crest: m.homeTeam?.crest ?? null,
    },
    away: {
      id: String(m.awayTeam?.id ?? ''),
      name: m.awayTeam?.name ?? '',
      shortName: m.awayTeam?.shortName ?? null,
      tla: m.awayTeam?.tla ?? null,
      crest: m.awayTeam?.crest ?? null,
    },
    homeScore: m.score?.fullTime?.home ?? null,
    awayScore: m.score?.fullTime?.away ?? null,
    winner: m.score?.winner ?? null,
    lastUpdated: m.lastUpdated ?? null,
  };
}
