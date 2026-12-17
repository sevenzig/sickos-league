-- After a lineup save on a locked week, persist fantasy H2H scores from game_stats
-- without requiring platform admin to re-run finalize_week_scores.

CREATE OR REPLACE FUNCTION _rescore_matchups_for_fantasy_team(
    p_fantasy_team_id UUID,
    p_week INTEGER,
    p_season INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    m RECORD;
    s1 NUMERIC;
    s2 NUMERIC;
BEGIN
    FOR m IN
        SELECT lm.id, lm.fantasy_team1_id, lm.fantasy_team2_id
        FROM league_matchups lm
        JOIN fantasy_teams ft ON ft.id = p_fantasy_team_id
        JOIN weeks w
            ON w.league_id = ft.league_id
           AND w.week_number = lm.week
           AND w.is_locked
        JOIN leagues l ON l.id = ft.league_id AND l.season = p_season
        WHERE lm.week = p_week
          AND lm.league_id = ft.league_id
          AND (
              lm.fantasy_team1_id = p_fantasy_team_id
              OR lm.fantasy_team2_id = p_fantasy_team_id
          )
    LOOP
        s1 := compute_lineup_score(m.fantasy_team1_id, p_week, p_season);
        s2 := compute_lineup_score(m.fantasy_team2_id, p_week, p_season);

        IF s1 IS NOT NULL AND s2 IS NOT NULL THEN
            UPDATE league_matchups
            SET team1_score = s1,
                team2_score = s2,
                is_complete = TRUE
            WHERE id = m.id;
        ELSE
            UPDATE league_matchups
            SET team1_score = NULL,
                team2_score = NULL,
                is_complete = FALSE
            WHERE id = m.id;
        END IF;
    END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION _rescore_matchups_for_fantasy_team(UUID, INTEGER, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION _rescore_matchups_for_fantasy_team(UUID, INTEGER, INTEGER) FROM authenticated;

COMMENT ON FUNCTION _rescore_matchups_for_fantasy_team IS
    'Internal: recompute league_matchups scores for H2Hs involving one fantasy team on a locked week; uses compute_lineup_score gates.';

CREATE OR REPLACE FUNCTION trg_fantasy_lineups_after_save_rescore()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    lid UUID;
    week_locked BOOLEAN;
    season INTEGER;
    rs_weeks INTEGER;
BEGIN
    SELECT ft.league_id INTO lid
    FROM fantasy_teams ft
    WHERE ft.id = NEW.fantasy_team_id;

    IF lid IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT
        COALESCE(w.is_locked, FALSE),
        l.season,
        l.regular_season_weeks
    INTO week_locked, season, rs_weeks
    FROM leagues l
    LEFT JOIN weeks w
        ON w.league_id = l.id
       AND w.week_number = NEW.week
    WHERE l.id = lid;

    IF NOT week_locked OR season IS NULL THEN
        RETURN NEW;
    END IF;

    PERFORM _rescore_matchups_for_fantasy_team(NEW.fantasy_team_id, NEW.week, season);

    IF NEW.week >= rs_weeks THEN
        PERFORM _advance_playoffs(lid);
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS fantasy_lineups_rescore_after_save ON fantasy_lineups;

CREATE TRIGGER fantasy_lineups_rescore_after_save
    AFTER INSERT OR UPDATE OF active_nfl_teams ON fantasy_lineups
    FOR EACH ROW
    EXECUTE FUNCTION trg_fantasy_lineups_after_save_rescore();

COMMENT ON TRIGGER fantasy_lineups_rescore_after_save ON fantasy_lineups IS
    'When starters change on a week-locked lineup, persist matchup scores from game_stats (no platform re-finalize).';