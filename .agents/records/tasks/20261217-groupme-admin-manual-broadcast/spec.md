## Meta
date: 2026-12-17
map-ref: 2026-12-16
adr-refs: none

## Requirement
League owners send immediate GroupMe lineup-reminder or week-scores messages from League Admin using the same rendered copy as cron, without affecting outbox dedupe.

## Inputs
| Input | Valid | Invalid |
|-------|-------|---------|
| `kind` | `lineup_reminder`, `week_scores` | 400 |
| `week` | integer 1–18 for `week_scores` | 400 |
| Caller | league owner, GroupMe enabled + config ready | 403/400 |

## Outputs
- 200 `{ ok: true }` after GroupMe API success (or dry-run)
- 400 with plain message when lineup send not applicable
- GET score-weeks: `{ weeks: number[] }` descending

## Invariants
- Cron enqueue/dedupe unchanged; no outbox row for manual sends.
- `renderMessage` templates unchanged except reuse.
- Test endpoint unchanged.

## Boundaries
- No chat commands; no new templates in outbox CHECK constraint required (immediate send uses existing template names only for rendering).

## Acceptance Criteria
- **AC1:** Owner POST `lineup_reminder` sends wed-style or sun all-set per live state; member 403. *verify-groupme.mjs*
- **AC2:** Owner POST `week_scores` with valid week sends score block; 400 if week has no scores. *verify*
- **AC3:** League Admin shows two buttons + week dropdown when GroupMe enabled.
- **AC4:** `verify.sh` green.

## Risks
- Rate limit abuse — 3/min/league prod.

## Threat Model
Owner-only HTTP; no new public routes; bot token server-side only.

## Approval
status: approved