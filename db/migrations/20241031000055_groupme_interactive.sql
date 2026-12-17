-- GroupMe interactive: link codes, user links, bot_name, Wed/Sun reminders.

ALTER TABLE league_groupme_config
    ADD COLUMN IF NOT EXISTS bot_name TEXT;

CREATE TABLE IF NOT EXISTS groupme_link_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    league_id UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    code TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS groupme_link_codes_code_active_idx
    ON groupme_link_codes (UPPER(code))
    WHERE used_at IS NULL;

CREATE INDEX IF NOT EXISTS groupme_link_codes_user_league_idx
    ON groupme_link_codes (league_id, user_id)
    WHERE used_at IS NULL;

ALTER TABLE groupme_link_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON groupme_link_codes FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS groupme_user_links (
    group_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    league_id UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    fantasy_team_id UUID NOT NULL REFERENCES fantasy_teams(id) ON DELETE CASCADE,
    linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (group_id, sender_id)
);

CREATE INDEX IF NOT EXISTS groupme_user_links_league_idx ON groupme_user_links (league_id);

ALTER TABLE groupme_user_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON groupme_user_links FROM anon, authenticated;

ALTER TABLE groupme_outbox DROP CONSTRAINT IF EXISTS groupme_outbox_template_check;

ALTER TABLE groupme_outbox ADD CONSTRAINT groupme_outbox_template_check CHECK (
    template IN (
        'lineup_reminder',
        'lineup_reminder_wed',
        'lineup_reminder_sun',
        'week_scores',
        'test',
        'bot_reply'
    )
);

DROP INDEX IF EXISTS groupme_outbox_dedupe_idx;

CREATE UNIQUE INDEX groupme_outbox_dedupe_idx
    ON groupme_outbox (league_id, template, (payload->>'week'))
    WHERE template IN (
        'lineup_reminder',
        'lineup_reminder_wed',
        'lineup_reminder_sun',
        'week_scores'
    );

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
          AND NULLIF(BTRIM(c.bot_name), '') IS NOT NULL
    );
$$;

CREATE OR REPLACE FUNCTION _groupme_missing_managers_list(
    p_league_id UUID,
    p_week INTEGER
)
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT STRING_AGG(sub.display_name, ', ' ORDER BY sub.display_name)
    FROM (
        SELECT DISTINCT _manager_display_name(ft.manager_user_id, ft.team_name) AS display_name
        FROM fantasy_teams ft
        JOIN weeks w ON w.league_id = p_league_id AND w.week_number = p_week AND NOT w.is_locked
        LEFT JOIN user_profiles up ON up.user_id = ft.manager_user_id
        WHERE ft.league_id = p_league_id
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
$$;

CREATE OR REPLACE FUNCTION enqueue_groupme_lineup_reminder_template(
    p_week INTEGER,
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
    start_text TEXT;
BEGIN
    IF p_template NOT IN ('lineup_reminder_wed', 'lineup_reminder_sun', 'lineup_reminder') THEN
        RAISE EXCEPTION 'invalid lineup reminder template';
    END IF;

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
        missing_names := _groupme_missing_managers_list(r.league_id, p_week);

        IF missing_names IS NULL OR missing_names = '' THEN
            CONTINUE;
        END IF;

        IF EXISTS (
            SELECT 1 FROM groupme_outbox g
            WHERE g.league_id = r.league_id
              AND g.template = p_template
              AND g.payload->>'week' = p_week::TEXT
        ) THEN
            CONTINUE;
        END IF;

        start_text := _build_league_start_counts_text(r.league_id);

        INSERT INTO groupme_outbox (league_id, template, payload)
        VALUES (
            r.league_id,
            p_template,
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

REVOKE EXECUTE ON FUNCTION enqueue_groupme_lineup_reminder_template(INTEGER, INTEGER, TEXT)
    FROM PUBLIC, anon, authenticated;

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
            'bot_name', NULL,
            'has_token', FALSE
        );
    END IF;

    RETURN jsonb_build_object(
        'enabled', cfg.enabled,
        'group_id', cfg.group_id,
        'bot_id', cfg.bot_id,
        'bot_name', cfg.bot_name,
        'has_token', NULLIF(BTRIM(cfg.bot_token), '') IS NOT NULL
    );
END;
$$;

COMMENT ON FUNCTION enqueue_groupme_lineup_reminder_template IS
    'Server-only: one GroupMe lineup reminder per enabled league/week/template when managers lack saved lineups.';