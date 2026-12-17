## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none
audit-ids: SEC-04, SEC-05

## Requirement

Production dependency trees for the root SPA and the server API must not report **high** or **critical** npm audit findings after upgrade or documented exception.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| Root `package.json` / lockfile | react-router-dom chain | Versions fixing GHSA-2w69-qvjg-hvjx, GHSA-2j2x-hqr9-3h42 | If no fix without breaking, record exception in spec addendum + compensating control |
| Server `server/package.json` | express, multer, body-parser transitive | Patched multer + body-parser per advisory | Photo upload tests still pass |
| Commands | `npm audit --omit=dev --audit-level=high` in `/` and `/server` | Exit 0 or only documented exceptions | — |

## Outputs

| Output | Normal | Error |
|---|---|---|
| Lockfiles | Updated with compatible semver | Rollback if SPA routes break |
| VERIFY (optional) | New line in `.agents/config` if team wants gate | Skipped if tool not installed |

## Invariants

- `computeBqblScore`, API contracts, React route table in `App.tsx` behavior unchanged (URLs still resolve).
- Photo upload: 1MB limit, field name `file`, same URL paths.
- No new runtime dependencies unless required for audit fix.

## Boundaries

- No unrelated package upgrades (lint, devDeps bulk bump).
- Do not change GroupMe or auth in this task.

## Acceptance Criteria

- **AC1:** Given repo root, when `npm audit --omit=dev --audit-level=high`, then zero high/critical (or only listed exceptions with ADR/note). *Check:* command output saved in review.*
- **AC2:** Given `server/`, when same audit command, then zero high/critical on multer/body-parser advisories cited in SEC-04. *Check:* command.*
- **AC3:** Given running API, when `POST /api/photos` with valid JPEG ≤1MB, then 200 and file on disk. *Check:* manual or existing test.*
- **AC4:** Given SPA build `npm run build`, when complete, then success. *Check:* CI/build.*
- **AC5:** Deep links (`/invite/:code`, `/leagues/:id`) still render without router security regression. *Check:* smoke or existing e2e.*
- **AC6:** `verify.sh --strict` green. *Check:* verify.*

## Risks

- **Major router bump** — breaking changes; mitigate: read changelog, test invite and league routes.
- **Multer behavior** — stricter parsing; mitigate: upload test.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| `POST /api/photos` | Authenticated user | Patched multer; existing size/mime rules + SEC-09 separate | User images |

Reduces DoS via crafted multipart without changing authz model.

## Efficiency Note

No hot-path change beyond library internals.

## Approval
status: approved