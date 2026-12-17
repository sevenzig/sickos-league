# Using the skills

A short guide. For the full rules see `README.md`.

## First time on a machine

```sh
.agents/scripts/install.sh          # links skills, installs the git gate and Claude edit gate
.agents/scripts/verify.sh           # should print RESULT green (known failures are baselined)
```

## Pick the skill

| I want to... | Say |
|---|---|
| Jot down a thought | `ideas` — "capture: <thought>" |
| Turn a vague idea into a plan | `ideas` — "shape <idea>" |
| Build something new | `add` — "add <idea or request>" |
| Fix or change something that exists | `edit` — "edit <what is wrong or what should change>" |
| Find problems without changing code | `audit` — "audit <path or all>" |
| Pick up where I left off | `resume` |
| Refresh the codebase map | `orient` |

You almost never call the step skills (`spec`, `build`, `review`, `verify`, `commit`, `handoff`) yourself. `add` and `edit` call them in order.

## A normal change (`add` or `edit`)

1. **Say what you want.** The agent makes a task folder and proposes a tier. Confirm or change it.
2. **Approve the spec.** The agent reads the map, glossary, and ADRs, then writes `spec.md`. You read it and say yes. Nothing in `apps/` or `packages/` changes before this (small tier skips the spec).
3. **Build.** The agent writes a failing test, then the smallest change, then runs `verify`.
4. **Review.** A separate pass checks the diff against the spec, security, speed, tests, and ADRs. It writes `review.md` with PASS or FAIL. FAIL goes back to build.
5. **Confirm the commit message.** The agent shows it. You say yes. The git gate re-runs `verify` and checks `review.md`.
6. **Handoff.** The agent writes `handoff.md`, updates the idea, and adds a short note to your wiki.

## Tiers

| Tier | When | What you do |
|---|---|---|
| `small` | One file, no contract change, not a risk path | Confirm the tier and the commit message |
| `standard` | Most work | Also approve the spec |
| `high-risk` | Auth, uploads, database, deploy, secrets, anything in `RISK_PATHS` | Also answer the threat-model questions before approving |

## A good week

1. `audit` the risky parts. Findings appear as `raw` ideas.
2. `ideas` — shape the ones that matter until they are `ready`.
3. `edit` or `add` one `ready` idea at a time.
4. `resume` at the start of each new session.

## Where things are

- Tasks: `.agents/records/tasks/<date>-<slug>/` (`task.md`, `spec.md`, `findings.md`, `brief.md`, `review.md`, `handoff.md`)
- Ideas: `.agents/records/ideas/<slug>.md` — status `raw`, `shaped`, `ready`, `shipped`, `dropped`
- Audits: `.agents/records/audits/`
- Map: `.agents/records/codebase-map.md`
- Known failing checks: `.agents/verify-baseline` — you own this file; delete a line when its idea ships

## When a gate blocks you

| Message | Meaning | Fix |
|---|---|---|
| `edit gate: blocked … no open task` | You or the agent started editing without `add` or `edit` | Run `add` or `edit` first |
| `edit gate: … spec-approved: no` | The spec is not approved | Approve it, or change the tier |
| `gate: BLOCKED … review.md` | No passing review for the open task | Run `review`; fix failures |
| `gate: BLOCKED … verify is not green` | A new check failed | Read the output above it; fix the code |
| Emergency | You must commit now | `AGENTS_SKIP_GATE=1 git commit …` (logged to `records/overrides.log`) |

## Use in another repo

1. Copy `.agents/` into the repo.
2. Edit `.agents/config`: `PROJECT`, `GLOSSARY`, `ADR_DIR`, `APP_PATHS`, `RISK_PATHS`, `WIKI`, and the `VERIFY` lines.
3. Empty `.agents/verify-baseline` (or list that repo's known failures). Delete old `records/` content.
4. Run `.agents/scripts/install.sh`, then `orient` to build that repo's map.
