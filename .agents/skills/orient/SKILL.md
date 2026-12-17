---
name: orient
description: Map the codebase before changing it, or update the map after a change. Use before spec or build, when no map exists, when a task reported drift, or when the map is stale. Read-only on code; writes only the map.
---

# Orient

Produce an accurate map of the system as it is. No opinions, no recommendations, no code changes.

Read `.agents/config` for `MAP`, `GLOSSARY`, `ADR_DIR`, and `.agents/principles.md`.

## Pick a mode

- **Full**: `{MAP}` does not exist, scope changed a lot, or the map is known stale.
- **Incremental**: `{MAP}` exists and a task's `brief.md` has `## Drift Detected`. Read the map, then that brief, then update only the named sections. Do not re-survey.
- **Read-only**: a `small` task only needs to read the map. Check `last-updated` and `## Unknowns`; stop there.

Also read `{GLOSSARY}` and skim `{ADR_DIR}` titles. Use glossary terms in the map.

## Full process

1. **Entry points.** Every place the system is called from outside: HTTP routes, CLI, jobs, exported functions, page routes. File path plus one sentence: accepts, returns.
2. **Data flows.** Per entry point: input → each function or module → boundary (database, file system, external API). Stop after three layers unless more matters.
3. **Contracts.** Signatures, exported types, API shapes, schemas, message formats others depend on. Mark each **internal**, **external**, or **shared**.
4. **Implicit contracts.** Ordering, global state, environment variables, timing, expected call sequences. Anything not enforced by types or validation.
5. **Coupling.** Per module: imports, imported-by, risk (high / medium / low).
6. **Unknowns.** What you cannot explain from reading. Never guess.
7. **Security surface.** List each place that handles authentication, authorization, user input, file paths, uploads, redirects, cookies, secrets. One line each. `spec` and `audit` use this list.

## Output: `{MAP}`

```
## Meta
last-updated: <ISO date>
updated-by: full | incremental — source: <task folder>
coverage: <paths covered>

## Entry Points
## Primary Data Flows
## Key Interfaces and Contracts
## Implicit Contracts
## Security Surface
## Coupling Map
## Unknowns
## Changelog   (append-only: <ISO date> — full|incremental — what changed and why)
```

Resolving an unknown moves it into the right section. An unknown that survives three changelog entries is flagged as documentation debt. If a new module is not covered, add it to `coverage` or to `## Unknowns`.

## Drift (any task that changes code)

After code changes, check: entry points, data flows, contracts, implicit contracts, coupling, security surface. If any changed, the task's `brief.md` gets `## Drift Detected` with specific nouns. `commit` reminds you; the next `orient` run folds it in.

## Wiring

- Reads: the code, `{GLOSSARY}`, `{ADR_DIR}`, `brief.md ## Drift Detected` (incremental).
- Writes: `{MAP}`.
- Consumed by: `spec`, `build`, `review`, `audit`, `resume`.
