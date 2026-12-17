title: GroupMe bot tokens stored in plaintext in PostgreSQL
status: dropped
kind: audit-finding
source: audit 20251216-groupme-integration
severity: high
risk-paths: db/migrations/, server/src/groupmeCrypto.ts, server/src/leagueGroupme.ts
task: tasks/20251216-groupme-audit-remediation
created: 2026-12-16

## Why

Audit GME-1.

## What done looks like

## Open questions

## Notes

**Dropped:** Addressed — `encryptGroupMeToken` / `GROUPME_ENCRYPTION_KEY`, token writes only via `PUT /api/leagues/:id/groupme/config`.