title: Strengthen password reset codes and per-account throttling
status: shipped
task: tasks/20251216-sec-password-reset-hardening
kind: audit-finding
source: audit 20251216-security
severity: medium
risk-paths: server/src/auth.ts, server/src/index.ts
created: 2026-12-16

## Why

Reset codes are six digits (~10⁶). IP rate limits (5/15min on forgot+reset) do not cap guesses per user email; a distributed attacker can try codes against one account within the 15-minute TTL.

## What done looks like

- Codes use at least 128 bits of entropy or alphanumeric length ≥12, still emailable.
- Per-user (or per-token-hash) failed-attempt counter with lockout or exponential backoff independent of client IP.
- Existing UX (always-200 forgot response) preserved.

## Open questions

- Keep numeric codes for mobile UX or switch to single-use link tokens only?

## Notes

Evidence: `randomInt(0, 1_000_000)` in forgot-password; `resetLimiter` only in `index.ts`.