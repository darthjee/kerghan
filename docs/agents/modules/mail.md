# Module — Mail

Kerghan's general-purpose transactional-email sender. **Always-on** — imported directly into
`AppModule` (see `docs/agents/architecture/modular-pattern.md`'s classification), not
lazy-loaded. It has **no HTTP surface** (no controller, routes, DTOs, entities, or migrations);
other modules and event listeners consume it through the exported `MailService`, injected via
direct DI. First consumer: the password-recovery email, an
`@OnEvent('password-recovery.requested')` listener in the **Auth** module
(`backend/src/auth/events/password-recovery-requested.listener.ts`) that calls
`MailService.sendEmailTemplate` with the `password-recovery` template.

## Configuration

All configuration comes from the `KERGHAN_EMAIL_*` env vars (see
[`environment-variables.md`](../environment-variables.md)), read **once at boot** by
`mail.config.ts`'s `buildMailConfig` — no class reads `process.env`. The resolved `MailConfig`
carries the settings of the configured method only. `mail.module.ts` turns it into a
`nodemailer.Transporter` (or `null`) and, through `mail.methods.ts`'s `createMailMethods`, into the
`EmailMethod` registry (see **Send methods** below) injected into `MailService` alongside the
frozen `MailConfig`.

Three boot states:

- **Disabled** — `KERGHAN_EMAILS_ENABLED` is anything other than `'true'` (the default). No
  transporter or Pidgey client is created, and no method setting is required; `MailService.sendEmail`
  logs and skips. `KERGHAN_EMAIL_METHOD` is still resolved and validated on this path (see
  **Send methods**).
- **Enabled** — `KERGHAN_EMAILS_ENABLED='true'` with the settings of the configured method (below).
- **Enabled but misconfigured** — enabled with a missing/invalid required var, or an unknown
  `KERGHAN_EMAIL_METHOD`. Boot throws, naming the offending vars.

### `native` settings

Requires `KERGHAN_EMAIL_HOST` and `KERGHAN_EMAIL_FROM`. The transporter is built: `465` ⇒ implicit
TLS (`secure`), other ports ⇒ STARTTLS forced when `KERGHAN_EMAIL_USE_TLS` (default `true`); `auth`
is sent only when both `KERGHAN_EMAIL_USER` and `KERGHAN_EMAIL_PASSWORD` are set;
connection/greeting/socket timeouts are bounded by `KERGHAN_EMAIL_TIMEOUT_MS` (default `10000`).
When SMTP credentials are configured, `KERGHAN_EMAIL_USE_TLS=false` is ignored on non-465 ports —
STARTTLS stays required so the credentials are never offered over a plaintext fallback.

### `pidgey` settings

Requires `KERGHAN_EMAIL_PIDGEY_URL` and `KERGHAN_EMAIL_PIDGEY_TOKEN`. No SMTP setting and no
`KERGHAN_EMAIL_FROM` is read. The URL and token are validated by building the `pidgey-client`
client at boot: a rejection fails boot, naming the two vars, without the token. The URL must be
HTTPS (the library also accepts plain HTTP on a loopback host).

### Timeouts

`KERGHAN_EMAIL_TIMEOUT_MS` bounds the SMTP phases for `native` (default `10000`), and each attempt
for `pidgey` (default `30000`, a positive integer). A `pidgey` send is also bounded to a fixed
45 s for the whole call, retries included. The proxy gives the admin "send recovery email" route,
which waits for the send, a longer timeout than that (see
[`architecture/proxy.md`](../architecture/proxy.md)).

## API

`MailService.sendEmail(params: SendEmailParams): Promise<SendEmailResult>`

- `SendEmailParams` — `{ to, subject, body, html?, from?, method? }`. `from` defaults to
  `KERGHAN_EMAIL_FROM`; `method` defaults to `KERGHAN_EMAIL_METHOD` (see **Send methods**).
- `SendEmailResult` — `{ status: 'sent', method, messageId? }` (`pidgey` has no message id) or `{ status: 'skipped', method }`.
  `method` always names whichever `EmailMethod` was resolved, on both outcomes.
- When email is **disabled**, `sendEmail` never throws for that reason — it returns
  `{ status: 'skipped', method }` without touching a method/transport. An unknown `method` still
  throws even when disabled (see **Send methods**).
- When email is **enabled**, a send that the resolved method rejects (or that throws) **rejects**
  the promise. Best-effort swallowing is the caller's decision, not the module's.
- Guards: an empty `to` rejects with `mail: 'to' is required`; a `\r`/`\n` in `to`, `subject`, or
  the effective `from` rejects with `mail: header field contains a newline` (header-injection
  protection).

`MailService.sendEmailTemplate(params: SendEmailTemplateParams): Promise<SendEmailResult>`

- `SendEmailTemplateParams` — `{ to, template, variables, from?, method? }`. `from` / `method`
  behave exactly as in `SendEmailParams`; `template` names a directory under
  `backend/src/mail/templates/` and `variables` are interpolated into its `{{placeholder}}`
  slots (see **Templates** below).
- Shares `sendEmail`'s send path: same method resolution, the same header guards (applied to the
  **rendered** subject), the same failure logging, and the same `SendEmailResult`.
- When email is **disabled** it returns `{ status: 'skipped', method }` **without rendering the
  template** — so an unknown template or a missing variable only rejects when mail is
  **enabled**. An unknown `method` still throws disabled or not.

## Send methods

Delivery is abstracted behind the `EmailMethod` interface (`mail.method.ts`): one async
`deliver({ from, to, subject, text, html })` resolving to `{ messageId? }` or rejecting.
The registry is a plain object keyed by method name, injected into `MailService` as
`MAIL_METHODS`. It holds **one** entry: the configured method.

- **`native`** (`NativeEmailMethod`, the default) — delivers through the injected nodemailer
  `Transporter`; a `sendMail` result with an empty `accepted` and a non-empty `rejected` throws
  `mail: recipient rejected: <addrs>`.
- **`pidgey`** (`PidgeyEmailMethod`, `pidgey-email.method.ts`) — delivers through a Pidgey with
  `pidgey-client` (guides in [`external/pidgey-nodejs/`](../external/pidgey-nodejs/README.md)).
  Sends `to`, `subject`, `text` and `html` only: Pidgey decides the `From:` address, so `from` is
  ignored. It returns no message id. Retries and idempotency keys are the library's defaults, so a
  retry never duplicates an email; errors are thrown as they are. The application identifies
  itself as `kerghan/<version>`.
- **`KERGHAN_EMAIL_METHOD`** selects the method (`native` when unset/blank); `mail.config.ts`
  validates it against the known-method-names list (`MAIL_METHOD_NAMES` in `mail.tokens.ts`). An
  unknown configured value throws at boot.
- `SendEmailParams.method` names the method of one call. `MailService.sendEmail` resolves
  `method = params.method ?? config.method` and validates it against the registry **before** the
  disabled short-circuit and before any transport work — any method other than the configured one
  throws `mail: unknown method: <name>`, disabled or not.

## Templates

- **Location** — `backend/src/mail/templates/<name>/`: `subject.txt` (required), `body.txt`
  (required), `body.html` (optional).
- **Discovery** — a boot-time directory scan (`template-registry.ts`'s `buildTemplateRegistry`)
  reads each `<name>/` into a frozen raw (pre-interpolation) record, provided as `MAIL_TEMPLATES`
  from `mail.module.ts`. The module resolves the templates directory relative to its own compiled
  location (`import.meta.url`), and `nest-cli.json`'s `compilerOptions.assets` copies
  `mail/templates/**` into `dist/` so the scan works under `node dist/main.js` too.
- **Boot behaviour** — a template directory missing `subject.txt` or `body.txt` **fails boot**,
  naming the missing file. An empty or absent `templates/` directory is **not** an error (empty
  registry). `password-recovery` is the first shipped template (see **Shipped templates**
  below). The subject's single trailing newline is stripped so it never trips the
  header-injection guard.
- **Shipped templates**
  - `password-recovery` — subject `Reset your Kerghan password`; the only variable is
    `{{resetUrl}}` (on its own line so mail clients linkify it); no `body.html`. Consumed by
    `auth/events/password-recovery-requested.listener.ts` (best-effort, on
    `password-recovery.requested`) and `Auth`'s `AdminService.sendRecoveryEmail` (synchronous),
    both via `sendEmailTemplate`.
- **Rendering** — `renderTemplate(registry, name, variables)` (pure, `render-template.ts`) →
  `{ subject, text, html? }`. `{{variable}}` placeholders (whitespace inside the braces
  tolerated) are interpolated; a placeholder with no matching key **throws**, naming the template
  and key; extra keys are ignored. Substituted values are HTML-escaped (`& < > " '`) in
  `body.html` **only**, and inserted verbatim in `subject.txt` / `body.txt`. `html` is present in
  the result only when the template defines a `body.html`. The template owns the subject.

## Logging

- Boot: one `log` line stating `enabled` (with the method and the host) or `disabled` — never the
  whole config object, which holds the SMTP password or the Pidgey token.
- Per call, when disabled: one `debug` line with the recipient, resolved `method`, and either the
  `subject` (`sendEmail`) or the `template` name (`sendEmailTemplate`, which skips before
  rendering).
- On send failure: one `error` line with the recipient, subject, resolved `method` and reason,
  plus the error's `code`, `statusCode` and `possiblySent` when it has them. Message
  `body`/`html`, credentials, the response body and the error object are never logged.

## Testing

- `mail/tests/mail.config.spec.ts` — unit specs for `buildMailConfig`: disabled/enabled
  resolution, required-var validation per method (including `KERGHAN_EMAIL_METHOD`), the
  port/TLS/auth/timeout mapping and the timeout defaults, with a fake `ConfigService`.
- `mail/tests/mail.method.spec.ts` — unit specs for `NativeEmailMethod.deliver`: the `sendMail`
  call shape, the resolved `messageId`, and the recipient-rejection throw.
- `mail/tests/pidgey-email.method.spec.ts` — unit specs for `PidgeyEmailMethod.deliver` with a
  mocked client: the message fields, the abort signal, no message id, and errors passed through.
- `mail/tests/mail.methods.spec.ts` — unit specs for `createMailMethods` (single-entry registry,
  client construction, the configuration error without the token) and `logMailState`. No real
  send is made.
- `mail/tests/mail.service.error-log.spec.ts` — unit specs for the error fields of the failure
  log, with no body leaked.
- `mail/tests/mail.service.entry-points.spec.ts` — unit specs for the behaviors shared by
  `sendEmail` and `sendEmailTemplate` (each case runs against both): `from`/`method` override,
  the debug line before sending, the disabled skip path, the unknown-method throw (both enabled
  and disabled), and delivery-failure logging (asserting the bodies are not leaked).
- `mail/tests/mail.service.send-email.spec.ts` — unit specs for `sendEmail`: the delivered
  message fields, the `from` fallback, delivery rejection with non-leaking failure logs,
  recipient rejection, and the `to`/header-injection guards.
- `mail/tests/mail.service.send-email-template.spec.ts` — unit specs for `sendEmailTemplate`:
  render + delegate, unknown template, missing variable, the header-injection guard on the
  rendered subject, and disabled-skips-before-rendering.
- `mail/tests/support/mail-service-harness.ts` — shared by the `MailService` specs and reusable
  by other mail specs. It exports the fixtures (`enabledConfig`, `disabledConfig`, `validParams`,
  `templates`, `templateParams`, `entryPoints`) and `useMailServiceHarness()`. Call the latter
  inside a `describe`: it creates fresh `deliver`/`methods`/`logger` mocks before each test,
  restores mocks after each one, and exposes them along with
  `makeService(config, methods?, templates?)`. Read the mocks through the returned object
  (`harness.deliver`) inside tests or hooks; do not destructure them, as they are replaced on
  every test.
- `mail/tests/render-template.spec.ts` — unit specs for `renderTemplate` against a synthetic
  in-memory registry: verbatim vs. HTML-escaped substitution, spaced placeholders, missing
  variable / unknown template throws, ignored extra keys, and the absent-`html` branch.
- `mail/tests/password-recovery.template.spec.ts` — unit specs that render the real on-disk
  `password-recovery` template (via `buildTemplateRegistry` + `renderTemplate`) from
  `{ resetUrl }`: registry key present, static subject, the URL on its own line, the two
  reassurance sentences present, no `html`, and the missing-`resetUrl` throw.
- `mail/tests/template-registry.spec.ts` — unit specs for `buildTemplateRegistry` over a
  `tests/fixtures/` template tree: keying, trailing-newline strip, verbatim bodies, the
  optional-`html` branch, frozen output, the missing-`body.txt` throw, and the
  empty/absent-directory branches.
