title: Admin import UI clarifies CSV once vs lineup fixes vs Finalize Week
status: shaped
kind: audit-finding
source: audit 20261217-csv-lineup-scoring-contract
severity: medium
risk-paths: src/pages/AdminImport.tsx, docs/ops.md
task:
created: 2026-12-17

## Why
Audit SC-02: Import CSV & Finalize Week and Finalize Week helper text imply admins must re-run platform finalize after lineup fixes; users conflate that with re-uploading CSV.

## What done looks like
- AdminImport copy states: one CSV upload per week for NFL stats; lineup corrections do not need re-upload; after auto-rescore deploy, locked-week commissioner saves update standings; Finalize Week only for stats-already-loaded / never-scored cases.

## Open questions

## Notes
Depends on SC-01 deploy for accurate auto-rescore claims.