-- Missing lineup managers with optional GroupMe user id for @mentions (linked bot users).

CREATE OR REPLACE FUNCTION groupme_lineup_missing_managers_detail(
    p_league_id UUID,
    p_week INTEGER
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'display_name', sub.display_name,
                'mention_user_id', sub.mention_user_id
            )
            ORDER BY sub.display_name
        ),
        '[]'::jsonb
    )
    FROM (
        SELECT DISTINCT
            _manager_display_name(ft.manager_user_id, ft.team_name) AS display_name,
            NULLIF(BTRIM(gul.sender_id), '') AS mention_user_id
        FROM fantasy_teams ft
        JOIN weeks w ON w.league_id = p_league_id AND w.week_number = p_week AND NOT w.is_locked
        LEFT JOIN user_profiles up ON up.user_id = ft.manager_user_id
        LEFT JOIN league_groupme_config cfg ON cfg.league_id = p_league_id
        LEFT JOIN groupme_user_links gul
          ON gul.league_id = p_league_id
         AND gul.user_id = ft.manager_user_id
         AND gul.group_id = cfg.group_id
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

REVOKE EXECUTE ON FUNCTION groupme_lineup_missing_managers_detail(UUID, INTEGER)
    FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION groupme_lineup_missing_managers_detail IS
    'Managers missing saved lineups (opt-in list) with groupme_user_links.sender_id when linked.';