title: verify-groupme requires live Docker API; gate red without stack
status: dropped
kind: audit-finding
source: audit 20251216-groupme-integration
severity: medium
risk-paths: scripts/verify-groupme-policy.mjs
task: tasks/20251216-groupme-audit-remediation
created: 2026-12-16

## Notes

**Dropped:** `verify-groupme-policy.mjs` is the gate; e2e remains `groupme-e2e`.