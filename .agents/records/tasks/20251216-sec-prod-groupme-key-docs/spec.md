## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none
audit-ids: SEC-11

## Requirement

Production deploy artifacts must list `GROUPME_ENCRYPTION_KEY` alongside other required API secrets so operators enable GroupMe without unsafe workarounds.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| `GROUPME_ENCRYPTION_KEY` | base64 32-byte | Document generation via `openssl rand -base64 32` | Optional only if league never uses GroupMe — still document |

## Outputs

| Output | Normal | Error |
|---|---|---|
| `docker-compose.prod.yml` | `api.environment` includes `${GROUPME_ENCRYPTION_KEY:-}` with comment that production leagues using GroupMe must set it | — |
| `docs/groupme-bot-operational.md` | Cross-link prod compose | Already Part 2 — align wording |
| `docs/ops.md` or deploy header | Example export line for Quasar deploy | — |

## Invariants

- No change to encryption code behavior.
- Leagues without GroupMe need no key at runtime (only when saving config).

## Boundaries

- Docs/compose only — no application code unless boot warning is one line (optional, prefer docs-only for `small` tier).

## Acceptance Criteria

- **AC1:** Given reader opens `docker-compose.prod.yml`, when searching env block, then `GROUPME_ENCRYPTION_KEY` documented. *Check:* file review.*
- **AC2:** Given `docs/groupme-bot-operational.md` Part 2, when read, then matches compose variable name. *Check:* review.*
- **AC3:** No required code change for tier `small`; if optional boot warn added, must not break API when GroupMe unused. *Check:* review.*

## Risks

- None material (documentation).

## Threat Model

Deploy-time misconfiguration risk only.

## Efficiency Note

N/A

## Approval
status: approved