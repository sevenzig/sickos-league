import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import TeamLogo from '../TeamLogo';
import FantasyTeamRosterModal from '../league/FantasyTeamRosterModal';
import WltDuelPeek, {
  WLT_DUEL_PEEK_PORTAL_PAD_PX,
  WLT_DUEL_PEEK_WIDTH_PX,
} from '../matchup-cards/WltDuelPeek';
import { Panel } from '@/components/ui';

interface SeasonWLTChartProps {
  leagueId: string;
  teams: string[];
  weeks: number[];
  teamWeekResults: Record<string, string>;
  teamRecords: Record<string, string>;
  teamWeekMatchupDetails: Record<string, any>;
  openWLTModal: (teamName: string, week: number) => void;
  /** Maps fantasy team name → fantasy_team_id for roster lookup */
  teamIdByName?: Record<string, string>;
}

interface HoveredCell {
  teamName: string;
  week: number;
  rect: DOMRect;
}

function wltOutcomeWord(result: string): string {
  if (result === 'W') return 'win';
  if (result === 'L') return 'loss';
  return 'tie';
}

function wltCellClasses(result: string): string {
  if (result === 'W') return 'bg-success/20 text-success ring-1 ring-success/30';
  if (result === 'L') return 'bg-danger/15 text-danger ring-1 ring-danger/25';
  return 'bg-warning/15 text-warning ring-1 ring-warning/30';
}

const SeasonWLTChart: React.FC<SeasonWLTChartProps> = ({
  leagueId,
  teams,
  weeks,
  teamWeekResults,
  teamRecords,
  teamWeekMatchupDetails,
  openWLTModal,
  teamIdByName = {},
}) => {
  const [hoveredCell, setHoveredCell] = useState<HoveredCell | null>(null);
  const [loading, setLoading] = useState(true);
  const [rosterTeamName, setRosterTeamName] = useState<string | null>(null);

  // Simulate loading state based on data availability
  useEffect(() => {
    if (leagueId && teams.length > 0) {
      // Simulate a brief loading period for consistency with other components
      const timer = setTimeout(() => {
        setLoading(false);
      }, 100);
      return () => clearTimeout(timer);
    } else {
      setLoading(true);
    }
  }, [leagueId, teams]);

  const calculateTooltipPosition = (cellRect: DOMRect, isNearBottom: boolean) => {
    const tooltipWidth = WLT_DUEL_PEEK_WIDTH_PX + WLT_DUEL_PEEK_PORTAL_PAD_PX * 2;
    const tooltipHeight = 96;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const scrollY = window.scrollY;
    const gap = 12;

    let left = cellRect.left + cellRect.width / 2 - tooltipWidth / 2;
    let top = isNearBottom
      ? cellRect.top + scrollY - tooltipHeight - gap
      : cellRect.bottom + scrollY + gap;

    const margin = 12;
    if (left < margin) left = margin;
    if (left + tooltipWidth > viewportWidth - margin) {
      left = viewportWidth - tooltipWidth - margin;
    }
    if (top < scrollY + 10) top = cellRect.bottom + scrollY + 10;
    if (top + tooltipHeight > viewportHeight + scrollY - 10) top = cellRect.top + scrollY - tooltipHeight - 10;

    return { left, top };
  };

  return (
    <>
      <div className="xl:col-span-2 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h3 className="text-heading text-slate-50">Season W/L/T</h3>
          <ul className="flex gap-3 text-caption list-none p-0 m-0">
            <li className="flex items-center gap-1.5 text-slate-400">
              <span className="w-3 h-3 rounded bg-success/80" aria-hidden="true" />
              Win
            </li>
            <li className="flex items-center gap-1.5 text-slate-400">
              <span className="w-3 h-3 rounded bg-danger/70" aria-hidden="true" />
              Loss
            </li>
            <li className="flex items-center gap-1.5 text-slate-400">
              <span className="w-3 h-3 rounded bg-warning/80" aria-hidden="true" />
              Tie
            </li>
          </ul>
        </div>
        <Panel padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-max">
              <thead className="bg-slate-800/90 border-b border-slate-700">
                <tr>
                  <th className="px-2 py-2 text-left text-caption font-semibold text-slate-500 uppercase sticky left-0 bg-slate-800/90 z-10 w-32">Team</th>
                  {weeks.map(week => (
                    <th key={week} className="px-0.5 py-2 text-center text-caption font-semibold text-slate-500 w-7">
                      {week}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-center text-caption font-semibold text-slate-500 w-16">Rec</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/25">
                {loading ? (
                  <tr>
                    <td colSpan={weeks.length + 2} className="px-4 py-8 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500"></div>
                        <p className="text-slate-400 text-sm">Loading season data...</p>
                      </div>
                    </td>
                  </tr>
                ) : teams.length > 0 ? (
                  teams.map((teamName, teamIndex) => {
                    const record = teamRecords[teamName] || '0-0';
                    return (
                      <tr
                        key={teamName}
                        className={teamIndex % 2 === 0 ? 'bg-slate-800/15' : 'bg-slate-800/30'}
                      >
                        <td className="px-2 py-1.5 text-sm font-medium text-slate-200 sticky left-0 bg-slate-900/95 z-10">
                          {teamIdByName[teamName] ? (
                            <button
                              type="button"
                              onClick={() => setRosterTeamName(teamName)}
                              className="rounded-md hover:bg-slate-700/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background transition-colors"
                              aria-label={`View ${teamName} roster`}
                            >
                              <TeamLogo teamName={teamName} size="sm" showName={true} className="text-caption" />
                            </button>
                          ) : (
                            <TeamLogo teamName={teamName} size="sm" showName={true} className="text-caption" />
                          )}
                        </td>
                        {weeks.map((week) => {
                          const key = `${teamName}-${week}`;
                          const result = teamWeekResults[key];
                          return (
                            <td key={week} className="px-0.5 py-1 text-center">
                              {result ? (
                                <button
                                  type="button"
                                  onClick={() => openWLTModal(teamName, week)}
                                  className={`w-6 h-6 rounded-md text-[0.65rem] font-bold mx-auto flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${wltCellClasses(result)}`}
                                  aria-label={`${teamName}, week ${week}, ${wltOutcomeWord(result)}`}
                                  onMouseEnter={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setHoveredCell({ teamName, week, rect });
                                  }}
                                  onMouseLeave={() => setHoveredCell(null)}
                                >
                                  {result}
                                </button>
                              ) : null}
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5 text-center text-caption font-mono font-semibold text-slate-400 tabular-nums">
                          {record}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={weeks.length + 2} className="px-4 py-8 text-center text-slate-400">
                      No season data available
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* Portal Tooltip */}
      {hoveredCell && (() => {
        const key = `${hoveredCell.teamName}-${hoveredCell.week}`;
        const matchupDetails = teamWeekMatchupDetails[key];
        if (!matchupDetails) return null;

        const teamIndex = teams.indexOf(hoveredCell.teamName);
        const isNearBottom = teamIndex >= teams.length - 3;
        const position = calculateTooltipPosition(hoveredCell.rect, isNearBottom);

        return createPortal(
          <div
            key={`tooltip-${hoveredCell.teamName}-${hoveredCell.week}`}
            className="fixed z-40 pointer-events-none p-2"
            style={{
              top: `${position.top}px`,
              left: `${position.left}px`,
            }}
          >
            <WltDuelPeek
              week={hoveredCell.week}
              teamName={hoveredCell.teamName}
              opponentName={matchupDetails.opponent}
              teamScore={Number(matchupDetails.teamScore) || 0}
              opponentScore={Number(matchupDetails.opponentScore) || 0}
            />
          </div>,
          document.body
        );
      })()}

      <FantasyTeamRosterModal
        isOpen={Boolean(rosterTeamName && teamIdByName[rosterTeamName])}
        onClose={() => setRosterTeamName(null)}
        fantasyTeamId={rosterTeamName ? teamIdByName[rosterTeamName] ?? null : null}
        teamName={rosterTeamName ?? ''}
      />
    </>
  );
};

export default SeasonWLTChart;