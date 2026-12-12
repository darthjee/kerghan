# Split the spec into three concern specs

Create three specs in `backend/src/auth/tests/`. Each one wraps its blocks in `describe('DefaultUserConfig', ...)` and imports what it needs from `./support/default-user-config.js`. Move the blocks verbatim, changing only the imports:

| New spec | Blocks | Approx. lines |
| --- | --- | --- |
| `default-user.config.values.spec.ts` | `isEnabled`, `values` | ~70 |
| `default-user.config.validation.spec.ts` | `validation when enabled`, `when disabled`, `production guard` | ~180 |
| `default-user.config.allowlist.spec.ts` | `isIpAllowed`, `allowedIps` | ~100 |

The validation spec keeps the `BlockList` (`node:net`) and `PASSWORD_MIN_LENGTH` (`../password-rules.js`) imports, plus both `jest.spyOn(BlockList.prototype, ...)` mocks and their `afterEach(() => jest.restoreAllMocks())`.

Then delete `backend/src/auth/tests/default-user.config.spec.ts`.

## Files to Change
- `backend/src/auth/tests/default-user.config.values.spec.ts` — new: the `isEnabled` and `values` blocks.
- `backend/src/auth/tests/default-user.config.validation.spec.ts` — new: the enabled and disabled validation blocks and the production guard.
- `backend/src/auth/tests/default-user.config.allowlist.spec.ts` — new: the `isIpAllowed` and `allowedIps` blocks.
- `backend/src/auth/tests/default-user.config.spec.ts` — deleted.
