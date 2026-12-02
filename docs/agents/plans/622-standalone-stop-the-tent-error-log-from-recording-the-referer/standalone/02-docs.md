# Retire the #622 notes in the standalone docs

Update every standalone doc that still names #622 as pending. After this step, `grep -rn "#622\|issues/622" docs/agents/standalone docs/agents/environment-variables standalone/` returns nothing, outside history notes if any are kept on purpose.

**`docs/agents/standalone/inner-stack.md`, "Access log shape":**
- First bullet: drop "(for error-log lines, see the known gap below)".
- Replace the **Known gap** bullet with an **Error log** bullet:
  - Since Tent 1.5.0, the `tent` service's Apache error lines (the `[<module>:<level>]` ones) use Tent's `safe` error-log format: no `, referer: <value>` suffix, and every other field kept in Apache's order. The format is `[%{u}t] [%-m:%l] [pid %P:tid %{g}T] %7F: %E: [client\ %a] %M`, linking to `../external/tent/reference.md#error-log`.
  - Standalone passes no `TENT_ERROR_LOG_FORMAT` and mounts no drop-in, so `safe` is the only error-log format, by design.
- Extend **Accepted residuals** to error lines:
  - the `[client ip:port]` field (personal data, like `%h`);
  - secrets placed in the path;
  - request data inside Apache's own messages (for example `AH00126: Invalid URI in request …` for a malformed request, query string included);
  - free text Tent does not control (PHP diagnostics, `OutputGuard failure message:`, cache-refresh exception reasons).
- Extend **Lines logged before the upgrade**, mirroring the access-log sentence:
  - error lines written by a Tent older than 1.5.0 keep their `referer: <value>` suffix, query string included, in `tent.log` and `tent.log.1` to `tent.log.5` until rotation ages them out;
  - the same delete-by-hand advice applies for operators who had the OAuth App or GitHub App integrations enabled.
- Add to the external-parser bullet (or a sibling bullet): error lines lost their trailing `, referer: <value>`, and nothing else changed in their shape.
- The closing "The smoke test checks the access lines" sentence: say it checks the access lines and the error lines.

**`docs/agents/standalone/release-and-caveats.md`:**
- The **Query strings in `tent.log`** caveat: drop the error-log clause. Keep the access-log statement and the "lines logged by an older Tent stay until rotation" part, now covering both: access lines from before Tent 1.4.0, and error lines from before 1.5.0, which still end with `referer: <value>`.
- The Testing table's **Smoke-test it** row: replace "Apache error-log lines are excluded from these checks until #622" with a description of the new check. A `POST` to a path no rule matches, carrying a `Referer` and a query string, must produce Tent's `[DEBUG]` error line for its path, and neither value may appear in any line of `tent.log` or `docker compose logs tent`.

**`docs/agents/environment-variables/standalone.md`:** extend the `TENT_ACCESS_LOG_FORMAT` paragraph to cover `TENT_ERROR_LOG_FORMAT` too:
- both are Tent-side variables that standalone deliberately does not expose: not on the allowlist, not passed to the `tent` service;
- `TENT_ERROR_LOG_FORMAT`'s only non-default value, `stock`, would bring the error-log `Referer` leak back;
- link to the "Access log shape" section as today.

Do not change `standalone/vault/docker-compose.yml`. Its allowlist already excludes both variables.

## Files to Change
- `docs/agents/standalone/inner-stack.md` — replace the Known gap note, extend the residuals, the upgrade note and the parser note.
- `docs/agents/standalone/release-and-caveats.md` — "Query strings in `tent.log`" caveat and the smoke-test row of the Testing table.
- `docs/agents/environment-variables/standalone.md` — name `TENT_ERROR_LOG_FORMAT` as deliberately not exposed.
