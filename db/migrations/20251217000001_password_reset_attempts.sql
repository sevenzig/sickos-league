-- Per-user failed password reset attempts (SEC-06).

CREATE TABLE IF NOT EXISTS password_reset_attempts (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS password_reset_attempts_user_time_idx
    ON password_reset_attempts (user_id, attempted_at DESC);

COMMENT ON TABLE password_reset_attempts IS
    'Failed reset-password tries per user; used for lockout within 15-minute windows.';