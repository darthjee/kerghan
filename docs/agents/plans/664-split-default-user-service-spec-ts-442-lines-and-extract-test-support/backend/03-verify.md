# Verify counts, lint and tests

- Run `wc -l` on every new spec and the harness: each must be 300 lines or less.
- Confirm the subject still has 35 `it` blocks (34 `it` + 1 `it.each`) and 37 test cases, by comparing the Jest output for `default-user.service` before and after.
- Confirm that the security assertions are present unchanged:
  - the password is absent from boot errors and from all log lines;
  - the bcrypt hash check passes;
  - sessions are revoked with the admin-password-change reason;
  - the 409 `DEFAULT_USER_MANAGED` body is returned;
  - `autoLogin` rejects disallowed IPs and never revokes anything.
- Run through docker-compose, never on the host: `docker-compose run --rm kerghan_tests yarn lint` and `docker-compose run --rm kerghan_tests yarn test`. Backend coverage must not drop, which it shouldn't, since production code is untouched.

## Files to Change
- None. This step is verification only.
