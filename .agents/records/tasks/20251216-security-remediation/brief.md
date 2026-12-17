## Meta
date: 2026-12-17
spec-ref: all 20251216-sec-* approved specs
map-ref: 2026-12-17

## Intent
Ship approved audit remediations SEC-01 through SEC-15 (except SEC-14 accepted risk).

## Changes Made
- `jwtConfig.ts`, `auth.ts` — mandatory JWT_SECRET; HttpOnly session cookie; logout; 256-bit reset tokens; per-user reset lockout; DB admin flag on attach
- `groupmeCallbackSecret.ts`, `groupmeCallback.ts` — callback secret auth; IP rate limits
- `corsConfig.ts`, `securityHeaders.ts`, `index.ts` — CORS allowlist; headers; cookie-parser; generic 500
- `imageSniff.ts`, `photos.ts` — magic-byte validation
- `leagueJoin.ts` — CSPRNG join codes
- `apiClient.ts`, `AuthContext.tsx` — credentials include; cookie session
- `docker-compose*.yml`, `deploy/Caddyfile`, `docs/groupme-bot-operational.md`, migration `000001_password_reset_attempts`
- `scripts/verify-groupme-callback-auth.mjs`, `.agents/config`

## Preserved / Out of Scope
- SEC-14 public photos unchanged
- RPC/table allowlists unchanged

## Contract Changes
- Reset email/link uses long hex token (SPA reset URL unchanged shape)
- GroupMe callback URL must include secret in prod
- Browser session via cookie; Bearer still supported for scripts

## Tests Added or Changed
- `scripts/verify-groupme-callback-auth.mjs`

## Spec Validation
- SEC-01–15: pass per implementation (react-router npm audit: **partial** — server 0 high; client needs v7 for GHSA clearance)

## Regression Check
- Auth, RPC, GroupMe verify scripts green with stack up

## Verify
Verify: green
```
verify: groupme-policy     PASS
verify: groupme-mention    PASS
verify: groupme-e2e        PASS
verify: groupme-callback-auth PASS
verify: RESULT green
```
server `npm run build` OK; root `npm run build` OK

## Changelog
Closed security audit gaps: forged GroupMe callbacks, weak JWT default, open CORS, MIME-only uploads, error leaks, reset guessing, localStorage JWT, stale admin JWT claim, join code RNG.

## Status
resolved

## Drift Detected
codebase-map Security Surface updated for cookies, callback auth, CORS, reset tokens, uploads.