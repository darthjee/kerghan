# security.md, proxy.md and request-pipeline.md

**`security.md`**

- Cookie `Secure` rule (point 1): drop "(issue #601)" and "(issues #600, #601)". The sentences already state the current behavior of `KERGHAN_COOKIE_SECURE` and of the standalone client.
- "need no guard change (#324)": drop the number. The sentence's reasoning (`SameSite=Strict`, `OriginGuard`, `Path=/auth`) carries the fact. Optionally reword "need no guard change" to "need no extra guard" so it no longer implies a past change.
- Keep the quoted `TODO(#324-migration)`.
- "Any other persistence needs its own product decision (`CLAUDE.md`, #295).": drop `#295` and point at the defining docs: the [Integrations module](../modules/integrations.md) (the integrations entry in `docs/agents/specs.md`) and the `CLAUDE.md` boundary. For example: "…needs its own product decision (see the `CLAUDE.md` boundaries and [Integrations](../modules/integrations.md))."

**`proxy.md`**

- "`backend.php` and `redirects.php` (#630):": drop `(#630)`.
- "…instead of "not Kerghan" (#613).": drop `(#613)`.

**`backend/request-pipeline.md`**

- "reserved for the Tent fallback for an unreachable backend (#613)": drop `(#613)`. The following paragraph already links the probe rule.

## Files to Change
- `docs/agents/architecture/security.md` — drop #600/#601/#324, replace #295 with links to the defining docs.
- `docs/agents/architecture/proxy.md` — drop #630 and #613.
- `docs/agents/architecture/backend/request-pipeline.md` — drop #613.
