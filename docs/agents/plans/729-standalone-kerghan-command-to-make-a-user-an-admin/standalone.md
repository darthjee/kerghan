# Standalone Plan: Standalone: kerghan command to make a user an admin

Main plan: [plan.md](plan.md)

## Shared contracts

The client relies on the backend's script path, output lines and exit codes in [Shared contracts](plan.md#shared-contracts). It forwards the backend's output unchanged and only adds hints.

## Steps

- [01 — Add the client command](standalone/01-add-client-command.md)
- [02 — Add completion and bats tests](standalone/02-add-completion-and-bats-tests.md)
- [03 — Extend the smoke test](standalone/03-extend-smoke-test.md)
- [04 — Update the standalone docs](standalone/04-update-standalone-docs.md)

## CI Checks

- `standalone`: `bats standalone/test` in the `bats/bats` image (CI jobs: `standalone_tests`, `standalone_tests_bash32`)

## Notes

- The client must stay compatible with bash 3.2.
- Old images are detected by the missing script file, not by version, because `image-tag` can be any tag.
- `vault compose` passes everything after its first positional argument through untouched, as the existing `compose exec` calls rely on.
- The smoke test needs an inner `kerghan` image that has the command; an image published before this change fails it.
