# Principles

Every skill obeys these. They are the working rules, not suggestions.

## Behavior (assume less, change less)

1. **Think before coding.** State assumptions. If a requirement has several readings, list them and ask. If a simpler approach exists, say so.
2. **Simplicity first.** The least code that solves the problem. No speculative features, no single-use abstractions, no handling of impossible cases. If 200 lines could be 50, rewrite.
3. **Surgical changes.** Every changed line traces to the request. Do not tidy neighbors. Remove only the orphans your change created. Mention unrelated dead code; do not delete it.
4. **Goal-driven.** Turn the task into checks that can fail: a test that reproduces the bug, a command that must pass. Loop until the checks pass.

## Evidence (records, not memory)

5. **Skills read, they do not re-derive.** Context comes from the map and task records, not from conversation memory.
6. **Specific nouns, cause and effect.** Name the file, function, or contract. Say why, not only what. "Cookie domain is set after the session is written, so the web origin cannot read it" beats "auth is broken".
7. **Gates are hard.** No app-code edit without an approved spec (small tier excepted). No commit without a passing review and green verify. A red or skipped check is reported as red or skipped.
8. **Keep the map current.** A change to entry points, data flows, contracts, or coupling is recorded as drift and folded into the map by `orient` before the next task.

## Quality bar

9. **Secure by default.** Validate input at every entry point. Check authorization on the server. Never log or commit secrets. Treat uploads, file paths, and redirects as hostile. Prefer the framework's built-in protection over custom code.
10. **Efficient where it counts.** Avoid N+1 queries, unbounded result sets, and work on the request path that can run elsewhere. Measure before optimizing anything else.
11. **Tested through the interface.** Test behavior at the module's public interface. A fix gets a test that failed first.
12. **Keep the project operational.** The system builds and runs after every commit. Large changes ship as steps that can each be reverted.

## Writing (for humans)

Short words. Cut what you can. Active voice. No jargon where a plain word exists. Artifacts are read by the next agent and by you at 11 pm; write for both.
