-- Per-league GroupMe bot: config (server-only), outbox, lineup reminders, score posts.

CREATE TABLE IF NOT EXISTS league_groupme_config (
    league_id UUID PRIMARY KEY REFERENCES leagues(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    group_id TEXT,
    bot_id TEXT,
    bot_token TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE league_groupme_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON league_groupme_config FROM anon, authenticated;
GRANT ALL ON league_groupme_config TO service_role;

CREATE TABLE IF NOT EXISTS groupme_outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    league_id UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    template TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sent_at TIMESTAMPTZ,
    last_error TEXT,
    CONSTRAINT groupme_outbox_template_check CHECK (
        template IN ('lineup_reminder', 'week_scores', 'test')
    )
);

CREATE INDEX IF NOT EXISTS groupme_outbox_pending_idx
    ON groupme_outbox (created_at)
    WHERE sent_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS groupme_outbox_dedupe_idx
    ON groupme_outbox (league_id, template, (payload->>'week'))
    WHERE template IN ('lineup_reminder', 'week_scores');

ALTER TABLE groupme_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON groupme_outbox FROM anon, authenticated;
GRANT ALL ON groupme_outbox TO service_role;

CREATE OR REPLACE FUNCTION _groupme_config_ready(p_league_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM league_groupme_config c
        WHERE c.league_id = p_league_id
          AND c.enabled
          AND NULLIF(BTRIM(c.group_id), '') IS NOT NULL
          AND NULLIF(BTRIM(c.bot_id), '') IS NOT NULL
          AND NULLIF(BTRIM(c.bot_token), '') IS NOT NULL
    );
$$;

CREATE OR REPLACE FUNCTION _manager_display_name(p_user_id UUID, p_team_name TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT COALESCE(
        NULLIF(BTRIM(CONCAT(up.first_name, ' ', up.last_name)), ''),
        NULLIF(BTRIM(u.username), ''),
        p_team_name
    )
    FROM auth.users u
    LEFT JOIN user_profiles up ON up.user_id = u.id
    WHERE u.id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION get_league_groupme_config(p_league_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    current_user_id UUID;
    is_owner BOOLEAN;
    cfg league_groupme_config%ROWTYPE;
BEGIN
    current_user_id := auth.uid();
    IF current_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM league_members lm
        WHERE lm.league_id = p_league_id
          AND lm.user_id = current_user_id
          AND lm.role = 'owner'
    ) INTO is_owner;

    IF NOT is_owner THEN
        RAISE EXCEPTION 'Only league owners can view GroupMe settings';
    END IF;

    SELECT * INTO cfg FROM league_groupme_config WHERE league_id = p_league_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'enabled', FALSE,
            'group_id', NULL,
            'bot_id', NULL,
            'has_token', FALSE
        );
    END IF;

    RETURN jsonb_build_object(
        'enabled', cfg.enabled,
        'group_id', cfg.group_id,
        'bot_id', cfg.bot_id,
        'has_token', NULLIF(BTRIM(cfg.bot_token), '') IS NOT NULL
    );
END;
$$;

GRANT EXECUTE ON FUNCTION get_league_groupme_config(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION save_league_groupme_config(
    p_league_id UUID,
    p_enabled BOOLEAN,
    p_group_id TEXT,
    p_bot_id TEXT,
    p_bot_token TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    current_user_id UUID;
    is_owner BOOLEAN;
    new_token TEXT;
BEGIN
    current_user_id := auth.uid();
    IF current_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM league_members lm
        WHERE lm.league_id = p_league_id
          AND lm.user_id = current_user_id
          AND lm.role = 'owner'
    ) INTO is_owner;

    IF NOT is_owner THEN
        RAISE EXCEPTION 'Only league owners can update GroupMe settings';
    END IF;

    IF p_enabled THEN
        IF NULLIF(BTRIM(p_group_id), '') IS NULL OR NULLIF(BTRIM(p_bot_id), '') IS NULL THEN
            RAISE EXCEPTION 'Group id and bot id are required when GroupMe is enabled';
        END IF;
    END IF;

    new_token := p_bot_token;
    IF new_token IS NULL THEN
        SELECT bot_token INTO new_token FROM league_groupme_config WHERE league_id = p_league_id;
    ELSIF BTRIM(new_token) = '' THEN
        new_token := NULL;
    END IF;

    IF p_enabled AND NULLIF(BTRIM(new_token), '') IS NULL THEN
        RAISE EXCEPTION 'Bot access token is required when GroupMe is enabled';
    END IF;

    INSERT INTO league_groupme_config (league_id, enabled, group_id, bot_id, bot_token, updated_at)
    VALUES (
        p_league_id,
        COALESCE(p_enabled, FALSE),
        NULLIF(BTRIM(p_group_id), ''),
        NULLIF(BTRIM(p_bot_id), ''),
        NULLIF(BTRIM(new_token), ''),
        NOW()
    )
    ON CONFLICT (league_id) DO UPDATE SET
        enabled = EXCLUDED.enabled,
        group_id = EXCLUDED.group_id,
        bot_id = EXCLUDED.bot_id,
        bot_token = COALESCE(EXCLUDED.bot_token, league_groupme_config.bot_token),
        updated_at = NOW();

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION save_league_groupme_config(UUID, BOOLEAN, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION _build_league_start_counts_text(p_league_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
    rs_weeks SMALLINT;
    lines TEXT := '';
    r RECORD;
    inner_line TEXT;
BEGIN
    SELECT regular_season_weeks INTO rs_weeks FROM leagues WHERE id = p_league_id;
    IF rs_weeks IS NULL THEN
        RETURN '';
    END IF;

    FOR r IN
        SELECT DISTINCT ft.manager_user_id, ft.team_name
        FROM fantasy_teams ft
        WHERE ft.league_id = p_league_id AND ft.manager_user_id IS NOT NULL
        ORDER BY ft.team_name
    LOOP
        SELECT STRING_AGG(abbr || '×' || cnt::TEXT, ', ' ORDER BY cnt DESC, abbr)
        INTO inner_line
        FROM (
            SELECT t.name AS abbr, COUNT(*)::INTEGER AS cnt
            FROM fantasy_lineups fl
            JOIN weeks w
              ON w.league_id = p_league_id
             AND w.week_number = fl.week
             AND w.is_locked = TRUE
            JOIN fantasy_teams ft2 ON ft2.id = fl.fantasy_team_id
            CROSS JOIN LATERAL unnest(fl.active_nfl_teams) AS starter(nfl_id)
            JOIN teams t ON t.uuid_id = starter.nfl_id
            WHERE ft2.league_id = p_league_id
              AND ft2.manager_user_id = r.manager_user_id
              AND fl.week BETWEEN 1 AND rs_weeks
            GROUP BY t.name
        ) sub;

        IF inner_line IS NOT NULL THEN
            lines := lines || E'\n' || _manager_display_name(r.manager_user_id, r.team_name) || ': ' || inner_line;
        END IF;
    END LOOP;

    RETURN BTRIM(lines);
END;
$$;

CREATE OR REPLACE FUNCTION enqueue_groupme_lineup_reminders(
    p_week INTEGER,
    p_season INTEGER DEFAULT 2026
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
    start_text TEXT;
BEGIN
    FOR r IN
        SELECT l.id AS league_id, l.name AS league_name
        FROM leagues l
        WHERE l.season = p_season
          AND l.draft_status = 'complete'
          AND _groupme_config_ready(l.id)
          AND EXISTS (
              SELECT 1 FROM weeks w
              WHERE w.league_id = l.id AND w.week_number = p_week AND NOT w.is_locked
          )
    LOOP
        SELECT STRING_AGG(sub.display_name, ', ' ORDER BY sub.display_name)
        INTO missing_names
        FROM (
            SELECT DISTINCT _manager_display_name(ft.manager_user_id, ft.team_name) AS display_name
            FROM fantasy_teams ft
        JOIN weeks w ON w.league_id = r.league_id AND w.week_number = p_week AND NOT w.is_locked
        LEFT JOIN user_profiles up ON up.user_id = ft.manager_user_id
        WHERE ft.league_id = r.league_id
          AND ft.manager_user_id IS NOT NULL
          AND NOT EXISTS (
              SELECT 1 FROM fantasy_lineups fl
              WHERE fl.fantasy_team_id = ft.id AND fl.week = p_week
          )
          AND (
              up.email_preferences IS NULL
              OR COALESCE((up.email_preferences->>'matchup_reminders')::boolean, TRUE)
          )
        ) sub;

        IF missing_names IS NULL OR missing_names = '' THEN
            CONTINUE;
        END IF;

        IF EXISTS (
            SELECT 1 FROM groupme_outbox g
            WHERE g.league_id = r.league_id
              AND g.template = 'lineup_reminder'
              AND g.payload->>'week' = p_week::TEXT
        ) THEN
            CONTINUE;
        END IF;

        start_text := _build_league_start_counts_text(r.league_id);

        INSERT INTO groupme_outbox (league_id, template, payload)
        VALUES (
            r.league_id,
            'lineup_reminder',
            jsonb_build_object(
                'week', p_week,
                'league_id', r.league_id,
                'league_name', r.league_name,
                'missing_managers', missing_names,
                'start_counts_text', start_text
            )
        );
        queued := queued + 1;
    END LOOP;

    RETURN queued;
END;
$$;

REVOKE EXECUTE ON FUNCTION enqueue_groupme_lineup_reminders(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION enqueue_groupme_week_scores(
    p_week INTEGER,
    p_season INTEGER DEFAULT 2026
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    queued INTEGER := 0;
    r RECORD;
    matchups JSONB;
BEGIN
    FOR r IN
        SELECT l.id AS league_id, l.name AS league_name
        FROM leagues l
        WHERE l.season = p_season
          AND _groupme_config_ready(l.id)
          AND EXISTS (
              SELECT 1 FROM league_matchups lm
              WHERE lm.league_id = l.id
                AND lm.week = p_week
                AND lm.is_complete
                AND lm.team1_score IS NOT NULL
                AND lm.team2_score IS NOT NULL
          )
    LOOP
        IF EXISTS (
            SELECT 1 FROM groupme_outbox g
            WHERE g.league_id = r.league_id
              AND g.template = 'week_scores'
              AND g.payload->>'week' = p_week::TEXT
        ) THEN
            CONTINUE;
        END IF;

        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'team1', ft1.team_name,
                'team2', ft2.team_name,
                'score1', lm.team1_score,
                'score2', lm.team2_score
            ) ORDER BY lm.created_at
        ), '[]'::jsonb)
        INTO matchups
        FROM league_matchups lm
        JOIN fantasy_teams ft1 ON ft1.id = lm.fantasy_team1_id
        JOIN fantasy_teams ft2 ON ft2.id = lm.fantasy_team2_id
        WHERE lm.league_id = r.league_id
          AND lm.week = p_week
          AND lm.is_complete
          AND lm.team1_score IS NOT NULL
          AND lm.team2_score IS NOT NULL;

        INSERT INTO groupme_outbox (league_id, template, payload)
        VALUES (
            r.league_id,
            'week_scores',
            jsonb_build_object(
                'week', p_week,
                'season', p_season,
                'league_name', r.league_name,
                'matchups', matchups
            )
        );
        queued := queued + 1;
    END LOOP;

    RETURN queued;
END;
$$;

REVOKE EXECUTE ON FUNCTION enqueue_groupme_week_scores(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION platform_finalize_week(
    p_week INTEGER,
    p_season INTEGER DEFAULT 2026
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    lid UUID;
    auto_filled_total INTEGER := 0;
    leagues_ok INTEGER := 0;
    leagues_skipped INTEGER := 0;
    matchups_finalized INTEGER := 0;
    league_errors JSONB := '[]'::JSONB;
    err_text TEXT;
    filled INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF NOT auth.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform admin required';
    END IF;

    FOR lid IN
        SELECT DISTINCT lm.league_id
        FROM league_matchups lm
        JOIN leagues l ON l.id = lm.league_id AND l.season = p_season
        WHERE lm.week = p_week
        ORDER BY 1
    LOOP
        BEGIN
            filled := _finalize_league_week_lineups(lid, p_week, auth.uid());
            auto_filled_total := auto_filled_total + COALESCE(filled, 0);
            leagues_ok := leagues_ok + 1;
        EXCEPTION WHEN OTHERS THEN
            GET STACKED DIAGNOSTICS err_text = MESSAGE_TEXT;
            leagues_skipped := leagues_skipped + 1;
            league_errors := league_errors || jsonb_build_array(
                jsonb_build_object('league_id', lid, 'error', err_text)
            );
        END;
    END LOOP;

    matchups_finalized := finalize_week_scores(p_week, p_season);
    PERFORM enqueue_groupme_week_scores(p_week, p_season);

    RETURN jsonb_build_object(
        'week', p_week,
        'season', p_season,
        'leagues_processed', leagues_ok,
        'leagues_failed', leagues_skipped,
        'auto_filled', auto_filled_total,
        'matchups_finalized', matchups_finalized,
        'league_errors', league_errors
    );
END;
$$;

GRANT EXECUTE ON FUNCTION platform_finalize_week TO authenticated;

COMMENT ON FUNCTION enqueue_groupme_lineup_reminders IS
    'Server-only: one GroupMe reminder per enabled league when managers lack lineups for p_week.';
COMMENT ON FUNCTION enqueue_groupme_week_scores IS
    'Server-only: one GroupMe score summary per enabled league after scores exist for p_week.';