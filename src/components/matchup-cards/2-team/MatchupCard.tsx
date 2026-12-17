import React from 'react';
import TeamLogo from '../../TeamLogo';
import { Panel } from '@/components/ui/panel';
import { computeBqblScore } from '../../../utils/scoring';
import type { QbBreakdownEntry } from '../../../hooks/useMatchupScores';

function qbPts(breakdown: unknown): number | null {
  if (!breakdown) return null;
  return computeBqblScore(breakdown as Parameters<typeof computeBqblScore>[0]).total;
}

function qbScoreClass(pts: number | null, muted = false): string {
  if (muted) return 'text-slate-500';
  if (pts == null) return 'text-slate-400';
  if (pts > 0) return 'text-success';
  if (pts < 0) return 'text-danger';
  return 'text-slate-400';
}

function TrophyIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className ?? 'w-4 h-4 text-amber-400'}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M8 3h8v1a5 5 0 0 0 5 5h1v1a4 4 0 0 1-4 4h-1.2a6 6 0 0 1-5.3 3.2V21h3v1H8v-1h3v-3.8A6 6 0 0 1 5.8 14H4.5a4 4 0 0 1-4-4V9h1a5 5 0 0 0 5-5V3zm2 2v0a3 3 0 0 1-3 3H5.1a3 3 0 0 0 2.4 2.4A6 6 0 0 0 10 15.5V5zm6 0v10.5a6 6 0 0 0 2.5-4.1 3 3 0 0 0 2.4-2.4H17a3 3 0 0 1-3-3V5z" />
    </svg>
  );
}

function QbSlot({
  qb,
  breakdown,
  bench = false,
}: {
  qb: string;
  breakdown: unknown;
  bench?: boolean;
}) {
  const pts = qbPts(breakdown);
  const logoBox = bench
    ? 'w-6 h-6 opacity-[0.38] grayscale bg-slate-900/50 ring-1 ring-slate-600/40'
    : 'w-7 h-7 bg-white/5 ring-1 ring-white/10';
  const logoSize = bench ? 'w-4 h-4' : 'w-5 h-5';

  return (
    <div className={`flex flex-col items-center gap-0.5 min-w-0 ${bench ? 'qb-bench' : ''}`}>
      <div className={`${logoBox} rounded-md flex items-center justify-center p-0.5 shrink-0`}>
        <TeamLogo teamName={qb} size="xs" className={`${logoSize} object-contain`} />
      </div>
      <span className={`text-caption font-bold tabular-nums ${qbScoreClass(pts, bench)}`}>
        {pts ?? '--'}
      </span>
    </div>
  );
}

function RosterRow({
  starters,
  bench,
  managerLabel,
}: {
  starters: QbBreakdownEntry[];
  bench: QbBreakdownEntry[];
  managerLabel: string;
}) {
  const benchNote = bench.map(b => `${b.qb} ${qbPts(b.breakdown) ?? '—'}`).join(', ');
  const showBench = bench.length > 0;

  return (
    <div
      className="flex-1 flex justify-center items-end gap-1 min-w-0 px-0.5"
      aria-label={`${managerLabel} starters and benched alternates`}
    >
      {starters.map(({ qb, breakdown }) => (
        <QbSlot key={qb} qb={qb} breakdown={breakdown} />
      ))}
      {showBench && (
        <>
          <div className="w-px self-stretch min-h-8 bg-slate-700/50 shrink-0 mx-0.5" aria-hidden />
          {bench.map(({ qb, breakdown }) => (
            <QbSlot key={qb} qb={qb} breakdown={breakdown} bench />
          ))}
          <span className="sr-only">Benched roster teams for {managerLabel}: {benchNote}</span>
        </>
      )}
    </div>
  );
}

function DuelHalf({
  name,
  score,
  hasOutcome,
  isWin,
  isLose,
}: {
  name: string;
  score: number;
  hasOutcome: boolean;
  isWin: boolean;
  isLose: boolean;
  isTie: boolean;
}) {
  const borderTop = hasOutcome
    ? isWin
      ? 'border-t-emerald-500/85 bg-emerald-500/[0.06]'
      : isLose
        ? 'border-t-slate-600/35'
        : 'border-t-slate-500/45'
    : 'border-t-slate-600/40';

  const scoreClass = !hasOutcome
    ? 'text-score text-slate-200 font-extrabold'
    : isWin
      ? 'text-score text-slate-50 font-extrabold'
      : isLose
        ? 'text-xl text-slate-500 font-semibold'
        : `text-score font-extrabold ${score < 0 ? 'text-danger' : score > 0 ? 'text-success' : 'text-slate-200'}`;

  const nameClass = isWin && hasOutcome ? 'text-slate-200' : 'text-slate-500';

  return (
    <div className={`flex-1 min-w-0 px-2 py-2 text-center relative border-t-2 ${borderTop}`}>
      {isWin && hasOutcome && (
        <>
          <span className="absolute top-1.5 right-1.5">
            <TrophyIcon />
          </span>
          <span className="sr-only">Winner</span>
        </>
      )}
      <p className={`truncate text-caption font-semibold px-1 mb-0.5 ${nameClass}`} title={name}>
        {name}
      </p>
      <p className={`score-num tabular-nums leading-none ${scoreClass}`}>{score}</p>
    </div>
  );
}

interface MatchupCardProps {
  matchup: { team1: string; team2: string; week?: number };
  matchupData?: {
    team1Score: number;
    team2Score: number;
    team1Breakdown: QbBreakdownEntry[];
    team2Breakdown: QbBreakdownEntry[];
    team1BenchBreakdown?: QbBreakdownEntry[];
    team2BenchBreakdown?: QbBreakdownEntry[];
  };
  selectedWeek: number;
  leagueData: unknown;
  isWeekLocked: (week: number) => boolean;
  openMatchupModal: (matchup: { team1: string; team2: string }, week: number) => void;
}

const MatchupCard: React.FC<MatchupCardProps> = React.memo(({
  matchup,
  matchupData,
  selectedWeek,
  openMatchupModal,
}) => {
  const team1Score = matchupData?.team1Score ?? 0;
  const team2Score = matchupData?.team2Score ?? 0;
  const team1Breakdown = matchupData?.team1Breakdown ?? [];
  const team2Breakdown = matchupData?.team2Breakdown ?? [];
  const team1Bench = matchupData?.team1BenchBreakdown ?? [];
  const team2Bench = matchupData?.team2BenchBreakdown ?? [];

  const hasStats =
    !!matchupData &&
    (team1Breakdown.some(item => item.breakdown != null) ||
      team2Breakdown.some(item => item.breakdown != null));

  const hasLineup = team1Breakdown.length > 0 || team2Breakdown.length > 0;
  const hasOutcome = hasStats && team1Score !== team2Score;
  const isTie = hasStats && team1Score === team2Score;
  const team1Wins = hasOutcome && team1Score > team2Score;
  const team2Wins = hasOutcome && team2Score > team1Score;
  const team1Loses = hasOutcome && !team1Wins;
  const team2Loses = hasOutcome && !team2Wins;

  const ariaLabel = hasLineup
    ? `Week ${selectedWeek} matchup, ${matchup.team1} ${team1Score} versus ${matchup.team2} ${team2Score}. ${
        isTie ? 'Tie game.' : team1Wins ? `${matchup.team1} wins.` : team2Wins ? `${matchup.team2} wins.` : ''
      } View breakdown.`
    : `Week ${selectedWeek} matchup, ${matchup.team1} versus ${matchup.team2}. View breakdown.`;

  const handleClick = React.useCallback(() => {
    openMatchupModal(matchup, selectedWeek);
  }, [matchup, selectedWeek, openMatchupModal]);

  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleClick();
      }
    },
    [handleClick]
  );

  const renderRosterSlots = (
    starters: QbBreakdownEntry[],
    bench: QbBreakdownEntry[],
    label: string
  ) => {
    if (starters.length === 0) {
      return (
        <div className="flex-1 flex justify-center gap-2 min-w-0">
          {[1, 2].map(i => (
            <div key={i} className="flex flex-col items-center gap-0.5">
              <div className="w-7 h-7 bg-slate-600 rounded-md border-2 border-dashed border-slate-500 flex items-center justify-center">
                <span className="text-caption text-slate-400">?</span>
              </div>
              <span className="text-caption text-slate-400">--</span>
            </div>
          ))}
        </div>
      );
    }

    if (!hasStats && starters.length > 0) {
      return (
        <div className="flex-1 flex justify-center gap-2 min-w-0">
          {starters.map(({ qb }) => (
            <div key={qb} className="flex flex-col items-center gap-0.5">
              <div className="w-7 h-7 bg-white/5 rounded-lg border-2 border-dashed border-slate-600/50 flex items-center justify-center p-0.5">
                <TeamLogo teamName={qb} size="xs" className="w-5 h-5" />
              </div>
              <span className="text-caption text-slate-500">--</span>
            </div>
          ))}
        </div>
      );
    }

    return <RosterRow starters={starters} bench={bench} managerLabel={label} />;
  };

  return (
    <Panel
      padding="none"
      className="overflow-hidden cursor-pointer hover:shadow-panel-hover transition-shadow duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
    >
      <div className="flex bg-black/10">
        <DuelHalf
          name={matchup.team1}
          score={team1Score}
          hasOutcome={hasOutcome || isTie}
          isWin={team1Wins}
          isLose={team1Loses && !isTie}
          isTie={isTie}
        />
        <div className="w-px shrink-0 bg-slate-700/50 self-stretch" aria-hidden />
        <DuelHalf
          name={matchup.team2}
          score={team2Score}
          hasOutcome={hasOutcome || isTie}
          isWin={team2Wins}
          isLose={team2Loses && !isTie}
          isTie={isTie}
        />
      </div>

      <div className="flex py-2 px-1 gap-1 border-t border-slate-700/45">
        {renderRosterSlots(team1Breakdown, team1Bench, matchup.team1)}
        <div className="w-px shrink-0 bg-slate-700/50" aria-hidden />
        {renderRosterSlots(team2Breakdown, team2Bench, matchup.team2)}
      </div>
    </Panel>
  );
});

MatchupCard.displayName = 'MatchupCard';

export default MatchupCard;