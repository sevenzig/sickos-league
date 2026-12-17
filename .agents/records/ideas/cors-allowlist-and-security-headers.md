title: Restrict CORS origins and add security headers on API and static
status: shipped
task: tasks/20251216-sec-cors-security-headers
kind: audit-finding
source: audit 20251216-security
severity: medium
risk-paths: server/src/index.ts, deploy/Caddyfile
created: 2026-12-16

## Why

Default `cors()` reflects arbitrary origins. Combined with bearer tokens in JS-accessible storage, any XSS or malicious origin that obtains a token gets full API read/write from the browser. No CSP, frame ancestors, or HSTS at Caddy/API layers.

## What done looks like

- Production CORS allows only `APP_BASE_URL` (and explicit dev origins locally).
- Caddy or Express sets baseline headers: `X-Content-Type-Options`, `Referrer-Policy`, frame denial, HSTS on production TLS path.
- Vite dev proxy still works with documented origin list.

## Open questions

- Is the SPA ever served from multiple apex domains (www vs apex)?

## Notes

Evidence: `app.use(cors())` in `server/src/index.ts`; bare `Caddyfile` without header directives.