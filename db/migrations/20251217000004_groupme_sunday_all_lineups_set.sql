-- Sunday lineup reminder: celebrate when every managed team has saved a lineup.

CREATE OR REPLACE FUNCTION _groupme_all_managed_teams_have_lineups(
    p_league_id UUID,
    p_week INTEGER
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM fantasy_teams ft
        JOIN weeks w ON w.league_id = p_league_id AND w.week_number = p_week AND NOT w.is_locked
        WHERE ft.league_id = p_league_id
          AND ft.manager_user_id IS NOT NULL
    )
    AND NOT EXISTS (
        SELECT 1
        FROM fantasy_teams ft
        JOIN weeks w ON w.league_id = p_league_id AND w.week_number = p_week AND NOT w.is_locked
        WHERE ft.league_id = p_league_id
          AND ft.manager_user_id IS NOT NULL
          AND NOT EXISTS (
              SELECT 1 FROM fantasy_lineups fl
              WHERE fl.fantasy_team_id = ft.id AND fl.week = p_week
          )
    );
$$;

CREATE OR REPLACE FUNCTION enqueue_groupme_lineup_reminder_template(
    p_season INTEGER,
    p_template TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    queued INTEGER := 0;
    r RECORD;
    missing_names TEXT;
    saved_names TEXT;
    start_text TEXT;
    all_saved BOOLEAN;
    payload JSONB;
BEGIN
    IF p_template NOT IN ('lineup_reminder_wed', 'lineup_reminder_sun', 'lineup_reminder') THEN
        RAISE EXCEPTION 'invalid lineup reminder template';
    END IF;

    FOR r IN
        SELECT
            l.id AS league_id,
            l.name AS league_name,
            (
                SELECT MIN(w.week_number)
                FROM weeks w
                WHERE w.league_id = l.id AND NOT w.is_locked
            ) AS open_week
        FROM leagues l
        WHERE l.season = p_season
          AND l.draft_status = 'complete'
          AND _groupme_config_ready(l.id)
    LOOP
        IF r.open_week IS NULL THEN
            CONTINUE;
        END IF;

        IF EXISTS (
            SELECT 1 FROM groupme_outbox g
            WHERE g.league_id = r.league_id
              AND g.template = p_template
              AND g.payload->>'week' = r.open_week::TEXT
        ) THEN
            CONTINUE;
        END IF;

        missing_names := _groupme_missing_managers_list(r.league_id, r.open_week);
        all_saved := _groupme_all_managed_teams_have_lineups(r.league_id, r.open_week);

        IF missing_names IS NOT NULL AND missing_names <> '' THEN
            saved_names := COALESCE(_groupme_saved_managers_list(r.league_id, r.open_week), '');
            start_text := _build_league_start_counts_text(r.league_id);
            payload := jsonb_build_object(
                'week', r.open_week,
                'league_id', r.league_id,
                'league_name', r.league_name,
                'saved_managers', saved_names,
                'missing_managers', missing_names,
                'start_counts_text', start_text,
                'all_lineups_set', FALSE
            );
        ELSIF p_template = 'lineup_reminder_sun' AND all_saved THEN
            payload := jsonb_build_object(
                'week', r.open_week,
                'league_id', r.league_id,
                'league_name', r.league_name,
                'all_lineups_set', TRUE
            );
        ELSE
            CONTINUE;
        END IF;

        INSERT INTO groupme_outbox (league_id, template, payload)
        VALUES (r.league_id, p_template, payload);
        queued := queued + 1;
    END LOOP;

    RETURN queued;
END;
$$;

COMMENT ON FUNCTION _groupme_all_managed_teams_have_lineups IS
    'True when the league has at least one managed team and every managed team has a fantasy_lineups row for p_week (unlocked week).';

COMMENT ON FUNCTION enqueue_groupme_lineup_reminder_template IS
    'Server-only: lineup reminder per enabled league/week/template; Sunday also posts when all managed teams have saved lineups.';