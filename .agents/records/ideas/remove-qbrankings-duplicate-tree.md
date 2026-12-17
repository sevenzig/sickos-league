title: Remove tracked .agents/qbrankings duplicate bundle
status: shipped
kind: audit-finding
source: audit 20251216-git-publish-boundary
severity: medium
risk-paths: .agents/qbrankings/
created: 2026-12-16

## Why

`.agents/qbrankings/` is a full second copy of agent skills, scripts, hooks, verify baseline, and a gitleaks binary. Nothing in the app or docs references `qbrankings`. It increases noise and repo size.

## What done looks like

- Directory deleted from working tree or stopped tracking; only `.agents/` (non-qbrankings) remains canonical.
- No broken symlinks from `.cursor/skills` (those point at `.agents/skills`, not qbrankings).

## Open questions

- Was qbrankings kept intentionally for A/B agent configs?

## Notes

`rg qbrankings` over repo returns zero hits (2026-12-16).