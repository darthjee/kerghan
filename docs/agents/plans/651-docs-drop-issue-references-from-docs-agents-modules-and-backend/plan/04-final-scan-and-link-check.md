# Final scan and link check

Re-run the scan command from the plan's Notes. It must return only the exclusions: `TODO(#324-migration)`, the `12` / `#12` examples, the fully qualified `darthjee/navi#...` references and anchors. Then check that every relative link and anchor in the edited files still resolves, including new links to `docs/agents/specs.md` and any `docs/agents/future.md` addition. Use `grep`/`ls` against the targets, nothing run through a language runtime on the host. Review the diff to confirm no fact was lost.

## Files to Change
- None beyond fixes found by the scan; `docs/agents/future.md` only if steps 01–03 moved open work there.
