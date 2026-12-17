#!/bin/sh
# install.sh — wire .agents into the tools. Safe to re-run.
#   1. Symlinks every skill: .claude/skills/<name> and .cursor/skills/<name> (relative links).
#   2. Git commit gate: .git/hooks/pre-commit runs .agents/scripts/pre-commit.
#   3. Claude Code edit gate: writes .claude/settings.json if absent; otherwise prints the snippet.
# Never overwrites a real directory, a foreign link, or an existing hook; reports a CONFLICT.
# Usage: .agents/scripts/install.sh [--check]      (--check = report only, change nothing)
set -u

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$root" || exit 1
check=0; [ "${1:-}" = "--check" ] && check=1

[ -d .agents/skills ] || { echo "install: .agents/skills not found" >&2; exit 1; }

conflicts=0; made=0; ok=0

# 1. skill links
for tool in .claude .cursor; do
  dest="$tool/skills"
  [ "$check" -eq 1 ] || mkdir -p "$dest"
  for dir in .agents/skills/*/; do
    name=$(basename "$dir")
    link="$dest/$name"
    target="../../.agents/skills/$name"
    if [ -L "$link" ]; then
      if [ "$(readlink "$link")" = "$target" ]; then ok=$((ok + 1)); continue; fi
      echo "CONFLICT  $link -> $(readlink "$link") (expected $target)"; conflicts=$((conflicts + 1)); continue
    elif [ -e "$link" ]; then
      echo "CONFLICT  $link exists and is not a link (remove it to adopt .agents/skills/$name)"; conflicts=$((conflicts + 1)); continue
    fi
    if [ "$check" -eq 1 ]; then
      echo "MISSING   $link"; conflicts=$((conflicts + 1))
    else
      ln -s "$target" "$link" && { echo "linked    $link"; made=$((made + 1)); }
    fi
  done
done

# 2. git commit gate
if [ -d .git ]; then
  hook=.git/hooks/pre-commit
  want='exec "$(git rev-parse --show-toplevel)/.agents/scripts/pre-commit" "$@"'
  if [ -f "$hook" ] && grep -qF '.agents/scripts/pre-commit' "$hook"; then
    ok=$((ok + 1))
  elif [ -e "$hook" ]; then
    echo "CONFLICT  $hook exists; add this line to it: $want"; conflicts=$((conflicts + 1))
  elif [ "$check" -eq 1 ]; then
    echo "MISSING   $hook"; conflicts=$((conflicts + 1))
  else
    mkdir -p .git/hooks
    printf '#!/bin/sh\n%s\n' "$want" > "$hook" && chmod +x "$hook" && { echo "linked    $hook"; made=$((made + 1)); }
  fi
fi

# 3. Claude Code edit gate
settings=.claude/settings.json
snippet='{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Edit|Write|MultiEdit",
        "hooks": [ { "type": "command", "command": "\"$CLAUDE_PROJECT_DIR\"/.agents/hooks/claude-edit-gate" } ] }
    ]
  }
}'
if [ -f "$settings" ] && grep -qF 'claude-edit-gate' "$settings"; then
  ok=$((ok + 1))
elif [ -e "$settings" ]; then
  echo "CONFLICT  $settings exists; merge this into it:"; printf '%s\n' "$snippet"; conflicts=$((conflicts + 1))
elif [ "$check" -eq 1 ]; then
  echo "MISSING   $settings"; conflicts=$((conflicts + 1))
else
  mkdir -p .claude
  printf '%s\n' "$snippet" > "$settings" && { echo "wrote     $settings"; made=$((made + 1)); }
fi

# 4. gitleaks (verify secrets) — PATH binary or pinned download under .agents/tools/
if command -v gitleaks >/dev/null 2>&1 || [ -x .agents/tools/gitleaks ]; then
  ok=$((ok + 1))
elif [ "$check" -eq 1 ]; then
  echo "MISSING   gitleaks (install: pacman -S gitleaks, or run: sh .agents/scripts/ensure-gitleaks.sh)"
  conflicts=$((conflicts + 1))
else
  if sh .agents/scripts/ensure-gitleaks.sh; then
    echo "installed  .agents/tools/gitleaks (or use: pacman -S gitleaks)"
    made=$((made + 1))
  else
    echo "WARN      gitleaks not installed; verify secrets will SKIPPED until pacman -S gitleaks or ensure-gitleaks.sh"
  fi
fi

echo "install: linked=$made already-ok=$ok conflicts=$conflicts"
[ "$conflicts" -eq 0 ]
