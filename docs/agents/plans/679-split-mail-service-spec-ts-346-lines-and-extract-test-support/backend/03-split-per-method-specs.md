# Split the sendEmail and sendEmailTemplate specs
Move `describe('sendEmail', ...)` into `mail.service.send-email.spec.ts` and `describe('sendEmailTemplate', ...)` into `mail.service.send-email-template.spec.ts`. Each one goes under `describe('MailService', ...)` with `useMailServiceHarness()`. Keep every assertion, especially the security-relevant ones:

- bodies are not leaked into logs
- the header-injection guard, on raw headers and on the rendered subject
- recipient rejection and the blank `to` field
- a disabled send skips before rendering

Then delete `mail.service.spec.ts`.

## Files to Change
- `backend/src/mail/tests/mail.service.send-email.spec.ts`: new file, with the `sendEmail` scenarios.
- `backend/src/mail/tests/mail.service.send-email-template.spec.ts`: new file, with the `sendEmailTemplate` scenarios.
- `backend/src/mail/tests/mail.service.spec.ts`: deleted.
