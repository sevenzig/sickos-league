## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none
audit-ids: SEC-07, SEC-08

## Requirement

Production API CORS must allow only configured app origins; production static/API responses must include baseline security headers without breaking the SPA or Vite dev proxy.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| `APP_BASE_URL` | env URL | Origin(s) derived: scheme+host+port (no path) | If unset in prod, CORS denies all browser cross-origin (same-origin `/api` via Caddy still works) |
| `CORS_ORIGINS` | optional env | Comma-separated extra origins (staging) | — |
| `NODE_ENV` | | `development` → allow `http://localhost:5173` and `APP_BASE_URL` | — |
| Vite proxy | dev | Browser origin localhost:5173 → proxy to API | Dev middleware applies same rules |

## Outputs

| Output | Normal | Error |
|---|---|---|
| `Access-Control-Allow-Origin` | Reflect only if Origin ∈ allowlist; no `*` with Authorization | Preflight 403/disallow for unknown origins |
| Response headers (Caddy and/or API) | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` (or CSP `frame-ancestors 'none'`) | HSTS only on public TLS terminator doc — add to `deploy/Caddyfile` as optional comment block for host Caddy |
| CSP | **Minimal v1:** `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'` (Vite build may need adjustment) OR defer strict CSP to follow-up if build breaks | Document chosen CSP in ops |

## Invariants

- Same-origin production layout: browser hits `https://DOMAIN`, `/api` proxied — CORS often unused in prod; rule still enforced for alternate hosting.
- Bearer auth header flow unchanged.
- GroupMe callback route not subject to browser CORS (no `Origin`).

## Boundaries

- Do not change JWT storage (SEC-12).
- Host-level Caddy on Quasar out of repo except `deploy/Caddyfile` template.

## Acceptance Criteria

- **AC1:** Given `Origin: https://evil.test`, when authenticated fetch from browser to API in production config, then no `Access-Control-Allow-Origin: evil.test`. *Check:* integration test or curl OPTIONS.*
- **AC2:** Given `Origin` = `APP_BASE_URL`, when preflight, then allowed methods/headers include `Authorization`, `Content-Type`. *Check:* curl.*
- **AC3:** Given production web via Caddy, when `GET /`, then response includes `X-Content-Type-Options: nosniff`. *Check:* curl -I.*
- **AC4:** Given `npm run dev` (Vite), when SPA loads and calls `/api`, then app still works. *Check:* manual.*
- **AC5:** `verify.sh --strict` green. *Check:* verify.*

## Risks

- **CSP breaks inline** — mitigate: start with non-CSP headers only if CSP blocks ship; note in review.
- **Wrong APP_BASE_URL** — breaks admin on www; document apex vs www in ops.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| Browser cross-origin XHR | Malicious site | CORS allowlist | Bearer token if stolen elsewhere — CORS limits exfil read |

## Efficiency Note

Allowlist check O(n) on small n origins per request with CORS.

## Approval
status: approved