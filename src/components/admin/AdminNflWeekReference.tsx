import React, { useEffect, useState } from 'react';
import { Panel, Alert } from '@/components/ui';
import {
  fetchAdminNflWeekSchedule,
  type AdminNflWeekSchedule,
} from '../../services/adminNflSchedule';

interface AdminNflWeekReferenceProps {
  week: number;
  season: number;
}

const AdminNflWeekReference: React.FC<AdminNflWeekReferenceProps> = ({ week, season }) => {
  const [data, setData] = useState<AdminNflWeekSchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchAdminNflWeekSchedule(week, season)
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null);
          setError(err instanceof Error ? err.message : 'Failed to load NFL schedule');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [week, season]);

  const statsMismatch =
    data &&
    data.teamsPlaying.length > 0 &&
    data.statsImported !== data.teamsPlaying.length;

  let prevSlot: string | null = null;

  return (
    <Panel>
      <h2 className="text-heading text-slate-50 mb-2">NFL week reference</h2>
      <p className="text-caption text-slate-400 mb-4">
        Who played in NFL week {week} (DB kickoffs, then ESPN). Compare CSV row count before
        import/finalize — started lineups need a game_stats row for each starter.
      </p>

      {loading && (
        <div className="flex justify-center py-6">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
        </div>
      )}

      {error && !loading && (
        <Alert variant="error">{error}</Alert>
      )}

      {!loading && data && (
        <>
          <p className="text-caption text-slate-500 mb-3">
            Source: <span className="text-slate-300 font-medium">{data.source}</span>
            {' · '}
            {data.games.length} game{data.games.length === 1 ? '' : 's'}
            {' · '}
            <span className="text-slate-300">{data.statsImported}</span> stats in DB for{' '}
            {data.season}
          </p>

          {statsMismatch && (
            <Alert variant="warning" className="mb-4">
              {data.statsImported} stats imported · {data.teamsPlaying.length} teams playing per
              schedule — partial CSV is OK, but finalize skips fantasy games whose starters lack
              stats.
            </Alert>
          )}

          {data.source === 'empty' ? (
            <p className="text-label text-slate-400">
              No schedule yet. Seed kickoffs (API boot / Wed sync) or try another week.
            </p>
          ) : (
            <div className="text-label text-slate-300 space-y-1 font-mono text-sm">
              {data.games.map((g, i) => {
                const showSlot = g.kickoffEt !== prevSlot;
                if (showSlot) prevSlot = g.kickoffEt;
                return (
                  <React.Fragment key={`${g.awayAbbr}-${g.homeAbbr}-${i}`}>
                    {showSlot && (
                      <p className="text-caption font-sans font-semibold text-slate-500 pt-2 first:pt-0">
                        {g.kickoffEt}
                      </p>
                    )}
                    <p>
                      {g.awayAbbr} vs {g.homeAbbr}
                    </p>
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {data.teamsNotPlaying.length > 0 && (
            <p className="text-caption text-slate-500 mt-4">
              Not playing:{' '}
              <span className="text-slate-400">{data.teamsNotPlaying.join(', ')}</span>
            </p>
          )}
        </>
      )}
    </Panel>
  );
};

export default AdminNflWeekReference;