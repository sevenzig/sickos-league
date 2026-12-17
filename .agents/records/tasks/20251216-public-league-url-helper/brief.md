## Intent
Centralize `buildPublicLeagueUrl` with 8-char league segment in GroupMe + email league links (idea: groupme-chat-links-without-per-league-domain).

## Changes Made
- `server/src/publicAppUrl.ts` — `getAppBaseUrl`, `publicLeagueIdSegment`, `buildPublicLeagueUrl`.
- `server/src/groupme.ts`, `groupmeCommands.ts`, `email.ts` — use helper for league paths; invite still `getAppBaseUrl()/invite/…`.

## Verify
Verify: green
`server/npm run build` passes.

## Status
resolved