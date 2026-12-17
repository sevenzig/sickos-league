#!/bin/sh
# gate-lib.sh — shared helpers for the commit gate and the edit gate. Source it; do not run it.
# Provides: root, cfg KEY, task_field FILE KEY, open_task (prints newest open task folder).

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)

# cfg KEY — print the value of KEY=value from .agents/config (quotes and ~ not expanded).
cfg() {
  sed -n "s/^$1=//p" "$root/.agents/config" | head -n 1 | sed 's/^"//; s/"$//'
}

# task_field FILE KEY — print the value after "KEY:" in a record file's first matching line.
task_field() {
  sed -n "s/^$2:[[:space:]]*//p" "$1" | head -n 1 | sed 's/[[:space:]]*$//'
}

# open_task — newest task folder (by task.md mtime) whose status is not done or committed.
open_task() {
  records=$(cfg RECORDS)
  best=""
  for t in "$root/$records"/tasks/*/task.md; do
    [ -f "$t" ] || continue
    st=$(task_field "$t" status)
    case $st in done|committed) continue ;; esac
    if [ -z "$best" ] || [ "$t" -nt "$best" ]; then best=$t; fi
  done
  [ -n "$best" ] && dirname "$best"
}

# under_app_paths RELATIVE_PATH — success when the path is inside APP_PATHS.
under_app_paths() {
  for p in $(cfg APP_PATHS); do
    case $1 in "$p"/*|"$p") return 0 ;; esac
  done
  return 1
}
