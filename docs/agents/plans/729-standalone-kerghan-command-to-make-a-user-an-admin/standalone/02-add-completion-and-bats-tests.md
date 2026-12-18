# Add completion and bats tests

Offer `make-admin` as a top-level word in `completion_bash_script`, and list it in the "nothing to offer" comment: no usernames and no filenames are ever completed. `completion_sync.bats` must pass; keep the usage synopsis as `make-admin <username>`, so that `--` is not read as a flag.

Bats tests:

- missing, empty and extra arguments, an unknown option, and `--` with a username starting with `-`;
- usernames with spaces, quotes, `;` and `$()` reach `vault` as one unchanged argument. The current stub logs `$*`, which hides argument boundaries, so extend it to record the arguments separately;
- not running: no `vault compose` call is made;
- each backend exit code (0, 1, 3, 4, 5, 10): message, hint and client exit code;
- a broken `~/.kerghan/config` does not block the command.

The stub needs a new variable for the exit code of this call. The existing `exec -T kerghan node` pattern must keep working for the MySQL migration tests.

## Files to Change

- `standalone/bin/kerghan` — `completion_bash_script`
- `standalone/test/make_admin.bats` — new
- `standalone/test/stubs/vault` — exit code and argument recording
- `standalone/test/completion.bats` — the new top-level word, where the list is asserted
