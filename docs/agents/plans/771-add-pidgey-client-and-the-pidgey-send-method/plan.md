# Plan: Add pidgey-client and the pidgey send method

Issue: [771-add-pidgey-client-and-the-pidgey-send-method.md](../../issues/771-add-pidgey-client-and-the-pidgey-send-method.md)

## Overview
The backend gets `pidgey-client` 0.4.0 and a `pidgey` send method, selected by `KERGHAN_EMAIL_METHOD`, with `native` still the default. The proxy gets one rule that gives the admin "send recovery email" route a longer timeout than the 10 s of the backend rule.

## Agents involved

- [backend](backend.md)
- [proxy](proxy.md)
- [standalone](standalone.md)

## Shared contracts

- **Route:** `POST /admin/users/<digits>/send-recovery-email.json`, unchanged.
- **Time budget:** the backend bounds a `pidgey` send to **45 s** (whole call); the proxy rule for the route times out at **55 s**.
- **Rule file:** `proxy/prod_configuration/rules/recovery_email.php`, written by `proxy`. It reads only `$backendHost`, and is required right before `backend.php` by every `configure.php`. `standalone` adds that line to the standalone one; `proxy` adds it to prod and dev, and its layout test asserts all three.
