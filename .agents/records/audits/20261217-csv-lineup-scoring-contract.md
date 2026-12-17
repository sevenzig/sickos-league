# Audit — CSV upload vs lineup-change scoring

status: complete  
date: 2026-12-17  
scope: Weekly CSV import (`game_stats`), lineup saves, persisted fantasy scores (`league_matchups`), platform finalize  
user contract: **Once the weekly score CSV is uploaded, re-upload must never be required because manager/commissioner lineups change.**

## Summary

The codebase **does not require CSV re-upload** to react to lineup changes: `finalize_week_scores` and `compute_lineup_score` always read existing `game_stats` rows (`db/migrations/20241031000017_week_scoring.sql`). Re-upload only **replaces** `game_stats` for that week (`src/services/csvImporter.ts` lines 116–128); it is not on the lineup-correction path.

What broke the contract in practice is a **second persistence step**: fantasy H2H scores live in `league_matchups` and (before auto-rescore shipped) only updated when platform admin ran `finalize_week_scores` via import’s `platform_finalize_week` or **Finalize Week** on `/admin/import`. That felt like “do import again” because the primary button is **Import CSV & Finalize Week** and the ops panel still tells admins to re-run finalize after lineup fixes.

Auto-rescore (`20251217000005`, partial fix in `20251217000006` uncommitted) targets lineup-only updates without re-upload or platform finalize. Production must **rebuild the API image** so migrations apply; trigger-only `000005` is fragile if `weeks.is_locked` is missing while lineups are finalize-locked.

## Verify (`verify.sh --strict`)

| Check | Result |
|--------|--------|
| groupme-policy | PASS |
| groupme-mention | PASS |
| groupme-e2e | PASS |
| groupme-callback-auth | PASS |
| lineup-auto-rescore | **FAIL** — `ECONNREFUSED` :3001 (API not running) |
| **Overall** | **red** |

## Findings

### SC-01 — `high` — Persisted scores decoupled from lineup saves (deploy + incomplete hardening)

**Mechanism:** CSV write path inserts `game_stats`, then calls `platform_finalize_week` once (`src/services/csvImporter.ts` 144–147). `set_fantasy_lineup` historically updated only `fantasy_lineups` (`20241031000052_owner_bye_short_lineups.sql`). Standings / W-L-T read persisted `league_matchups`, while matchup cards can show **live** sums from `computeMatchupScores` when `is_complete` is false (`src/hooks/useMatchupScores.ts` 77–79) — UI can look “scored” while DB standings stay stale until finalize.

**Evidence:** Idea/task `lineup-edit-rescore-without-platform-refinalize`; migration `20251217000005` on `main` (`db1bda8`); user report “scores did not run”; `20251217000006_lineup_rescore_explicit.sql` **uncommitted** (`git status`); prod SQL ships in API image (`server/Dockerfile` COPY `db`).

**Fix direction:** Ship `000006` (explicit `_maybe_rescore_lineup_week` from `set_fantasy_lineup` + improved lock detection); prod `docker compose -f docker-compose.prod.yml up -d --build api`; confirm `schema_migrations` includes `000005` and `000006`. Existing idea: `ideas/lineup-edit-rescore-without-platform-refinalize.md`.

---

### SC-02 — `medium` — Admin UI and ops copy still prescribe platform finalize after lineup fixes

**Mechanism:** `/admin/import` **Finalize Week** panel says to re-run when “CSV data is already loaded (e.g. after fixing lineups)” (`src/pages/AdminImport.tsx` 314–317). That is correct for **pre-auto-rescore** and for **stats-only** gaps, but it **contradicts** the user contract once auto-rescore is live and reinforces the belief that scoring closure requires another admin import ritual (button label **Import CSV & Finalize Week** compounds this).

**Evidence:** Quoted UI copy; `docs/ops.md` still lists optional **Finalize Week** after commissioner lineup fixes.

**Fix direction:** After `000006` deployed, update AdminImport helper text and ops to: CSV once per week; lineup fixes on locked weeks auto-rescore; **Finalize Week** only when `game_stats` exist but weeks never locked/scored (failed finalize, pre-migration weeks).

---

### SC-03 — `medium` — Post-lock lineup edits are commissioner (owner) only

**Mechanism:** `set_fantasy_lineup` blocks non-owners when `weeks.is_locked` (`20241031000052` lines 59–61). After platform finalize, managers **cannot** self-correct lineups; only the league owner can save on a locked week. Auto-rescore only runs on successful lineup writes.

**Evidence:** SQL guard above; audit scope phrase “manager lineups change” — if managers must edit their own lineups after the week closes, the product blocks it without owner action (not a CSV re-upload issue).

**Fix direction:** Document in ops/League Admin that post-finalize corrections are **commissioner saves**; or product change (delegated post-lock edits) if managers must self-orrect — separate from CSV contract.

---

### SC-04 — `medium` — Contract test red when stack is down

**Mechanism:** `verify-lineup-auto-rescore.mjs` is in `.agents/config` but failed with connection refused in strict verify; no proof in CI that lineup save → persisted score update works without re-upload/finalize.

**Evidence:** `verify.sh --strict` output 2026-12-17.

**Fix direction:** Run verify with docker compose up in CI or document strict verify as requiring local stack; optional: sql-only test via psql in verify script.

---

### SC-05 — `low` — CSV re-import replace-deletes `game_stats` for the week

**Mechanism:** Second upload for the same week deletes all `game_stats` rows then re-inserts (`csvImporter.ts` 116–128). Not required for lineup changes; if an admin re-uploads thinking it is needed, it is destructive but idempotent for stats.

**Fix direction:** Clarify in admin UI that re-upload is for **correcting NFL stats**, not lineups.

---

### SC-06 — `low` — Partial CSV + invalid starters leave matchups incomplete without re-upload

**Mechanism:** `compute_lineup_score` returns NULL if any starter lacks a `game_stats` row (`20241031000017_week_scoring.sql` 54–56). Fixing lineups to valid starters + existing stats completes via auto-rescore; **no re-upload** unless stats themselves are wrong.

**Evidence:** `ideas/admin-finalize-espn-nfl-matchups.md` prod weeks 8–9 example.

**Fix direction:** Use NFL reference panel before import; fix lineups not CSV when stats count is sufficient.

---

## What was not checked

- Production `schema_migrations` / trigger existence on Quasar (no SSH).
- RLS policies on direct `/api/db` writes to `fantasy_lineups` / `game_stats`.
- GroupMe `week_scores` re-post on lineup correction (explicitly out of scope for CSV contract).
- Full `npm audit` and security surface beyond import/lineup RPC path.

## Contract verdict

| Requirement | Code intent | Gap |
|-------------|-------------|-----|
| No CSV re-upload for lineup-only changes | **Met** — rescoring uses existing `game_stats` | Operators may re-upload anyway (UX); not enforced |
| Standings update when lineups change after CSV | **Partial** — needs `000005`+`000006` deployed and owner save on locked week | User-reported failure; `000006` not on `main` |