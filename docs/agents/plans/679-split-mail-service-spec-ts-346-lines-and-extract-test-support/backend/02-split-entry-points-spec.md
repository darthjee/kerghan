# Split the shared entry-point behaviors
Move the `describe.each(entryPoints)('$name', ...)` block, with every nested `describe`/`it` and assertion unchanged, into `mail.service.entry-points.spec.ts`. Wrap it in `describe('MailService', ...)` and use `useMailServiceHarness()` in place of the local mocks. Mock references change from `deliver` to `h.deliver` (or similar), and nothing else changes.

## Files to Change
- `backend/src/mail/tests/mail.service.entry-points.spec.ts`: new file, with the shared behaviors for both entry points.
