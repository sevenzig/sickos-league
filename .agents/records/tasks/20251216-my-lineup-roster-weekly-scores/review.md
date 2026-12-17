## Meta
date: 2026-12-16
spec-ref: spec.md
brief-ref: brief.md
map-ref: 2026-12-16

Verdict: PASS
Verify: green
Cleared for commit: yes

## Verify Summary
`npx tsc --noEmit` — exit 0. No VERIFY lines in `.agents/config`.

## Criteria Results
- AC1: PASS — `weekScoreForTeam` + `computeBqblScore` on card (`LeagueLineups.tsx`).
- AC2: PASS — `weekScoreLabel` uses `—` when `weekPoints == null`.
- AC3: PASS — Started/Benched when `showRosterRoleLabels && !onBye`; bye uses existing copy.
- AC4: PASS — `useEffect` on `[league, selectedWeek]` reloads stats.
- AC5: PASS — opponent block untouched.

## Invariants
Preserved per spec.

## Security
No new inputs or server paths.

## Efficiency
One cached stats query per week change; acceptable per spec.

## Tests
Manual checks per AC; no project test harness for UI.

## ADR / Glossary
N/A

## Flags
None