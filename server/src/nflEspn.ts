/**
 * ESPN NFL scoreboard helpers shared by kickoff sync and GroupMe schedule command.
 * team1 = away, team2 = home (matches upsert_nfl_kickoff_times / matchups convention).
 */

// Keep in sync with src/utils/csvParser.ts / scripts/sync-nfl-kickoffs-espn.mjs
export const ESPN_ABBR_TO_DB_NAME: Record<string, string> = {
  CAR: 'Carolina',
  JAX: 'Jacksonville',
  CIN: 'Cincinnati',
  CLE: 'Cleveland',
  MIA: 'Miami',
  IND: 'Indianapolis',
  LV: 'Las Vegas',
  NE: 'New England',
  HOU: 'Houston',
  LAR: 'LA Rams',
  TB: 'Tampa Bay',
  ATL: 'Atlanta',
  PIT: 'Pittsburgh',
  NYJ: 'NY Jets',
  TEN: 'Tennessee',
  DEN: 'Denver',
  ARI: 'Arizona',
  NO: 'New Orleans',
  NYG: 'NY Giants',
  WSH: 'Washington',
  BAL: 'Baltimore',
  BUF: 'Buffalo',
  DET: 'Detroit',
  GB: 'Green Bay',
  SF: 'San Francisco',
  SEA: 'Seattle',
  MIN: 'Minnesota',
  CHI: 'Chicago',
  KC: 'Kansas City',
  LAC: 'LA Chargers',
  DAL: 'Dallas',
  PHI: 'Philadelphia',
};

const DB_NAME_TO_DISPLAY_ABBR = new Map<string, string>(
  Object.entries(ESPN_ABBR_TO_DB_NAME).map(([abbr, name]) => [name, abbr])
);

export function mapEspnAbbrToDbName(abbr: string): string {
  const name = ESPN_ABBR_TO_DB_NAME[abbr];
  if (!name) throw new Error(`Unknown ESPN abbreviation: ${abbr}`);
  return name;
}

export function dbTeamNameToDisplayAbbr(dbName: string): string {
  return DB_NAME_TO_DISPLAY_ABBR.get(dbName) ?? dbName.slice(0, 3).toUpperCase();
}

export interface NflKickoffGame {
  awayDbName: string;
  homeDbName: string;
  game_time: string;
}

export async function fetchEspnNflWeek(seasonYear: number, week: number): Promise<NflKickoffGame[]> {
  const url =
    `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard` +
    `?dates=${seasonYear}&seasontype=2&week=${week}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`ESPN HTTP ${res.status} for week ${week}`);
  const data = (await res.json()) as {
    events?: Array<{
      id?: string;
      date?: string;
      competitions?: Array<{
        competitors?: Array<{
          homeAway?: string;
          team?: { abbreviation?: string };
        }>;
      }>;
    }>;
  };

  const games: NflKickoffGame[] = [];
  for (const event of data.events || []) {
    const comps = event.competitions?.[0]?.competitors;
    if (!comps || comps.length < 2) continue;
    const home = comps.find((c) => c.homeAway === 'home') || comps[0];
    const away = comps.find((c) => c.homeAway === 'away') || comps[1];
    const abbrAway = away.team?.abbreviation;
    const abbrHome = home.team?.abbreviation;
    if (!abbrAway || !abbrHome || !event.date) continue;
    games.push({
      awayDbName: mapEspnAbbrToDbName(abbrAway),
      homeDbName: mapEspnAbbrToDbName(abbrHome),
      game_time: event.date,
    });
  }
  games.sort((a, b) => new Date(a.game_time).getTime() - new Date(b.game_time).getTime());
  return games;
}

export async function fetchEspnCurrentNflWeek(seasonYear: number): Promise<number> {
  const url =
    `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard` +
    `?dates=${seasonYear}&seasontype=2`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`ESPN HTTP ${res.status} for current week`);
  const data = (await res.json()) as { week?: { number?: number } };
  const n = Number(data.week?.number);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(18, Math.floor(n));
}