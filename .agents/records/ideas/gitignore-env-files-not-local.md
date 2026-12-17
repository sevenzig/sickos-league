title: Gitignore real .env files (not only *.local)
status: shipped
kind: audit-finding
source: audit 20251216-git-publish-boundary
severity: high
risk-paths: .gitignore, server/.env.example, .env.example
created: 2026-12-16

## Why

Developers copy `server/.env.example` to `server/.env`. Only `*.local` is ignored today, so a mistaken `git add .` can publish JWT, DB, Resend, and GroupMe secrets.

## What done looks like

- `.gitignore` ignores `.env`, `server/.env`, and any `**/.env` except committed `!.env.example` / `!server/.env.example`.
- Documented in `docs/setup` or README one line: "never commit `.env`".
- Optional: enable `.agents/scripts/gitleaks-detect.sh` in VERIFY or pre-commit.

## Open questions

- Single root `.env` for Vite + monorepo pattern, or only `server/.env`?

## Notes

Evidence: `git check-ignore -v server/.env` returns no rule (2026-12-16 audit).