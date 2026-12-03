# Point the dev tree at the shared rules

Remove dev's copies of the shared rule files and make dev's `configure.php` load the canonical prod files through the `shared_rules` mount. Dev's `locals.php` already defines `$backendHost = 'http://backend:8080'` and `$cacheFolder`, which is all `probes.php`, `backend.php` and `redirects.php` read, so `locals.php` does not change. Taking prod's `redirects.php` adds `'skip_cache_header' => 'X-Skip-Cache'` to dev's catch-all handler; that is intended (issue #630).

Also reword the "three copies ... byte-identical" docblocks in the canonical `backend.php` and `probes.php` (around lines 39-42): they are now the single source, loaded by prod directly, by dev through the `shared_rules` mount, and copied into the standalone image at build time. Keep the rest of each docblock (globals contract) unchanged.

## Files to Change
- `proxy/dev_configuration/rules/backend.php` — delete.
- `proxy/dev_configuration/rules/probes.php` — delete.
- `proxy/dev_configuration/rules/redirects.php` — delete.
- `proxy/dev_configuration/configure.php` — require `rules/frontend.php`, then `../shared_rules/probes.php`, `../shared_rules/backend.php`, `../shared_rules/redirects.php`; keep the ordering comments (probes before backend, redirects last) and add a one-line note that `shared_rules` is `proxy/prod_configuration/rules/` mounted by docker-compose.
- `proxy/prod_configuration/rules/backend.php` — docblock: single source, no more copies.
- `proxy/prod_configuration/rules/probes.php` — docblock: single source, no more copies.
