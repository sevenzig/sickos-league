# Brief — git publish boundary

## Intent

Apply audit GIT-01–04: ignore real `.env` files, stop tracking gitleaks binaries and `.agents/qbrankings/`, align `.dockerignore`.

## Checks

- `git check-ignore -v .env server/.env` → matched by `.gitignore`
- `git ls-files .agents/qbrankings .agents/tools/gitleaks` → empty
- `sh .agents/scripts/verify.sh --strict` → green

Verify: green  
Cleared for commit: yes (small tier; user confirms commit message)