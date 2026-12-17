---
name: spec
description: Define correct behavior in writing before any code changes. Use after orient and before build for standard and high-risk tasks. Writes spec.md in the task folder. Includes a threat model for high-risk work.
---

# Spec

Define what correct looks like. Do not write code. Do not pick an implementation unless the requirement is impossible as stated.

## Prerequisites

- `{MAP}` exists. If not, run `orient` first.
- A task folder with `task.md` (the `add` or `edit` entry skill creates it). If none, stop and ask for `add` or `edit`.
- Read `{MAP}` in full, `{GLOSSARY}`, and every ADR in `{ADR_DIR}` that touches this area. Use glossary terms exactly.
- If the requirement is ambiguous, ask one clarifying question and stop.

## Process

1. **Requirement.** One unambiguous sentence.
2. **Inputs.** Each input: name, type, valid range, behavior when invalid or missing.
3. **Outputs.** Each output: name, type, value under normal and error conditions. Include side effects.
4. **Invariants.** What must stay true. Every **external** or **shared** contract in `{MAP}` becomes an invariant unless the requirement overrides it. Every ADR rule that applies becomes an invariant, cited by number.
5. **Boundaries.** Files, modules, and behaviors this change must not touch.
6. **Acceptance criteria.** 3–7 falsifiable statements: `Given … when … then …`. Each names the check that proves it: a test, a command, or a manual step. Each criterion gets an id (`AC1`, `AC2`, …).
7. **Risks.** What could go wrong and what limits the damage.
8. **Threat model (required for `high-risk`, short for others).** For each entry point in scope, from `{MAP} ## Security Surface`: who can call it, what they control, what they must not be able to do, and the control that stops it (authentication, authorization, input validation, path sandbox, rate limit, output encoding). Name any secret or personal data handled.
9. **Efficiency note.** Expected data size and query count on the hot path. Flag any unbounded query or loop.

## Output: `{task}/spec.md`

```
## Meta
date:
map-ref: <map last-updated>
adr-refs: <numbers or none>

## Requirement
## Inputs
## Outputs
## Invariants
## Boundaries
## Acceptance Criteria      (AC1 … ; each with its proving check)
## Risks
## Threat Model
## Efficiency Note
## Approval
status: draft
```

## Approval

- `standard`: present the spec, ask the user to approve or change it. On approval, set `status: approved` here and `spec-approved: yes` in `task.md`.
- `high-risk`: same, but walk the open decisions with the user first (use the `grilling` skill if available). Do not approve on the user's behalf.

## Wiring

- Reads: `{MAP}`, `{GLOSSARY}`, `{ADR_DIR}`, `task.md`.
- Writes: `spec.md`; sets `spec-approved` in `task.md`.
- Consumed by: `build`, `review`, `handoff`. The edit gate reads `spec-approved`.
