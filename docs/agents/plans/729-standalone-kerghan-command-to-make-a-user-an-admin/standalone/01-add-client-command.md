# Add the client command

Add `cmd_make_admin` and its `make-admin` entry in `main` and `usage`.

1. **Arguments:** one username, with an optional leading `--`. Without `--`, an argument starting with `-` is an unknown option. Missing, empty or extra arguments are usage errors (exit 2). Do not call `load_config`.
2. **Running check:** an empty `running_image` prints "Kerghan is not running" with the hint to run `kerghan up`, and exits 1.
3. **Run:** a constant script, with the username as a positional parameter:

   ```bash
   vault_cmd compose exec -T kerghan sh -c \
     'test -f dist/auth/cli/make-admin.js || exit 10; exec node dist/auth/cli/make-admin.js "$1"' \
     sh "$username" </dev/null
   ```

   Never build the script string from the username. Capture the exit code in a way that is safe under `set -e`.
4. **Exit codes:** 0 returns 0. 10 prints that the running image does not have this command, with a hint to update or to restart the instance on the current image. 3 adds the default-user hint. 4 and 5 add nothing. Anything else adds the `kerghan diagnose` hint. Every failure exits 1.

## Files to Change

- `standalone/bin/kerghan` — `cmd_make_admin`, `main`, `usage`
