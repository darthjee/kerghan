# Add the client settings

Wire `phpmyadmin` (`false`), `phpmyadmin-port` (`3050`) and `phpmyadmin-bind` (`127.0.0.1`) everywhere a config key is known, following `file-logs`, `port` and `bind`.

- Defaults, `CFG_*` variables, `load_config`, `CONFIG_KEYS`, `valid_config_value`, `config_expected`, `config_default`, the usage text and the header comment.
- `configure`: the keys are listed, validated, written and unset like the others. Apply hint: `kerghan up`.
- `cross_key_warnings`: the non-loopback warning of step 03, and warnings that `kerghan up` will fail when phpMyAdmin is on with the offline variant or with the same port as Kerghan.
- Add `COMPOSE_PROFILES` to `CLIENT_MANAGED_KEYS`. The refusal hints in `refuse_client_managed_keys` and `batch_validate` only mention auto-login and bind, so add the `phpmyadmin` setting.
- Wizard: ask `phpmyadmin` through `wizard_asks_config` (only with `--advanced`, or when the current value is invalid). When the answer is `true`, ask the port and the bind under the same rule. Add `phpmyadmin` to `is_bool_key`.
- Completion: the three keys, the fixed values of `phpmyadmin`, and the `--phpmyadmin` / `--no-phpmyadmin` pair in `_kerghan_up`.

## Files to Change

- `standalone/bin/kerghan` — all of the above
- `standalone/config.example` — the three keys, commented out, with the security note
- `standalone/test/config.bats`, `standalone/test/configure.bats`, `standalone/test/wizard.bats` — defaults, validation, listing, questions, cross-key warnings, refused `COMPOSE_PROFILES`
- `standalone/test/helpers/completion.bash`, `standalone/test/completion.bats`, `standalone/test/completion_sync.bats` — keys, values and flags
