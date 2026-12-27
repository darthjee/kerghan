# Backend Plan: Add pidgey-client and the pidgey send method

Main plan: [plan.md](plan.md)

## Shared contracts

A `pidgey` send is bounded to 45 s for the whole call. The proxy allows 55 s on the admin recovery-email route; do not exceed 45 s.

## Steps

- [01 — Add the dependency](backend/01-add-dependency.md)
- [02 — Configuration](backend/02-configuration.md)
- [03 — Send method, wiring and logging](backend/03-send-method.md)
- [04 — Documentation](backend/04-documentation.md)

## CI Checks
- `backend/`: `docker-compose run kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend/`: `docker-compose run kerghan_tests yarn lint` (CI job: `backend_checks`)

## Notes
- Never run `yarn`, `npm` or `node` on the host; use `docker-compose`.
- The PR needs an "Environment Variables & Settings" section naming `KERGHAN_EMAIL_PIDGEY_URL`, `KERGHAN_EMAIL_PIDGEY_TOKEN`, the new `pidgey` value of `KERGHAN_EMAIL_METHOD` and the per-method default of `KERGHAN_EMAIL_TIMEOUT_MS`.
