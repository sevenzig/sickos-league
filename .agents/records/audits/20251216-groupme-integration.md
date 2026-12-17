# Audit — GroupMe integration

date: 2026-12-16  
scope: GroupMe integration + remediations (20251216)  
map-ref: 2026-12-16 incremental

## Summary

Remediation landed in migration `000054`, server crypto/validate routes, policy verify. See task `tasks/20251216-groupme-audit-remediation`.

**Verify:** `groupme-policy` PASS (or SKIP without docker); `groupme-e2e` still needs live stack.

## Remediation status

| id | status |
|---|---|
| GME-1 | **Fixed** — AES-256-GCM via `GROUPME_ENCRYPTION_KEY`; token save on `PUT .../groupme/config` only |
| GME-2 | **Fixed** — missing config leaves `sent_at` null for retry |
| GME-3 | **Mitigated** — ops.md proxy log guidance; token still on query string (GroupMe API) |
| GME-4 | **Fixed** — `sanitizeGroupMeError`; no raw body in console |
| GME-5 | **Fixed** — `verify-groupme-policy.mjs` in gate; e2e optional |
| GME-6 | **Fixed** — single-query `_build_league_start_counts_text` |
| GME-7 | **Fixed** — per-league rate limits on config + test |
| GME-8 | **Fixed** — `resolveLeagueUuid` + 404 |
| GME-9 | **Fixed** — `validateGroupMeBotInGroup` on save (skip with `GROUPME_SKIP_VALIDATION=1`) |
| GME-10 | **Fixed** — unknown template → generic message |
| GME-11 | **Fixed** — codebase-map updated |

## Original findings

(unchanged detail preserved in git history; see pre-remediation report in commit.)