title: GroupMe test POST lacks per-league rate limit
status: dropped
kind: audit-finding
source: audit 20251216-groupme-integration
severity: medium
risk-paths: server/src/leagueGroupme.ts
task: tasks/20251216-groupme-audit-remediation
created: 2026-12-16

## Notes

**Dropped:** `groupmeTestLimiter` / `groupmeConfigLimiter` per league id.