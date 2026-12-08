# Verify parity and update docs
- Count `it(` / `it.each(` blocks (and the expanded test count from the Jest run) before and after; they must match. State both numbers in the PR description.
- Diff assertions: every `expect(...)` line of the original appears in exactly one new file (helpers included), and the leak-check hook is called in all four enabled-app files.
- Run, through docker-compose only: `docker-compose run --rm kerghan_tests yarn lint`, `docker-compose run --rm kerghan_tests yarn test`, and the db specs (`make db-tests`). No `max-lines` warning for the new files; backend coverage does not drop.
- `grep -rn "github-app.controller.e2e-spec" docs AGENTS.md` and update any reference to point at the split files. Document `support/github-app-e2e.ts` (helpers + `useGithubAppLeakChecks`) in `docs/agents/modules/integrations.md` or `docs/agents/architecture/backend/testing.md`, next to the existing integrations test-support notes, since other GitHub App e2e specs may reuse it.

## Files to Change
- `docs/agents/modules/integrations.md` or `docs/agents/architecture/backend/testing.md` — document the new support module.
