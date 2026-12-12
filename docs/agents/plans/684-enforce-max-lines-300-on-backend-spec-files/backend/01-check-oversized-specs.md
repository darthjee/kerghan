# Check for remaining oversized specs

Confirm that #682 and #683 have merged (their specs are now split). Then list every backend spec over 300 lines:

```bash
find backend/src \( -name '*.spec.ts' -o -name '*.e2e-spec.ts' -o -name '*.db-spec.ts' \) | xargs wc -l | awk '$1 > 300 && $2 != "total"'
```

- **No output**: nothing to do; continue to step 02.
- **One or two files, a little over the limit**: split each by concern into several spec files in the same `tests/` folder, moving shared setup into the module's `tests/support/` (follow the pattern used by the #653 splits, e.g. `auth/tests/support/account-service-harness.ts`). Every spec must still pass.
- **Larger or more numerous offenders**: leave them as they are, and open a follow-up issue listing them, to be linked from the PR. The PR description must mention the remaining warnings.

## Files to Change

- Only if a split is needed: the oversized `backend/src/**/tests/*.spec.ts` file(s), plus new sibling spec files and `tests/support/` helpers.
