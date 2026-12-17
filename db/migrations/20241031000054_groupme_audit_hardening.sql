-- Audit remediations: faster start-count text; RPC save no longer accepts bot token (server HTTP only).

DROP FUNCTION IF EXISTS save_league_groupme_config(UUID, BOOLEAN, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION save_league_groupme_config(
    p_league_id UUID,
    p_enabled BOOLEAN,
    p_group_id TEXT,
    p_bot_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    current_user_id UUID;
    is_owner BOOLEAN;
    has_token BOOLEAN;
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

        SELECT NULLIF(BTRIM(bot_token), '') IS NOT NULL
        INTO has_token
        FROM league_groupme_config
        WHERE league_id = p_league_id;

        IF NOT COALESCE(has_token, FALSE) THEN
            RAISE EXCEPTION 'Save bot token via league admin (server encrypts); token cannot be set through RPC';
        END IF;
    END IF;

    INSERT INTO league_groupme_config (league_id, enabled, group_id, bot_id, updated_at)
    VALUES (
        p_league_id,
        COALESCE(p_enabled, FALSE),
        NULLIF(BTRIM(p_group_id), ''),
        NULLIF(BTRIM(p_bot_id), ''),
        NOW()
    )
    ON CONFLICT (league_id) DO UPDATE SET
        enabled = EXCLUDED.enabled,
        group_id = EXCLUDED.group_id,
        bot_id = EXCLUDED.bot_id,
        updated_at = NOW();

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION save_league_groupme_config(UUID, BOOLEAN, TEXT, TEXT) TO authenticated;

COMMENT ON FUNCTION save_league_groupme_config IS
    'Owner: update GroupMe enabled/group/bot ids. Bot token must be saved via PUT /api/leagues/:id/groupme/config (encrypted at rest).';

CREATE OR REPLACE FUNCTION _build_league_start_counts_text(p_league_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    WITH rs AS (
        SELECT regular_season_weeks AS rs_weeks FROM leagues WHERE id = p_league_id
    ),
    counts AS (
        SELECT
            ft.manager_user_id,
            ft.team_name,
            t.name AS abbr,
            COUNT(*)::INTEGER AS cnt
        FROM fantasy_lineups fl
        JOIN weeks w
          ON w.league_id = p_league_id
         AND w.week_number = fl.week
         AND w.is_locked = TRUE
        JOIN fantasy_teams ft ON ft.id = fl.fantasy_team_id AND ft.league_id = p_league_id
        CROSS JOIN LATERAL unnest(fl.active_nfl_teams) AS starter(nfl_id)
        JOIN teams t ON t.uuid_id = starter.nfl_id
        CROSS JOIN rs
        WHERE fl.week BETWEEN 1 AND rs.rs_weeks
        GROUP BY ft.manager_user_id, ft.team_name, t.name
    ),
    per_manager AS (
        SELECT
            manager_user_id,
            team_name,
            STRING_AGG(abbr || '×' || cnt::TEXT, ', ' ORDER BY cnt DESC, abbr) AS agg
        FROM counts
        GROUP BY manager_user_id, team_name
    )
    SELECT COALESCE(
        STRING_AGG(
            _manager_display_name(manager_user_id, team_name) || ': ' || agg,
            E'\n'
            ORDER BY team_name
        ),
        ''
    )
    FROM per_manager;
$$;