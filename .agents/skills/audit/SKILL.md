---
name: audit
description: Read-only audit of a path or the whole repo for security, performance, test gaps, dead code, and conflicts with ADRs or the glossary. Runs verify, writes a findings report, and files each actionable finding as a raw idea. Never edits application code.
---

# Audit

Find problems; do not fix them. The output is evidence and ideas, so `edit` and `add` can act under the full gates.

Read `.agents/config`, `.agents/principles.md`, `{MAP}`, `{GLOSSARY}`, `{ADR_DIR}`.

## Scope

The user names a path, a feature, or "all". Default is "all", ordered by `RISK_PATHS` first, then `{MAP} ## Security Surface`, then the files changed most recently (`git log --name-only`). If the map is stale or missing, run `orient` first.

## Process

1. **Verify.** Run `verify.sh --strict` (ignores the baseline). Report every red and skipped check as a finding; link the existing idea if one is named in `.agents/verify-baseline`.
2. **Security.** For each item in scope on the security surface, check:
   - authentication and authorization on the server for every route that changes or reveals data
   - input validation and output encoding at each entry point
   - SQL built from strings, shell calls, path joins, redirects from user input
   - upload handling: type, size, name, destination sandbox
   - cookies, sessions, CORS, security headers, CSRF
   - secrets in code, history, logs, fixtures, `.env.example`, Docker or Compose files
   - dependency risk: `npm audit` result, unpinned or abandoned packages
   - deploy surface: exposed ports, container user, bind mounts, backup handling
3. **Performance.** N+1 queries, unbounded lists, missing indexes for filtered columns, work on the request path that can be cached or queued, large payloads, image handling.
4. **Tests.** Which entry points and contracts have no test? Which tests only cover pure helpers while the real risk is in how they are called?
5. **Dead and duplicate code.** Verify unused before reporting it.
6. **Domain.** Code that contradicts an ADR or misuses a glossary term.
7. **Structure.** Shallow modules, leaky seams, logic split across many callers (use the `codebase-design` and `improve-codebase-architecture` vocabulary if available).

## Findings

Each finding has: id, severity (`critical`, `high`, `medium`, `low`), file and line, the mechanism in cause-and-effect words, evidence (a command output or quoted lines), and the smallest fix direction. If you cannot show evidence, mark it `unconfirmed`. Do not pad the list.

## Output

- `{RECORDS}/audits/<yyyymmdd>-<scope>.md`: summary, verify result, findings by severity, what was not checked.
- One `raw` idea file per actionable finding at `critical`, `high`, or `medium`; `low` findings go in the report only. Idea file: see `ideas`; set `source: audit <report name>` and the severity.

Then ask the user which findings to take into `edit`. Do not start fixing.

## Wiring

- Reads: code, `{MAP}`, `{GLOSSARY}`, `{ADR_DIR}`, `verify` output.
- Writes: audit report, idea files. No application code.
- Hands off to: `ideas` (shape), `edit` or `add`.
