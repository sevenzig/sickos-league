## Meta

date: 2026-12-16  
spec-ref: none (small tier)  
map-ref: audit 20251216-git-publish-boundary

## Root cause

Publish boundary was never tightened after agent tooling copies: env files relied on `*.local` only; gitleaks and a full `qbrankings` bundle were committed instead of install-on-clone.

## Change

- `.gitignore`: `.env` / `server/.env` with `!.env.example` exceptions; ignore `.agents/tools/gitleaks` and `.agents/qbrankings/`
- `.dockerignore`: same env + artifact rules as git
- `git rm -r --cached .agents/qbrankings`; removed directory from working tree
- `git rm --cached .agents/tools/gitleaks` (binary kept locally for verify/gitleaks)

## Blast radius

Application code unchanged. Clone/CI smaller; fresh clones need `sh .agents/scripts/install.sh` or `ensure-gitleaks.sh` once for secret scans.