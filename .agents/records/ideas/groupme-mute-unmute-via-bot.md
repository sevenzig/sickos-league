title: GroupMe link mute and unmute for matchup reminders pref
status: shaped
kind: feature
source: user
risk-paths: server/src/groupme.ts, user_profiles.email_preferences
task:
created: 2026-12-16

## Why

Managers may want to opt out of being named in reminder messages without opening the app. Same `matchup_reminders` pref drives email and GroupMe missing lists today.

## What done looks like

Linked user sends `bq mute` or `bq unmute`; server updates `user_profiles.email_preferences.matchup_reminders` for their account; bot confirms. User still receives personal command replies unless a separate pref is added later.

## Open questions

1. Should mute also block all bot DMs-style personal commands? **Recommend:** no — mute only affects inclusion in league reminder missing lists (and email).

## Notes

- Suggested in explore thread 2026-12-16; deferred.