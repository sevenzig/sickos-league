## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none
audit-ids: SEC-15

## Requirement

`GET /api/auth/me` and JWT attachment must reflect **current** `auth.users.is_platform_admin` from the database, not only the claim baked into an old token, so revoked admins lose admin UI and any server path that relied on JWT admin flag.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| Bearer JWT | valid `sub` | On `/me` and `attachUser`: load `is_platform_admin` from DB once per request **or** refresh claim at login only — **chosen:** refresh on `attachUser` and `/me` from DB for admin flag only (email/sub still from JWT until expiry) | User deleted → 401 on `/me` as today |

## Outputs

| Output | Normal | Error |
|---|---|---|
| `req.isPlatformAdmin` | DB value when user row exists | false if user missing |
| `ApiUser.is_platform_admin` in `/me` | DB value | — |
| JWT payload on new logins | Still includes claim for offline scripts | — |

## Invariants

- Platform RPCs still enforce `auth.is_platform_admin()` in SQL (primary control).
- No new HTTP routes require `requirePlatformAdmin` unless wiring admin import through API later.

## Boundaries

- Do not change 30d JWT TTL.
- Client `AdminRoute` continues to use `/me` user object — no SPA change if `/me` is accurate.

## Acceptance Criteria

- **AC1:** Given user logged in with admin JWT, when DB sets `is_platform_admin=false`, then next `/api/auth/me` returns `false` without re-login. *Check:* integration test.*
- **AC2:** Given non-admin, when `platform_finalize_week` RPC, then SQL still rejects. *Check:* existing pentest/verify.*
- **AC3:** Performance: one extra SELECT per authenticated request — acceptable; optional cache **not** in v1. *Check:* review.*
- **AC4:** `verify.sh --strict` green. *Check:* verify.*

## Risks

- **Extra DB query** per request — single indexed PK lookup on `auth.users`.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| `/api/auth/me` | Bearer | DB admin flag | — |

Revoked admin must not see admin chrome after refresh.

## Efficiency Note

+1 `SELECT is_platform_admin FROM auth.users WHERE id=$1` per authed request; consider future cache with short TTL if needed.

## Approval
status: approved