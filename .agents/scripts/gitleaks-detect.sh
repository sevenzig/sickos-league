#!/bin/sh
# Same invocation as VERIFY secrets in .agents/config (via sh).
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$root"

if command -v gitleaks >/dev/null 2>&1; then
  exec gitleaks detect --no-banner --redact "$@"
fi

. "$root/.agents/scripts/ensure-gitleaks.sh"
exec "$root/.agents/tools/gitleaks" detect --no-banner --redact "$@"