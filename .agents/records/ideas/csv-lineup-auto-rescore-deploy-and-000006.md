title: Ship lineup auto-rescore hardening (000006) and prod API rebuild
status: shaped
kind: audit-finding
source: audit 20261217-csv-lineup-scoring-contract
severity: high
risk-paths: db/migrations/, deploy
task:
created: 2026-12-17

## Why
Audit SC-01: persisted matchup scores stay stale after lineup fixes until platform finalize unless migrations 20251217000005/000006 are applied via API image rebuild; 000006 uncommitted adds explicit set_fantasy_lineup hook.

## What done looks like
- 000006 merged; prod schema_migrations lists 000005 and 000006; commissioner lineup save on locked week updates league_matchups without CSV or Finalize Week; verify-lineup-auto-rescore passes on stack.

## Open questions

## Notes
Duplicates shipped work in ideas/lineup-edit-rescore-without-platform-refinalize.md — treat as deploy + finish 000006.