# Make dev and prod backend.php canonical

Apply the three edits from [plan.md → Canonical `rules/backend.php`](../plan.md#canonical-rulesbackendphp) to both proxy copies:

- **dev:** add `$backendTimeout ?? 10` and the two docblock paragraphs. It already has only `use Tent\Configuration;`.
- **prod:** remove the four unused `use` lines, add `$backendTimeout ?? 10`, and add the two docblock paragraphs.

Afterwards, `diff proxy/dev_configuration/rules/backend.php proxy/prod_configuration/rules/backend.php` prints nothing. Don't touch `locals.php`, `locals.php.sample` or `configure.php`: `$backendTimeout` must never be set outside tests. Runtime behaviour is unchanged.

## Files to Change

- `proxy/dev_configuration/rules/backend.php`: `$backendTimeout ?? 10`, plus the docblock contract paragraphs.
- `proxy/prod_configuration/rules/backend.php`: the same, and remove the four unused `use` lines.
