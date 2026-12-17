# Audit — git publish boundary (what to push vs .gitignore)

date: 2026-12-16  
scope: repository files and folders — GitHub push vs ignore / untrack  
map-ref: `.agents/records/codebase-map.md` (ignored locally; not re-derived)

## Summary

The repo has **518 tracked files**. Build artifacts and `node_modules` are already ignored correctly. The largest hygiene problems are **(1)** production env files (`.env`, `server/.env`) are not gitignored, **(2)** **~22–43 MB** of **gitleaks ELF binaries** are committed (including a full duplicate `.agents/qbrankings/` tree with zero references), and **(3)** policy is undocumented for `scoring/` CSVs vs local-only data dirs.

**Verify (`sh .agents/scripts/verify.sh --strict`):** green — `groupme-policy` PASS, `groupme-mention` PASS, `groupme-e2e` PASS (3/3).  
**Note:** `scripts/verify.sh` does not exist; verify lives at `.agents/scripts/verify.sh`.

## Recommended publish policy

### Push to GitHub (source of truth)

| Area | Rationale |
|------|-----------|
| `src/`, `server/src/` | Application code |
| `db/migrations/` (including `backup/`) | Schema, RLS, RPCs; backup folder is historical reference |
| `deploy/`, `docker-compose*.yml`, `Dockerfile*`, `.dockerignore` | Deploy and local stack |
| `docs/` | Ops, setup, security matrix |
| `scripts/` (verify, seed examples, SQL helpers) | CI/ops contracts; `scripts/data/*.example.json` is the right pattern |
| `public/` | Static assets and PWA shell |
| Root + `server/` `package.json`, lockfiles | Reproducible installs |
| `.env.example`, `server/.env.example` | Documented placeholders only (dev secrets, no prod values) |
| `scoring/2026/*.csv` | Referenced in `docs/ops.md` as the canonical week upload source for platform admin import |
| `design-test/*.html` | Referenced in task specs and ideas as design fixtures |
| `AGENTS.md`, `CLAUDE.md`, `.agents/` (skills, scripts, `config`, `records/`) | Agent workflow and audit trail |
| `.cursor/rules/`, `.cursor/skills/` (symlinks into `.agents/`) | Cursor parity with `.agents/` |
| `.claude/` | Claude Code project settings and skill symlinks |

### Keep local only — add or extend `.gitignore`

| Path / pattern | Rationale |
|----------------|-----------|
| `.env`, `server/.env` | Real secrets; currently **not** ignored (only `*.local` is) |
| `!.env.example`, `!server/.env.example` | Keep examples trackable after blanket `.env` ignore |
| `.agents/tools/gitleaks` | Installed by `.agents/scripts/ensure-gitleaks.sh` (pinned 8.30.1); should not be a blob in git |
| `.agents/qbrankings/` | Full duplicate agent bundle + second gitleaks binary; **no** repo references |
| `node_modules/`, `dist/`, `dist-ssr/` | Already ignored |
| `starting-data/`, `backups/`, `weekly-scoring-data/` | Already ignored — local dumps |
| `graphify-out/` | Already ignored |
| `*.log`, editor junk | Already ignored (`.cursor/debug-*.log` covered by `*.log`) |
| Optional: `coverage/`, `.turbo/`, `*.tsbuildinfo` | Add if those tools are introduced |

### Never push (runtime / host)

- Docker volume data (`pgdata`, `photos` mounts)
- Any file containing live `JWT_SECRET`, `RESEND_API_KEY`, `GROUPME_ENCRYPTION_KEY`, GroupMe bot tokens, or DB passwords
- Cloned `node_modules` or production `dist/` trees

## Findings

### High

| id | severity | location | mechanism | evidence | fix direction |
|----|----------|----------|-----------|----------|---------------|
| GIT-01 | high | `.gitignore` | Only `*.local` is ignored for env files. A `server/.env` or root `.env` created from `.env.example` can be `git add`’d and pushed with `JWT_SECRET`, DB URLs, and API keys. | `git check-ignore -v .env server/.env` → no match; `git check-ignore -v .env.local` → `*.local` | Add `.env` and `server/.env` (or `.env*` with `!.env.example` exceptions). Run pre-commit or VERIFY `gitleaks` before first push after. |
| GIT-02 | high | `.agents/tools/gitleaks`, `.agents/qbrankings/tools/gitleaks` | Two **21 MB** static gitleaks binaries are tracked. Bloats clone/CI; duplicates install path documented in `ensure-gitleaks.sh`. | `file .agents/tools/gitleaks` → ELF 64-bit; `du -sh .agents/tools/gitleaks .agents/qbrankings` → 21M / 22M; largest git blob ~21.9 MB | `git rm --cached` binaries; gitignore `.agents/tools/gitleaks`; remove `.agents/qbrankings/` from tracking; document `sh .agents/scripts/install.sh` or ensure-gitleaks on clone. History rewrite optional (BFG/filter-repo) to shrink pack. |

### Medium

| id | severity | location | mechanism | evidence | fix direction |
|----|----------|----------|-----------|----------|---------------|
| GIT-03 | medium | `.agents/qbrankings/` | Entire parallel copy of agent tooling (skills, scripts, **second** gitleaks) is tracked with no imports or docs referencing `qbrankings`. | `git ls-files .agents/qbrankings` → many paths; repo `grep qbrankings` → no matches | Delete from tree or stop tracking; keep single `.agents/` root. |
| GIT-04 | medium | `.dockerignore` | Docker build context ignores only `.env.local`, not `.env` / `server/.env`. Accidental COPY in a future Dockerfile layer could bake secrets into images. | `.dockerignore` lines 1–4 | Mirror gitignore env rules in `.dockerignore`. |
| GIT-05 | medium | `.gitignore` root agent filenames | Entries like `codebase-map.md` match **any** directory, but the live file is `.agents/records/codebase-map.md` (correctly ignored). Root-level handoff filenames are not under `.agents/records/`. | `.gitignore` 17–22; `git check-ignore -v .agents/records/codebase-map.md` → match | Prefer `.agents/records/codebase-map.md` and task-local `handoff.md` under ignored task dirs, or prefix `.agents/records/` for scratch artifacts. |

### Low

| id | severity | location | mechanism | evidence | fix direction |
|----|----------|----------|-----------|----------|---------------|
| GIT-06 | low | git history | `starting-data/scoring_system_Bad_qb.jpg` remains in object DB though `starting-data/` is gitignored now. | `git rev-list --objects --all` top blobs include `starting-data/...jpg` | Optional history purge if repo is public and image is sensitive; otherwise leave and rely on ignore going forward. |
| GIT-07 | low | `README.md` | README still describes localStorage-only PWA; repo is full-stack Docker + API. Misleading for contributors cloning from GitHub, not a leak. | README “localStorage for data persistence” vs `docker-compose.yml` | Update README in a separate docs task. |

### Unconfirmed

| id | note |
|----|------|
| GIT-U1 | Whether `scoring/2026/*.csv` should stay public if the repo becomes **public** — data is league stats, not credentials; ops currently depend on repo copies (`docs/ops.md`). |

## What was not checked

- `gitleaks` secret scan on full history (VERIFY line commented in `.agents/config`).
- GitHub repo visibility (public vs private) and branch protection.
- Whether Origin/GitHub has LFS or size limits triggered on push.
- Contents of the 1 local commit ahead of `origin/main` (working tree clean; not diffed against remote).
- Wiki bridge (`~/wiki/...`) — paths missing on this machine.

## Positive state (already correct)

- `node_modules`, `dist`, `server/node_modules`, `server/dist` ignored (`git check-ignore`).
- `server/.env.example` and root `.env.example` contain only dev placeholders.
- `starting-data/`, `backups/`, `weekly-scoring-data/` ignored before data lands on disk.
- No tracked `.env`, `.pem`, or `.key` files in index (`git ls-files` spot-check).