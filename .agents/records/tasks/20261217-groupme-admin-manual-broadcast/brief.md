## Meta
date: 2026-12-17
spec-ref: spec.md

## Intent
AC1–AC3: owner manual GroupMe lineup/scores broadcast from Admin + HTTP.

## Changes Made
- `db/migrations/20251217000006_groupme_manual_broadcast.sql` — payload builders + score week list.
- `server/src/groupmeBroadcast.ts` — immediate send via `renderMessage`.
- `server/src/leagueGroupme.ts` — GET score-weeks, POST broadcast, rate limit.
- `src/pages/LeagueAdmin.tsx` — Send to group UI.
- `src/utils/multiLeagueApi.ts` — client methods.
- `scripts/verify-groupme.mjs` — broadcast AC checks.
- `docs/groupme-bot-operational.md`.

## Verify
Verify: partial (groupme-e2e PASS incl. broadcast; lineup-auto-rescore needs API up)