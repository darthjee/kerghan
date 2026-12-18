# Report it in `kerghan diagnose`

Everything comes from the running container, not from the config, except the comparison.

- **Instance:** when it is on, print `phpMyAdmin published on <bind>:<port>`: `[info]` on a loopback address, `[warn]` on any other.
- **Config differs:** when the running state (on or off, port or bind) is not what the config asks for, print the usual `[info]` "applies on the next 'kerghan up'" note. This is also what reveals a forgotten `--phpmyadmin`. Print it when phpMyAdmin is off but the config wants it on, too.
- **Services:** when it is on, add a `phpmyadmin` line: `[ok]` when running, `[warn]` when stopped, missing or unhealthy. `diag_service` records a failure for a stopped service, so this line needs a variant that never calls `diag_fail`. The verdict and exit code never change because of phpMyAdmin.
- Widen the service name column so the names stay aligned, and update the existing tests that match it.
- No HTTP probe, and no listener check on its port.

## Files to Change

- `standalone/bin/kerghan` — `cmd_diagnose`, `diag_service`
- `standalone/test/diagnose.bats` — off, on, open to the network, stopped, differing from the config, and an unchanged verdict in each case
- `standalone/test/stubs/vault` — a `phpmyadmin` row in `compose ps`, if the stub lists services
