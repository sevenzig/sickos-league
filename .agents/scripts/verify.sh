#!/bin/sh
# verify.sh — run every "VERIFY name :: command" line from .agents/config.
# Exit codes: 0 green | 1 red (a check failed) | 2 partial (none failed, some skipped).
# A check is SKIPPED when the first word of its command is not installed. Never reported as PASS.
#
# Baseline: .agents/verify-baseline lists checks already failing or skipped before the workflow
# began ("name  # idea-slug"). Those report KNOWN-FAIL / KNOWN-SKIP and do not turn the result
# red or partial, so the gate blocks only NEW problems. Use --strict to ignore the baseline
# (audit does). Shrink the file as ideas ship; the script tells you when a baselined check passes.
# Limit: a baselined check can hide a new failure inside the same check (count-level baselines
# are a later refinement).
#
# Usage: .agents/scripts/verify.sh [--strict] [name ...]     (no names = run all)
set -u

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$root" || exit 1
config=".agents/config"
[ -f "$config" ] || { echo "verify: missing $config" >&2; exit 1; }

strict=0
if [ "${1:-}" = "--strict" ]; then strict=1; shift; fi

baseline=""
if [ "$strict" -eq 0 ] && [ -f .agents/verify-baseline ]; then
  baseline=$(sed 's/#.*//' .agents/verify-baseline | awk 'NF {print $1}')
fi
in_baseline() { [ -n "$baseline" ] && printf '%s\n' "$baseline" | grep -qx -- "$1"; }

log=$(mktemp) || exit 1
trap 'rm -f "$log"' EXIT INT TERM

pass=0; fail=0; skip=0; known=0; ran=0

while IFS= read -r line; do
  case $line in
    "VERIFY "*) ;;
    *) continue ;;
  esac
  rest=${line#VERIFY }
  name=${rest%% ::*}
  cmd=${rest#*:: }
  name=$(printf '%s' "$name" | tr -d ' ')

  if [ "$#" -gt 0 ]; then
    want=0
    for n in "$@"; do [ "$n" = "$name" ] && want=1; done
    [ "$want" -eq 1 ] || continue
  fi

  ran=$((ran + 1))
  first=${cmd%% *}
  if ! command -v "$first" >/dev/null 2>&1; then
    if in_baseline "$name"; then
      printf 'verify: %-18s KNOWN-SKIP  (%s not installed; in baseline)\n' "$name" "$first"
      known=$((known + 1))
    else
      printf 'verify: %-18s SKIPPED  (%s not installed)\n' "$name" "$first"
      skip=$((skip + 1))
    fi
    continue
  fi

  if sh -c "$cmd" >"$log" 2>&1; then
    if in_baseline "$name"; then
      printf 'verify: %-18s PASS  (now passing: remove it from .agents/verify-baseline)\n' "$name"
    else
      printf 'verify: %-18s PASS\n' "$name"
    fi
    pass=$((pass + 1))
  else
    code=$?
    if in_baseline "$name"; then
      printf 'verify: %-18s KNOWN-FAIL  (exit %s; in baseline)\n' "$name" "$code"
      known=$((known + 1))
    else
      printf 'verify: %-18s FAIL  (exit %s)\n' "$name" "$code"
      tail -n 25 "$log" | sed 's/^/    | /'
      fail=$((fail + 1))
    fi
  fi
done < "$config"

if [ "$ran" -eq 0 ]; then
  echo "verify: no checks ran (check names or $config)" >&2
  exit 1
fi

if [ "$fail" -gt 0 ]; then result=red; code=1
elif [ "$skip" -gt 0 ]; then result=partial; code=2
else result=green; code=0
fi
printf 'verify: RESULT %s  (pass=%s fail=%s skipped=%s known=%s)\n' "$result" "$pass" "$fail" "$skip" "$known"
[ "$known" -gt 0 ] && echo "verify: note: $known baselined check(s) still failing or skipped; see .agents/verify-baseline"
exit "$code"
