title: Best way to build GroupMe chat links (APP_BASE_URL vs league key)
status: ready
task: tasks/20251216-public-league-url-helper
kind: question
source: user
risk-paths: server/src/groupme.ts, server/src/groupmeCommands.ts, server/src/email.ts, docs/ops.md, deploy
task:
created: 2026-12-16

## Why

GroupMe messages need absolute URLs for lineups/standings. Today the server uses one env var `APP_BASE_URL` plus `/leagues/{uuid}/…`. There is no per-league “league key” that replaces the site origin. The user asked whether a league key could stand in for `APP_BASE_URL` (it cannot for the hostname) and what the best operational/model approach is.

## What done looks like

1. Server module builds `{APP_BASE_URL}/leagues/{8-char}/lineups` (and draft/standings) from full UUID or short id.
2. GroupMe outbox templates and bot command copy use the helper; email draft/lineup links use the same.
3. Invite emails still use `{APP_BASE_URL}/invite/{code}`.
4. `docs/ops.md` documents single `APP_BASE_URL` for deploy.

## Open questions

1. **How many public origins?** One production app URL for everyone, or multiple deployments/domains sharing one DB?
   - **Recommend:** one global `APP_BASE_URL` unless you truly have multi-domain; then per-league override (Q4).

2. **Path shape in chat:** Full UUID vs 8-character league prefix in `/leagues/{id}/lineups`?
   - **Recommend:** always emit **short prefix** in server-built links (already supported by routes/`resolveLeagueUuid`); shorter, same auth.

3. **Use join invite code (`/invite/{CODE}`) in reminders?**
   - **Recommend:** **no** for lineup nudges — invite is for joining, not deep-linking logged-in managers; keeps join codes out of group chat.

4. **Per-league `public_base_url` on `league_groupme_config`?**
   - **Recommend:** **defer** unless multi-domain; adds commissioner confusion. Single env is the default story in ops.md.

5. **Reduce URL reliance in GroupMe:** Rely on `@bot lineup` / app link codes only?
   - **Recommend:** keep **one** lineup URL in automated posts for managers who never linked the bot; bot commands stay for linked users (already shipped).

## Notes

**Current state (code)**

- `APP_BASE_URL` in `server/src/groupme.ts`, `groupmeCommands.ts`, `email.ts` — global, default `http://localhost:5173`.
- League identity in paths: full UUID in outbox payload today; app accepts UUID or 8-char prefix.
- **Join code** = `leagues.join_code` → `/invite/{CODE}` (join only).
- **GroupMe link code** = `groupme_link_codes` → `@bot link` (account binding, not navigation).

**Options compared**

| Approach | Pros | Cons |
|----------|------|------|
| **A. Global `APP_BASE_URL` + short league id in path** | One deploy knob; matches email; works in cron/outbox | Must set correctly in prod |
| **B. Join code in link** (`/invite/X` → lineups) | Shorter token | Wrong semantics; exposes join; extra redirect logic |
| **C. Per-league base URL in Admin** | Multi-domain leagues | Two config surfaces; easy misconfiguration |
| **D. Derive base from browser on save** | No env? | Cron/outbox have no request; useless for reminders |
| **E. No URLs; bot-only** | No `APP_BASE_URL` in chat | Bad UX for unlinked managers |

**Recommendation (best default)**

- **Operational:** Set **`APP_BASE_URL`** to the canonical HTTPS app origin (same as users bookmark). Not replaceable by a league key — only the **path** is league-specific.
- **Product tweak (small `edit`):** Centralize `buildPublicLeagueUrl(leagueId, path)` on the server → `` `${APP_BASE_URL}/leagues/${shortId(leagueId)}/${path}` `` and use it in GroupMe + email lineup links for consistency.
- **Do not** conflate join code or GroupMe link code with `APP_BASE_URL`.

**Duplicates**

- Overlaps `groupme-bot-lineup-reminders-stats-scores` (lineup URL in reminders) — this idea is **URL strategy only**, not new GroupMe behavior.
- `groupme-interactive-bot-link-and-commands` — complementary (link codes for commands).

**Tier guess when promoted:** `small` — helper + replace hardcoded URLs in server templates; ops doc one-liner.