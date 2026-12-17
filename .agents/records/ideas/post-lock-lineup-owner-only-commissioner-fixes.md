title: Document or change who may edit lineups after week lock
status: shaped
kind: audit-finding
source: audit 20261217-csv-lineup-scoring-contract
severity: medium
risk-paths: db/migrations (set_fantasy_lineup), src/pages/LeagueLineups.tsx
task:
created: 2026-12-17

## Why
Audit SC-03: set_fantasy_lineup rejects non-owners on locked weeks; “manager lineup changes” after CSV/finalize require commissioner (owner) saves for auto-rescore to run.

## What done looks like
- Ops/League Admin states post-close corrections are commissioner-only; OR product allows manager edits with auto-rescore if that is intended.

## Open questions
- Should managers ever fix their own lineup after platform week close?

## Notes
Not a CSV re-upload issue.