title: Resolve npm audit high findings (multer, body-parser, react-router)
status: shipped
task: tasks/20251216-sec-npm-audit-deps
kind: audit-finding
source: audit 20251216-security
severity: high
risk-paths: server/package.json, package.json, server/src/photos.ts
created: 2026-12-16

## Why

`npm audit --omit=dev` on the server reports high severity on `multer` (profile/team photo uploads) and `body-parser`. Root SPA reports high on `@remix-run/router` / `react-router-dom`. These are known CVE/advisory paths (DoS, open redirect / XSS).

## What done looks like

- `npm audit` in root and `server/` reports no high/critical for production dependency trees (or documented exceptions with compensating controls).
- Photo upload still works at 1MB limit after multer upgrade.
- Optional: add `VERIFY audit :: npm audit ...` to `.agents/config` when clean.

## Open questions

- Does `npm audit fix` require major react-router upgrades that need regression on deep links?

## Notes

Server audit run 2026-12-16: multer, body-parser, ip-address (transitive). Client: GHSA-2w69-qvjg-hvjx, GHSA-2j2x-hqr9-3h42.