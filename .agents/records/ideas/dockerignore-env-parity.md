title: Align .dockerignore with env secret ignore rules
status: shipped
kind: audit-finding
source: audit 20251216-git-publish-boundary
severity: medium
risk-paths: .dockerignore, docker-compose.yml, server/Dockerfile
created: 2026-12-16

## Why

`.dockerignore` only excludes `.env.local`. Build context can still include `.env` / `server/.env` if present on disk, risking accidental COPY in future Dockerfile changes.

## What done looks like

- `.dockerignore` lists `.env`, `server/.env`, `.git`, `node_modules`, `dist` (parity with gitignore for secrets and artifacts).
- Quick grep of Dockerfiles confirms no `COPY .env` patterns.

## Open questions

- None.

## Notes

Current `.dockerignore` is four lines (2026-12-16).