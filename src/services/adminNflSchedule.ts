import { apiFetch } from '../utils/apiClient';

export interface AdminNflWeekScheduleGame {
  awayAbbr: string;
  homeAbbr: string;
  kickoffEt: string;
}

export interface AdminNflWeekSchedule {
  week: number;
  season: number;
  source: 'db' | 'espn' | 'empty';
  games: AdminNflWeekScheduleGame[];
  teamsPlaying: string[];
  teamsNotPlaying: string[];
  statsImported: number;
}

export async function fetchAdminNflWeekSchedule(
  week: number,
  season: number
): Promise<AdminNflWeekSchedule> {
  const params = new URLSearchParams({
    week: String(week),
    season: String(season),
  });
  const { status, json } = await apiFetch(`/admin/nfl-week-schedule?${params}`);
  if (json?.error?.message) {
    throw new Error(json.error.message);
  }
  if (status < 200 || status >= 300) {
    throw new Error(`HTTP ${status}`);
  }
  return json as AdminNflWeekSchedule;
}