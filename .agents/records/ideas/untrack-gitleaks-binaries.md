title: Stop tracking gitleaks binaries; use ensure-gitleaks on clone
status: shipped
kind: audit-finding
source: audit 20251216-git-publish-boundary
severity: high
risk-paths: .agents/tools/gitleaks, .gitignore, .agents/scripts/ensure-gitleaks.sh
created: 2026-12-16

## Why

Two ~21 MB ELF binaries are in git (`.agents/tools/gitleaks` and `.agents/qbrankings/tools/gitleaks`). `ensure-gitleaks.sh` already downloads v8.30.1 when missing. Tracked binaries slow clone/CI and duplicate maintenance.

## What done looks like

- `git rm --cached` both gitleaks paths; add `.agents/tools/gitleaks` to `.gitignore`.
- README or `.agents/README.md` says run `sh .agents/scripts/install.sh` (or verify once) after clone.
- Optional: filter-repo/BFG to remove blobs from history if pack size matters.

## Open questions

- Rewrite history now (branch ahead by 1 commit) vs forward-only?

## Notes

Largest blob in `git rev-list --objects --all` is `.agents/qbrankings/tools/gitleaks` at ~21.9 MB.