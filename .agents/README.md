# .agents

A portable workflow for adding, editing, and auditing code with an AI agent, while keeping the project working and keeping records.

Copy this folder into any repo, edit `.agents/config` (and empty `.agents/verify-baseline`), run `.agents/scripts/install.sh`, and Claude Code and Cursor both find the skills and the gates are active.

## Use it

New here? Read `USAGE.md` (one page). This file is the full reference.

You talk to four entry skills. They call the step skills for you.

| Say | Does | Writes code? |
|---|---|---|
| `add` | New feature. Idea or request → spec → build → review → verify → commit → handoff | yes |
| `edit` | Change or fix existing behavior. Same chain | yes |
| `audit` | Read-only review of a path or the whole repo. Files findings as ideas | no |
| `ideas` | Capture, shape, and rank ideas. Promote one to `add` | no |

Step skills (callable alone): `orient`, `spec`, `build`, `review`, `verify`, `commit`, `handoff`, `resume`.

## Tiers

The entry skill proposes a tier. You confirm it. Any path in `RISK_PATHS` forces `high-risk`.

| Tier | Use for | Chain |
|---|---|---|
| `small` | One file, no contract change, no risk path | orient (read map) → build → verify → commit. Brief only. |
| `standard` | Most work | orient → spec → build → review → verify → commit → handoff |
| `high-risk` | Auth, uploads, database schema, deploy, secrets, anything on `RISK_PATHS` | `standard` + threat model in the spec + you approve the spec before build |

## Layout

```
.agents/
  README.md  principles.md  config
  skills/<name>/SKILL.md      12 skills; folder name = skill name = command
  verify-baseline             checks already red before adoption (user-owned)
  scripts/                    install.sh, verify.sh, pre-commit, gate-lib.sh
  hooks/                      claude-edit-gate
  records/
    codebase-map.md
    ideas/<slug>.md           one file per idea
    tasks/<yyyymmdd-slug>/    one folder per task
    archive/                  retired logs
```

## Task folder

Every `add` and `edit` creates `{RECORDS}/tasks/<yyyymmdd>-<slug>/`. No global "active session" pointer: each skill is told its task, or it lists open tasks (no `handoff.md` yet) and asks you.

| File | Written by | Read by |
|---|---|---|
| `task.md` | `add` / `edit` | every step skill, the gates |
| `spec.md` | `spec` | `build`, `review`, `handoff` |
| `findings.md` | `build` (understand phase) | `review`, `handoff` |
| `brief.md` | `build` | `review`, `commit`, `handoff`, `orient` |
| `review.md` | `review` | `commit`, `handoff`, the git gate |
| `handoff.md` | `handoff` | `resume` |

`task.md` starts with these lines (the gates read them):

```
title: <one line>
tier: small | standard | high-risk
status: open | building | reviewed | committed | done
idea: <ideas/slug.md or none>
spec-approved: yes | no
```

Other shared files: `{MAP}` (written by `orient`), `{GLOSSARY}`, `{ADR_DIR}/*` (read by `spec` and `review`), `{RECORDS}/ideas/*`.

## Gates

1. **Edit gate** (`hooks/claude-edit-gate`, Claude Code only; Cursor follows it as advice). No edit under `APP_PATHS` unless an open task exists and it has `spec-approved: yes` or `tier: small`.
2. **Commit gate** (`scripts/pre-commit`, installed as the git hook, so it covers every tool). A commit that stages files under `APP_PATHS` needs an open task whose `review.md` says `Verdict: PASS`, `Verify: green`, `Cleared for commit: yes` (small tier: `brief.md` says `Verify: green`). The hook re-runs `verify.sh`, so records cannot go stale.
3. **CI** (`.github/workflows/ci.yml`) runs `scripts/verify.sh` plus a gitleaks job.

"Open task" = the newest task folder whose `task.md` status is not `done` or `committed`.

**Baseline.** `verify-baseline` lists checks that were already failing when the workflow was adopted. The gates block only new problems. The user owns that file; it shrinks as ideas ship.

**Override.** `AGENTS_SKIP_GATE=1 git commit …` skips the commit gate and appends a line to `{RECORDS}/overrides.log`. Use it for emergencies only; an agent never sets it on its own.

**Install.** `.agents/scripts/install.sh` links skills into `.claude/skills` and `.cursor/skills`, installs the git hook, and writes `.claude/settings.json` (edit gate). Re-run after cloning or copying `.agents/` into a repo. `--check` reports without changing anything.

## Reading order for an agent

1. `AGENTS.md` (repo root) → this file → `principles.md` → `config`.
2. The skill for the command you were given.
3. `{MAP}`, `{GLOSSARY}`, `{ADR_DIR}` as the skill says.

## Changing this system

- Change an artifact's fields → change every skill that reads it in the same commit.
- A new skill needs a `## Wiring` section: reads, writes, triggers.
- A new gate must name the exact file or state it checks.
- Keep this README true. A wrong README is worse than none.
