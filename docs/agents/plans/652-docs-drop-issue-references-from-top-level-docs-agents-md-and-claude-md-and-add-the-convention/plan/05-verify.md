# Verify with the scan

Run the scan over the area (and, as a sanity check, over all of `docs/agents` outside `issues/` and `plans/`):

```bash
grep -rnE 'github\.com/darthjee/kerghan/(issues|pull)/[0-9]+|(^|[^a-zA-Z0-9/_-])#[0-9]{2,}|(issue|epic|PR|Issue|Epic) #[0-9]+|\]\((\.\./)*(issues|plans)/' \
  AGENTS.md CLAUDE.md docs/agents --include=*.md | grep -vE '^docs/agents/(issues|plans)/'
```

The only acceptable hits are the exclusions: the folder navigation links in `index.md` / `summary.md`, the convention text itself in `contributing.md`, verbatim code markers and literals (`TODO(#324-migration)`, the `(#384)` marker string), example data (`#12`, `#123`, `.../issues/12`) and external references. Check that every relative link and anchor in the edited files resolves (for example the new `contributing.md#documentation` anchor and the `product.md` links), and that the `specs.md` table has a consistent column count on every row.

## Files to Change
- None (verification only).
