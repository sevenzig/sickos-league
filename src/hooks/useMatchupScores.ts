import { useMemo } from 'react';
import { computeBqblScore } from '../utils/scoring';
import type { LeagueMatchup } from '../utils/multiLeagueApi';

export interface QbBreakdownEntry {
  qb: string;
  breakdown: any;
}

export interface MatchupScoreEntry {
  team1Score: number;
  team2Score: number;
  team1Breakdown: QbBreakdownEntry[];
  team2Breakdown: QbBreakdownEntry[];
  team1BenchBreakdown: QbBreakdownEntry[];
  team2BenchBreakdown: QbBreakdownEntry[];
}

function benchBreakdown(
  activeNames: string[],
  rosterNames: string[],
  perfByTeam: Record<string, any>
): QbBreakdownEntry[] {
  if (activeNames.length === 0 || rosterNames.length === 0) return [];
  const active = new Set(activeNames);
  return rosterNames
    .filter(name => !active.has(name))
    .map(qb => ({ qb, breakdown: perfByTeam[qb] ?? null }));
}

export type MatchupScoresMap = Record<string, MatchupScoreEntry>;

/** Key used by MatchupCard / modal lookup. */
export function matchupScoreKey(team1: string, team2: string, week: number): string {
  return `${team1}-${team2}-${week}`;
}

function qbFinal(breakdown: any): number {
  if (!breakdown) return 0;
  // Prefer live BQBL recompute so cards match modal chips; falls back to stored ZFinal.
  return computeBqblScore(breakdown).total;
}

/** True when every listed starter has a game_stats row for this week (partial CSV → false). */
function lineupFullyScored(starters: { breakdown: any }[]): boolean {
  return starters.length > 0 && starters.every(s => s.breakdown != null);
}

/**
 * Scores + per-QB breakdowns for a week.
 * When all starters have imported stats, totals follow the saved lineup (post-finalize edits).
 * Otherwise use persisted league_matchups scores when finalized.
 */
export function computeMatchupScores(
  schedule: LeagueMatchup[],
  week: number,
  weekStats: any[],
  lineupNamesFor: (fantasyTeamId: string, week: number) => string[],
  rosterNamesFor: (fantasyTeamId: string) => string[] = () => []
): MatchupScoresMap {
  const scores: MatchupScoresMap = {};
  const perfByTeam: Record<string, any> = {};
  weekStats.forEach(p => {
    perfByTeam[p.team] = p;
  });

  schedule
    .filter(m => m.week === week)
    .forEach(m => {
      const key = matchupScoreKey(m.fantasy_team1_name, m.fantasy_team2_name, m.week);

      const team1Names = lineupNamesFor(m.fantasy_team1_id, m.week);
      const team2Names = lineupNamesFor(m.fantasy_team2_id, m.week);

      const team1Breakdown = team1Names.map(name => ({ qb: name, breakdown: perfByTeam[name] ?? null }));
      const team2Breakdown = team2Names.map(name => ({ qb: name, breakdown: perfByTeam[name] ?? null }));
      const team1Roster = rosterNamesFor(m.fantasy_team1_id);
      const team2Roster = rosterNamesFor(m.fantasy_team2_id);

      const liveSum = (breakdown: { breakdown: any }[]) =>
        breakdown.reduce((sum, b) => sum + qbFinal(b.breakdown), 0);

      const live1 = liveSum(team1Breakdown);
      const live2 = liveSum(team2Breakdown);
      const useLiveTotals =
        lineupFullyScored(team1Breakdown) && lineupFullyScored(team2Breakdown);

      scores[key] = {
        team1Score:
          useLiveTotals || !(m.is_complete && m.team1_score != null)
            ? live1
            : Number(m.team1_score),
        team2Score:
          useLiveTotals || !(m.is_complete && m.team2_score != null)
            ? live2
            : Number(m.team2_score),
        team1Breakdown,
        team2Breakdown,
        team1BenchBreakdown: benchBreakdown(team1Names, team1Roster, perfByTeam),
        team2BenchBreakdown: benchBreakdown(team2Names, team2Roster, perfByTeam),
      };
    });

  return scores;
}

export function useMatchupScores(
  schedule: LeagueMatchup[],
  week: number,
  weekStats: any[],
  lineupNamesFor: (fantasyTeamId: string, week: number) => string[],
  rosterNamesFor: (fantasyTeamId: string) => string[] = () => []
): MatchupScoresMap {
  return useMemo(
    () => computeMatchupScores(schedule, week, weekStats, lineupNamesFor, rosterNamesFor),
    [schedule, week, weekStats, lineupNamesFor, rosterNamesFor]
  );
}
