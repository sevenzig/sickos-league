# GroupMe bot — operational procedure

This document tells you how to start the BQBL GroupMe bot for a league. Read each step in order. Do not skip a step unless the step says it is optional.

## Terms

**API** — The BQBL server process that runs in Docker or on your host. Port 3001 is the default inside the stack.

**APP_BASE_URL** — The public HTTPS address of the BQBL web app. Example: `https://league.example.com`. The server uses this value to build links in GroupMe messages.

**Bot access token** — The secret string from GroupMe that lets the server post as the bot.

**Callback URL** — The HTTPS address on the API that GroupMe calls when a user sends a message to the bot.

**Commissioner** — The league owner in BQBL. Only the commissioner can configure GroupMe for the league.

**Group id** — The GroupMe identifier for the sickos chat group.

**Bot id** — The GroupMe identifier for the bot in that group.

**Bot name** — The display name of the bot in GroupMe. Users @mention this name to send commands.

**Link code** — A short code from the BQBL Lineups page. A manager uses the code with the `link` command to connect a GroupMe account to a fantasy team.

**Outbox** — Database rows that hold GroupMe messages until the API sends them.

## What the bot does

The bot sends automatic messages to the group. It also replies when a user @mentions the bot with a command.

Automatic messages include these items:

1. Lineup reminders on Wednesday at 09:00 America/New_York.
2. Lineup reminders on Sunday at 09:00 America/New_York.
3. Weekly score summary after the platform admin finalizes scores for a week.

The bot does not replace email. Email lineup reminders still run on Thursday at 10:00 America/New_York.

## What you need before you start

You need all of the following items:

1. The BQBL stack runs and the API answers `GET /api/health` with `ok: true`.
2. Database migrations through `000053` and `000054` are applied. The API runs migrations on boot.
3. You have HTTPS on the internet for the API callback path.
4. You have HTTPS on the internet for the web app (`APP_BASE_URL`).
5. You are the commissioner for the league.

## Part 1 — Start the stack

1. Open a shell on the host that runs BQBL.
2. Go to the sickos-league project directory.
3. Run `docker compose up -d --build`.
4. Wait until the API container is healthy.
5. Open `http://localhost:3001/api/health` on the host, or your public health URL.
6. Confirm the response contains `"ok":true`.

## Part 2 — Set API environment variables

Set these variables on the **api** service. Use `server/.env` or your compose environment block.

| Variable | Required | Action |
|----------|----------|--------|
| `APP_BASE_URL` | Yes | Set to the public HTTPS web app origin. Do not use `localhost` in production. |
| `GROUPME_ENCRYPTION_KEY` | Yes in production | Run `openssl rand -base64 32`. Paste the result into this variable. |
| `GROUPME_DRY_RUN` | Optional | Set to `1` for a test. The API logs messages and does not call GroupMe. Remove `1` when you go live. |
| `GROUPME_SKIP_VALIDATION` | Optional | Set to `1` only in dev when you use fake GroupMe ids. Do not set in production. |
| `GROUPME_CALLBACK_SECRET` | Yes in production | Random string (≥16 chars). Use the same value in the bot callback URL (see Part 3). |
| `GROUPME_POLL_MS` | Optional | Poll interval for the outbox. Default is 30000 ms. |

1. Edit the environment file.
2. Save the file.
3. Restart the API container.

## Part 3 — Expose the callback URL

GroupMe must send HTTPS POST requests to the API.

1. Choose your public API hostname. Example: `https://api.league.example.com`.
2. Generate a callback secret: `openssl rand -hex 24`. Set it as `GROUPME_CALLBACK_SECRET` on the API.
3. Build the callback URL: `https://<api-host>/api/groupme/callback?token=<GROUPME_CALLBACK_SECRET>` (or configure GroupMe to send `Authorization: Bearer <secret>` if your setup supports it).
4. Open your reverse proxy or firewall rules.
5. Route HTTPS traffic for that host to the API on port 3001.
6. Confirm TLS is valid. GroupMe may reject invalid certificates.
7. Redact `token=` query values in access logs.

**Warning:** Do not log full outbound URLs to `api.groupme.com`. The bot access token can appear in the query string of those requests.

## Part 4 — Create the bot in GroupMe

1. Open the sickos GroupMe group in the GroupMe app or web UI.
2. Create a new bot in that group.
3. Copy the **group id**.
4. Copy the **bot id**.
5. Copy the **bot access token**.
6. Copy the **bot name** exactly as GroupMe shows it.
7. Paste the callback URL from Part 3 into the bot **callback URL** field in GroupMe.
8. Save the bot in GroupMe.

## Part 5 — Configure the league in BQBL Admin

1. Sign in to BQBL as the commissioner.
2. Open **League Admin** for the league.
3. Open the **GroupMe** section.
4. Enable GroupMe for the league.
5. Paste the group id.
6. Paste the bot id.
7. Paste the bot name.
8. Paste the bot access token.
9. Click **Save GroupMe**.
10. Click **Send test**.
11. Confirm a test message appears in the GroupMe group. If `GROUPME_DRY_RUN=1`, confirm the message text appears in API logs instead.
12. Optional: use **Send lineup reminder** or **Send week scores** (with week picker) to post the same templates as cron without waiting for the schedule. These sends are immediate and do not block automated Wed/Sun reminders.

The server stores the token in encrypted form when `GROUPME_ENCRYPTION_KEY` is set.

## Part 6 — Link managers for @commands (optional for auto posts)

Automatic reminders and score posts do not require linking.

Managers need a link code for personal commands such as `roster`, `lineup`, and `matchup`.

Anyone in the group can request the NFL schedule (not your fantasy matchup): `@<BotName> nfl` for the league’s current week, or `@<BotName> nfl week N` for a specific week. Games are grouped by kickoff time in Eastern Time.

1. The manager signs in to BQBL.
2. The manager opens **Lineups** for the league.
3. The manager opens the **GroupMe bot** section on that page.
4. The manager generates a link code.
5. In GroupMe the manager sends: `@<BotName> link <CODE>`.
6. The bot confirms the link.
7. The manager can send `@<BotName> help` to see commands.

## Part 7 — Confirm automatic behavior

1. Confirm GroupMe is enabled in Admin for the league.
2. Confirm the draft status for the league is `complete`.
3. Lineup reminders @mention managers who are still missing a saved lineup **and** have linked the bot (`link` command on Lineups). Others stay plain names in the list.
4. On Wednesday or Sunday at 09:00 ET, confirm lineup posts: **Wednesday** — when at least one opted-in manager still lacks a saved lineup, lists **Lineups saved:** and **Still need lineups saved:** plus the lineups link. **Sunday** — same when someone is still missing; when every managed team has a saved lineup, the bot posts *All lineups set for the week. Good Job!* then a bordered *Spergon Out!* You can wait for the cron window or inspect `groupme_outbox` after a test week setup.
5. After a platform admin CSV import and `platform_finalize_week`, confirm one score summary post for that week in the group.

## Part 8 — Verification commands

Run these commands from the project directory on a machine that can reach Docker and the API.

1. Policy check (database only): `node scripts/verify-groupme-policy.mjs`
2. Full integration (needs API up): `node scripts/verify-groupme.mjs`
3. Gate script: `.agents/scripts/verify.sh groupme-policy`

## Troubleshooting

**No test message**

1. Check `GROUPME_DRY_RUN`. Set it to empty for a live test.
2. Check group id, bot id, token, and bot name in Admin.
3. Check API logs for `[groupme]` errors.

**@commands do not work**

1. Confirm the callback URL in GroupMe matches Part 3.
2. Confirm the callback URL is reachable from the public internet.
3. Confirm the user @mentions the exact bot name from Admin.
4. Confirm the manager ran the `link` command when the command needs a linked team.

**Links in chat open the wrong site**

1. Set `APP_BASE_URL` to the correct public HTTPS web origin.
2. Restart the API.

**Token errors after a key change**

1. Re-save the bot access token in League Admin.

**Reminders did not post**

1. Confirm the API ran during the Wednesday or Sunday 09:00 ET window.
2. Confirm at least one manager had no lineup row for that week.
3. Confirm those managers did not set `matchup_reminders` to false in profile email preferences.

## Scheduled jobs (reference)

| Day | Time (America/New_York) | Channel | Action |
|-----|-------------------------|---------|--------|
| Wednesday | 09:00 | GroupMe | Lineup reminder (`lineup_reminder_wed`) |
| Sunday | 09:00 | GroupMe | Lineup reminder (`lineup_reminder_sun`) |
| Thursday | 10:00 | Email | Lineup reminder |
| After CSV finalize | — | GroupMe | Week score summary per enabled league |

The API must stay online for cron jobs, the outbox poller, and callback requests.