## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none
audit-ids: SEC-12

## Requirement

Session authentication for the SPA must use an **HttpOnly**, **Secure** (production), **SameSite=Lax** cookie set by the API on login/signup/reset instead of storing the JWT in `localStorage`, so XSS on the app origin cannot read the bearer token.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| Login/signup/reset success | | API `Set-Cookie: bqbl_session=<jwt>; HttpOnly; Path=/; SameSite=Lax` (+ `Secure` when HTTPS) | — |
| API requests | | Cookie sent same-origin via `/api` proxy; `attachUser` reads cookie **or** Bearer during migration window | Missing → anonymous |
| Logout | | New `POST /api/auth/logout` clears cookie | — |
| CSRF | | SameSite=Lax + state-changing POSTs use JSON Content-Type (not simple POST) — document residual risk | Optional CSRF token out of scope v1 |
| Vite dev | | Proxy forwards cookies localhost → API | — |

## Outputs

| Output | Normal | Error |
|---|---|---|
| `apiClient.ts` | Removes `localStorage` token read/write for session | — |
| CORS | Must allow credentials from `APP_BASE_URL` if ever cross-subdomain | SEC-07 task coordination |
| JWT TTL | 30d unchanged | — |

## Invariants

- RLS + JWT claims unchanged.
- Mobile/third-party API clients using Bearer may keep optional `Authorization` header support for scripts (document as supported path).

## Boundaries

- No refresh-token rotation / sliding sessions in v1.
- No change to password rules.

## Acceptance Criteria

- **AC1:** Given XSS payload `localStorage.getItem('auth_token')` after ship, when run in browser, then null / throws (key unused). *Check:* manual + code grep.*
- **AC2:** Given successful login in prod-like HTTPS, when document.cookie in console, then session cookie not visible to JS. *Check:* manual.*
- **AC3:** Given logged-in user, when navigating SPA league pages, then API calls succeed. *Check:* smoke.*
- **AC4:** Given logout, when protected route, then redirect to welcome. *Check:* smoke.*
- **AC5:** `verify.sh --strict` green. *Check:* verify.*

## Risks

- **CSRF** on cookie auth — mitigate: SameSite=Lax, JSON APIs.
- **Cross-subdomain** — if API and SPA on different sites, need shared cookie domain; current prod same host via Caddy preferred.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| SPA session | XSS attacker | HttpOnly cookie | JWT |

XSS must not extract session token from JS.

## Efficiency Note

Cookie parse per request O(1).

## Approval
status: approved

**Note:** Large cross-cutting change; ship after SEC-03 and SEC-07 or in same release with coordinated CORS `credentials`.