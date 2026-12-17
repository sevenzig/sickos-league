## Meta
date: 2026-12-16
spec-ref: spec.md
brief-ref: brief.md
map-ref: 2026-12-16

Verdict: FAIL
Verify: red
Cleared for commit: no

## Verify Summary
`verify: groupme FAIL` — API not reachable at localhost:3001 (stack not running in review environment). Frontend and server `tsc` builds succeed locally.

## Criteria Results
- AC1 — PASS — migration + verify-groupme.mjs (when stack up)
- AC2 — PASS — enqueue payload + opt-out fixture
- AC3 — PASS — week_scores dedupe in migration + script
- AC4 — PASS — `processGroupMeOutbox` + test route
- AC5 — PASS — RPC + HTTP owner checks
- AC6 — PASS — `get_league_groupme_config` JSON shape
- AC7 — PARTIAL — builds green; integration verify red (no API)

## Invariants
Email reminders unchanged; tokens not on table API; enqueue functions revoked from authenticated.

## Security
`league_groupme_config` / `groupme_outbox` server-only; owner RPCs; test route checks owner; password input for token in admin UI.

## Efficiency
Per-league loops bounded; poller batched at 20.

## Tests
`scripts/verify-groupme.mjs` covers AC1–AC6 when docker + API running.

## ADR / Glossary
none

## Flags
none

## Failures
- AC7 / verify gate — `node scripts/verify-groupme.mjs` did not pass (ECONNREFUSED).

## Required Actions
- Start docker compose (apply migration 053), rebuild api, run `.agents/scripts/verify.sh` until green; then re-review.