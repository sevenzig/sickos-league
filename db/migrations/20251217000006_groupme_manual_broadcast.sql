-- Payload builders for owner-initiated GroupMe broadcasts (immediate send, no outbox dedupe).

CREATE OR REPLACE FUNCTION groupme_lineup_reminder_payload_for_league(p_league_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_league_name TEXT;
    v_open_week INTEGER;
    missing_names TEXT;
    saved_names TEXT;
    start_text TEXT;
    all_saved BOOLEAN;
    payload JSONB;
    render_template TEXT;
BEGIN
    IF NOT _groupme_config_ready(p_league_id) THEN
        RAISE EXCEPTION 'GroupMe is not fully configured for this league';
    END IF;

    SELECT name INTO v_league_name FROM leagues WHERE id = p_league_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'League not found';
    END IF;

    SELECT MIN(w.week_number)
    INTO v_open_week
    FROM weeks w
    WHERE w.league_id = p_league_id AND NOT w.is_locked;

    IF v_open_week IS NULL THEN
        RAISE EXCEPTION 'No unlocked week — lineups are not open for reminders';
    END IF;

    missing_names := _groupme_missing_managers_list(p_league_id, v_open_week);
    all_saved := _groupme_all_managed_teams_have_lineups(p_league_id, v_open_week);

    IF missing_names IS NOT NULL AND missing_names <> '' THEN
        saved_names := COALESCE(_groupme_saved_managers_list(p_league_id, v_open_week), '');
        start_text := _build_league_start_counts_text(p_league_id);
        payload := jsonb_build_object(
            'week', v_open_week,
            'league_id', p_league_id,
            'league_name', v_league_name,
            'saved_managers', saved_names,
            'missing_managers', missing_names,
            'start_counts_text', start_text,
            'all_lineups_set', FALSE
        );
        render_template := 'lineup_reminder';
    ELSIF all_saved THEN
        payload := jsonb_build_object(
            'week', v_open_week,
            'league_id', p_league_id,
            'league_name', v_league_name,
            'all_lineups_set', TRUE
        );
        render_template := 'lineup_reminder_sun';
    ELSE
        RAISE EXCEPTION 'No lineup reminder to send: managers still missing lineups but all have matchup reminders disabled';
    END IF;

    RETURN jsonb_build_object('template', render_template, 'payload', payload);
END;
$$;

CREATE OR REPLACE FUNCTION groupme_week_scores_payload_for_league(
    p_league_id UUID,
    p_week INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_league_name TEXT;
    matchups JSONB;
BEGIN
    IF NOT _groupme_config_ready(p_league_id) THEN
        RAISE EXCEPTION 'GroupMe is not fully configured for this league';
    END IF;

    SELECT name INTO v_league_name FROM leagues WHERE id = p_league_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'League not found';
    END IF;

    IF p_week IS NULL OR p_week < 1 OR p_week > 18 THEN
        RAISE EXCEPTION 'Invalid week number';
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
    WHERE lm.league_id = p_league_id
      AND lm.week = p_week
      AND lm.is_complete
      AND lm.team1_score IS NOT NULL
      AND lm.team2_score IS NOT NULL;

    IF matchups IS NULL OR jsonb_array_length(matchups) = 0 THEN
        RAISE EXCEPTION 'No finalized matchup scores for that week';
    END IF;

    RETURN jsonb_build_object(
        'template', 'week_scores',
        'payload', jsonb_build_object(
            'week', p_week,
            'league_id', p_league_id,
            'league_name', v_league_name,
            'matchups', matchups
        )
    );
END;
$$;

CREATE OR REPLACE FUNCTION groupme_score_weeks_for_league(p_league_id UUID)
RETURNS INTEGER[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        array_agg(DISTINCT lm.week ORDER BY lm.week DESC),
        ARRAY[]::INTEGER[]
    )
    FROM league_matchups lm
    WHERE lm.league_id = p_league_id
      AND lm.is_complete
      AND lm.team1_score IS NOT NULL
      AND lm.team2_score IS NOT NULL;
$$;

REVOKE EXECUTE ON FUNCTION groupme_lineup_reminder_payload_for_league(UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION groupme_week_scores_payload_for_league(UUID, INTEGER)
    FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION groupme_score_weeks_for_league(UUID)
    FROM PUBLIC, anon, authenticated;