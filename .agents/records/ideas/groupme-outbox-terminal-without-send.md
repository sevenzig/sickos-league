title: GroupMe outbox marks sent when config missing; blocks weekly dedupe retry
status: dropped
kind: audit-finding
source: audit 20251216-groupme-integration
severity: medium
risk-paths: server/src/groupme.ts
task: tasks/20251216-groupme-audit-remediation
created: 2026-12-16

## Notes

**Dropped:** `sendOne` no longer sets `sent_at` when config missing.