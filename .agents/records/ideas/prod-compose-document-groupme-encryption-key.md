title: Document GROUPME_ENCRYPTION_KEY in production compose and ops
status: shipped
task: tasks/20251216-sec-prod-groupme-key-docs
kind: audit-finding
source: audit 20251216-security
severity: medium
risk-paths: docker-compose.prod.yml, docs/ops.md
created: 2026-12-16

## Why

Production API sets `NODE_ENV=production`, so `encryptGroupMeToken` throws without `GROUPME_ENCRYPTION_KEY`. `docker-compose.prod.yml` lists `JWT_SECRET` and `RESEND_API_KEY` but not GroupMe key, which invites production deploy gaps or ad-hoc `plain:` tokens from non-prod configs.

## What done looks like

- `docker-compose.prod.yml` and ops deploy docs include `GROUPME_ENCRYPTION_KEY` (32-byte base64) alongside other required secrets.
- Boot fails fast with a clear message if GroupMe is enabled but key is missing.

## Open questions

- Should leagues without GroupMe skip the key entirely (already OK) vs. always require key in prod?

## Notes

Evidence: `groupmeCrypto.ts`; prod compose environment block lines 25–34.