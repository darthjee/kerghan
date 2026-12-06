# Rewrite the boundary wording in CLAUDE.md and AGENTS.md

Both files say the integrations entry in `docs/agents/specs.md` defines GitHub credential storage, then add "#295 is the product decision". Drop the number and keep the meaning: the integrations entry in `docs/agents/specs.md` is the product decision. For example, in `CLAUDE.md`: "(encrypted at rest as defined there; that entry is the product decision)". In `AGENTS.md`: "... defined by the integrations entry in [Specs](docs/agents/specs.md), which is the product decision; any other GitHub credential storage still needs an explicit product decision backing it." Change nothing else in the boundary paragraphs.

## Files to Change
- `CLAUDE.md` — Boundaries, GitHub credentials bullet: drop `#295 is the product decision`, point to the specs entry as the decision.
- `AGENTS.md` — Conventions, per-user GitHub credentials sentence: same rewrite.
