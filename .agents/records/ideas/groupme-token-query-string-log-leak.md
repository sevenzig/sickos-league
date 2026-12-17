title: GroupMe access_token on URL query string may leak via HTTP logs
status: dropped
kind: audit-finding
source: audit 20251216-groupme-integration
severity: medium
risk-paths: server/src/groupme.ts
task: tasks/20251216-groupme-audit-remediation
created: 2026-12-16

## Notes

**Dropped:** Mitigated in `docs/ops.md` (proxy log redaction). GroupMe API still requires query param.