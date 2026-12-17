---
id: 20251217-groupme-start-command
title: GroupMe bot start command + validation fix
status: reviewed
tier: standard
created: 2026-12-17
---

## Summary
Ad-hoc task (no spec/brief). Three commits:
- fa47602 — fix(groupme): validate bot using /v3/bots instead of /v3/groups/:id
- cfb8647 — feat(groupme): add start command to set weekly lineup via bot
- 40f2294 — fix(groupme): tokenize start args with bigram-first matching

## Files Changed
- db/migrations/20251217000002_groupme_set_lineup.sql (new)
- server/src/groupmeTeamResolver.ts (new)
- server/src/groupmeCommands.ts (setLineupReply, buildHelpText)
- server/src/groupmeCallback.ts (start command wiring)
- server/src/groupmeValidate.ts (bug fix)
