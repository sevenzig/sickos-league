## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none
audit-ids: SEC-06

## Requirement

Password reset tokens must resist online guessing within their TTL through higher entropy and per-account attempt limits, while preserving the public “always 200” forgot-password response.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| Forgot identifier | string | email or username (today) | Empty → same generic 200 message |
| Reset token | string | **New:** ≥128 bits entropy (e.g. 32 hex or 12+ alphanumeric from CSPRNG) **or** keep 6-digit only if per-account lockout makes online search infeasible within 15 min | Invalid → same generic 400 as today |
| New password | string | ≥6 chars (today) | 400 |
| Per-user throttle | DB or cache | Max **5 failed** `reset-password` attempts per `user_id` per 15 min window; successful reset clears counter | Lockout → same generic “invalid or expired” message |
| IP limiters | existing | `resetLimiter` 5/15min unchanged on routes | — |

**Decision (default):** Replace 6-digit code with **32-character hex** (or 8 groups formatted for email readability). Email and `reset-password?token=` carry full token. SHA-256 hash stored as today.

## Outputs

| Output | Normal | Error |
|---|---|---|
| `POST /api/auth/forgot-password` | 200 + `FORGOT_MESSAGE`; email contains new token + link | Email failure logged; still 200 |
| `POST /api/auth/reset-password` | JWT + user on success | 400 generic; increment failed-attempt counter on bad token for resolved user if identifiable |
| `password_reset_tokens` | One active unused row per user (today) | — |

## Invariants

- User enumeration resistance on forgot (always 200).
- Token burned on success; prior tokens voided on new forgot (today).
- Reset TTL 15 minutes unchanged unless product asks otherwise.
- `adminPool` for auth writes unchanged.

## Boundaries

- No WebAuthn, no MFA.
- No change to login/signup password rules beyond reset path.
- SPA copy update allowed for “code” → “link” wording on `ResetPassword` page.

## Acceptance Criteria

- **AC1:** Given valid forgot for known user, when email sent, then token has ≥128 bits entropy (inspect generator). *Check:* unit test.*
- **AC2:** Given 6 consecutive wrong tokens for same user within 15 min, when 7th attempt, then 400 generic even if token later correct. *Check:* integration test.*
- **AC3:** Given successful reset, when forgot again, then old token invalid. *Check:* existing behavior test.*
- **AC4:** Given forgot for unknown identifier, when POST, then 200 with same message (no timing leak requirement in v1). *Check:* test.*
- **AC5:** IP rate limit still applied (existing middleware). *Check:* code review.*
- **AC6:** `verify.sh --strict` green. *Check:* verify.*

## Risks

- **UX** — longer token in email; mitigate: clickable link primary, copy button.
- **Email clients wrapping tokens** — use URL encoding in link only.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| `POST /api/auth/forgot-password` | Anonymous | IP rate limit; no user leak | Resets bound to email |
| `POST /api/auth/reset-password` | Anonymous | IP + per-user attempt cap; hashed token | Password |

Attackers must not guess reset token within TTL at scale.

## Efficiency Note

One extra UPDATE on failed reset per attempt; negligible.

## Approval
status: approved