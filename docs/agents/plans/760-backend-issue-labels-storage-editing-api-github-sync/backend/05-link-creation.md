# Import and attach
Import and attach store GitHub's labels, with the base equal to them. On attach, differing sets add `"labels"` to `meta.differences` and require the confirmation. Build the label write so that bulk import (#762) can reuse it.

Relies on: [labels.md](../../../specs/next-workable-issue/labels.md#github-sync)

## Files to Change
- `backend/src/issues/issue-link-writer.ts`, `github-values.ts`, `issue-links.service.ts` (300 lines: delegate only)
