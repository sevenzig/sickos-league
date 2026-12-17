import React from 'react';

export interface WltDuelPeekProps {
  week: number;
  teamName: string;
  opponentName: string;
  teamScore: number;
  opponentScore: number;
}

/** Card width — keep in sync with `SeasonWLTChart` tooltip positioning. */
export const WLT_DUEL_PEEK_WIDTH_PX = 216;

export const WLT_DUEL_PEEK_PORTAL_PAD_PX = 8;

function formatScore(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** Compact W/L/T hover: calm footprint (B) + duel score strip (C). No roster row. */
const WltDuelPeek: React.FC<WltDuelPeekProps> = ({
  week,
  teamName,
  opponentName,
  teamScore,
  opponentScore,
}) => {
  const isTie = teamScore === opponentScore;
  const teamWins = !isTie && teamScore > opponentScore;
  const oppWins = !isTie && opponentScore > teamScore;

  return (
    <div
      className="rounded-lg border border-slate-700/60 bg-slate-900/95 shadow-sm backdrop-blur-sm p-1.5"
      style={{ width: WLT_DUEL_PEEK_WIDTH_PX }}
      role="tooltip"
    >
      <p className="text-caption text-slate-500 text-center py-1 px-2 mb-1.5 border-b border-slate-800/80">
        Week {week}
      </p>
      <div className="flex rounded-md overflow-hidden bg-black/10">
        <PeekHalf
          name={teamName}
          score={teamScore}
          isWin={teamWins}
          isLose={oppWins}
          isTie={isTie}
        />
        <div className="w-px shrink-0 bg-slate-700/45 self-stretch" aria-hidden />
        <PeekHalf
          name={opponentName}
          score={opponentScore}
          isWin={oppWins}
          isLose={teamWins}
          isTie={isTie}
        />
      </div>
    </div>
  );
};

function PeekHalf({
  name,
  score,
  isWin,
  isLose,
  isTie,
}: {
  name: string;
  score: number;
  isWin: boolean;
  isLose: boolean;
  isTie: boolean;
}) {
  const borderTop = isWin
    ? 'border-t-success/80 bg-success/[0.06]'
    : isTie
      ? 'border-t-slate-500/40'
      : 'border-t-transparent';

  const scoreClass = isWin
    ? 'text-label font-semibold font-mono text-slate-100 tabular-nums'
    : isLose
      ? 'text-caption font-medium font-mono text-slate-500 tabular-nums'
      : 'text-label font-semibold font-mono text-slate-300 tabular-nums';

  const nameClass = isWin ? 'text-slate-400' : 'text-slate-600';

  return (
    <div className={`flex-1 basis-1/2 min-w-0 px-2.5 py-2 text-center border-t-2 ${borderTop}`}>
      <p className={`text-caption font-medium leading-snug mb-1 line-clamp-2 ${nameClass}`} title={name}>
        {name}
      </p>
      <p className={`leading-none ${scoreClass}`}>{formatScore(score)}</p>
    </div>
  );
}

export default WltDuelPeek;