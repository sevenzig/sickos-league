---
name: ideas
description: Capture, shape, rank, and promote ideas as one file each with a status. Use to jot a thought, turn a vague idea into something buildable, review the backlog, or pick the next thing to add or edit. Never writes application code.
---

# Ideas

Keeps the backlog in `{RECORDS}/ideas/<slug>.md`, one file per idea.

## Idea file

```
title: <one line>
status: raw | shaped | ready | shipped | dropped
kind: feature | fix | refactor | audit-finding | question
source: user | audit <report> | task <folder>
severity: <only for audit findings>
risk-paths: <paths from RISK_PATHS this would touch, or none>
task: <task folder, once started>
created: <ISO date>

## Why
## What done looks like      (observable, falsifiable)
## Open questions
## Notes
```

## Status meanings

| Status | Meaning | To move on |
|---|---|---|
| `raw` | Captured as said, nothing checked | Read the map and code it touches; fill Why and Open questions |
| `shaped` | Understood; scope and options written | Answer the open questions with the user; write "done looks like" |
| `ready` | Buildable: scope clear, tier guessed, no open questions | `add` or `edit` takes it |
| `shipped` | Committed through a task | set by `handoff` |
| `dropped` | Rejected | Keep the file with the reason |

## Commands

- **Capture**: write a `raw` file at once, in the user's words. Do not interpret yet.
- **Shape**: read `{MAP}`, `{GLOSSARY}`, relevant ADRs. Fill the sections. Use glossary terms. Ask the user the open questions (one round, numbered, with a recommended answer each). Check for duplicates and conflicts with ADRs or other ideas.
- **Rank**: list `ready` and `shaped` ideas ordered by value, risk, and effort. State the reasoning in one line each. The user decides the order.
- **Promote**: when an idea is `ready`, propose a tier and hand it to `add` or `edit`.
- **Review**: show counts by status; flag `raw` ideas older than 30 days and `ready` ideas that conflict.

Never write application code. Never change an idea from `ready` to `shipped` yourself; `handoff` does that.

## Wiring

- Reads: `{MAP}`, `{GLOSSARY}`, `{ADR_DIR}`, idea files, audit reports.
- Writes: idea files only.
- Feeds: `add`, `edit`. Fed by: `audit`, `handoff`, the user.
