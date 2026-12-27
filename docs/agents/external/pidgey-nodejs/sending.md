# Sending A Message

**Minimum version:** `pidgey-client` `0.1.0` on Node.js 22.12 or later.

`send` is the single operation of the library: one call, one email to one recipient.
This page covers its arguments, every option of the client, the result, timeouts and aborts.
The rules of the request itself are in [sending a message in the API guide](../pidgey-api/sending-a-message.md).

## Prerequisites

| Requirement | Detail |
| --- | --- |
| An API token with scope `send` | See [Authentication](./authentication.md). The examples read it from `process.env.PIDGEY_TOKEN`. |
| An active SMTP connection | Configured and activated for your organization in the admin UI. |
| A reachable Pidgey over HTTPS | The examples use `https://pidgey.example.com`; replace it with your own host. |

## Quick Start

```js
import { PidgeyClient } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });

const result = await client.send({
  to: 'alice@example.com',
  subject: 'Your order shipped',
  text: 'Your order #1042 is on its way.',
  html: '<p>Your order <strong>#1042</strong> is on its way.</p>',
  cc: 'bob@example.com', // not a field of a message: dropped
});

console.log(result);
```

Expected output:

```text
{
  status: 'sent',
  smtp: { code: 250, message: '2.0.0 Ok: queued as 40bW4DgC0woQGzxQND2Siw' },
  replayed: false
}
```

## The send call

`client.send(message, { signal, idempotencyKey })` returns a promise. The second argument is optional.

| Argument | Content |
| --- | --- |
| `message` | An object with the fields below. |
| `signal` | An `AbortSignal` that cancels the call, see [Aborting a call](#aborting-a-call). |
| `idempotencyKey` | Your own key for this send, see [Idempotency](./idempotency.md). |

| Field of `message` | Required by the API | Content |
| --- | --- | --- |
| `to` | yes | The recipient. |
| `subject` | yes | The subject. |
| `text` | one of `text` or `html` | The plain-text body. An empty string counts as absent. |
| `html` | one of `text` or `html` | The HTML body. An empty string counts as absent. |
| `integration` | no | The slug of one of your token's integrations to send through. Needs a release newer than `0.1.0`. |

Only these five fields are sent; any other key of `message` is dropped without an error. The values are not validated by the library: the API is the only validator, and a refusal comes back as a [`PidgeyError`](./errors.md). The rules of the values, the size limits and the request headers are in [sending a message in the API guide](../pidgey-api/sending-a-message.md#sending-one-message).

With `integration` you choose the sender, among the integrations linked to your token:

```js
await client.send({ to: 'alice@example.com', subject: 'Your invoice', text: 'Your invoice is ready.', integration: 'billing' });
```

The values it accepts and the answers it can get are in [choosing the integration](../pidgey-api/sending-a-message.md#choosing-the-integration).

**Warning:** `pidgey-client` `0.1.0` drops the field, and a Pidgey that predates it ignores it. In both cases the message is still sent, through the usable integration with the lowest id.

Without a body:

```js
import { PidgeyClient, PidgeyError } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });

try {
  await client.send({ to: 'alice@example.com', subject: 'Your order shipped', text: '' });
} catch (error) {
  if (!(error instanceof PidgeyError)) throw error;
  console.log(error.statusCode, error.code);
  console.log(error.details);
}
```

Expected output:

```text
400 VALIDATION_FAILED
[ 'text or html is required' ]
```

A mistake in the arguments themselves (a `message` that is not an object, a `signal` that is not an `AbortSignal`, a malformed key) rejects with `CLIENT_CONFIGURATION` before any request.

**Do not:** assume an extra field such as `cc` had an effect because the call succeeded.

## Options

Options are given once, to `new PidgeyClient(options)`. They are checked at once: an invalid one throws a `PidgeyError` with the code `CLIENT_CONFIGURATION` before any request. An option left `undefined` takes its default.

| Option | Required | Default | Rule |
| --- | --- | --- | --- |
| `token` | yes | none | A string with at least one non-whitespace character. See [Authentication](./authentication.md#the-token-option). |
| `baseUrl` | yes | none | An absolute URL with the scheme `http` or `https`. A trailing slash is removed and a path prefix is kept: `https://pidgey.example.com/mail/` sends to `https://pidgey.example.com/mail/v1/messages`. |
| `allowInsecureHttp` | no | `false` | A boolean. See [Cleartext transport](./authentication.md#cleartext-transport). |
| `timeoutMs` | no | `30000` | A positive integer: the time limit of one attempt, in milliseconds. |
| `maxRetries` | no | `2` | A non-negative integer: retries after the first attempt, so a call makes at most `maxRetries + 1` attempts. `0` makes exactly one. |
| `retryAmbiguous` | no | `false` | A boolean: also retry the failures that may have delivered the message. See [Retries](./errors.md#retries). |
| `retryDelayMs` | no | `500` | A non-negative integer: the base of the wait between attempts, in milliseconds. See [Retries](./errors.md#retries). |
| `application` | no | none | Your application, as one `name/version` product of at most 100 characters. See [Identifying your application](#identifying-your-application). Needs `0.3.0` or newer. |

A client keeps no state between calls, so one instance serves concurrent `send` calls.

**Do not:** build a new client for every message.

## Identifying your application

From `0.3.0`, every request identifies the library in its `User-Agent` header, as `pidgey-client-node/<version>`, and Pidgey logs it with each send for diagnostics. With `application` your own product goes first, so a failure in the server's logs can be traced to your application:

```js
import { PidgeyClient } from 'pidgey-client';

const client = new PidgeyClient({
  token: process.env.PIDGEY_TOKEN,
  baseUrl: 'https://pidgey.example.com',
  application: 'billing-worker/1.4.0', // User-Agent: billing-worker/1.4.0 pidgey-client-node/<version>
});

const result = await client.send({ to: 'alice@example.com', subject: 'Hello', text: 'Hi!' });

console.log(result.status);
```

Expected output:

```text
sent
```

The name and the version are separated by one `/`, and each uses letters, digits and ``!#$%&'*+-.^_`|~``. The version need not be `N.N.N`, but the server logs the client version only in that form, and only for the clients it knows. Anything else, such as a space, a second product, a comment or `null`, throws `CLIENT_CONFIGURATION`; nothing is trimmed.

**Do not:** put a token, a password, an address or any other secret or personal data in `application`: it is written to the server's logs.

## The result

On success `send` resolves with the body of the API exactly as returned, plus `replayed`.

| Field | Content |
| --- | --- |
| `status` | `sent`. |
| `smtp` | `{ code, message }`: the final reply of the SMTP server. Do not parse the message. |
| `replayed` | `true` when a stored answer was replayed and nothing was sent by this call, see [Idempotency](./idempotency.md#replayed-answers). `false` otherwise. |

The library does not require fields the API does not promise: a `200` without `smtp` resolves with the body unchanged, and a new response field reaches you as it is.

A success means the SMTP server accepted the message, not that it reached the inbox.

**Do not:** fail on a field you do not know.

## Timeouts

`timeoutMs` bounds **each attempt**, not the whole call. With the default options a call can take about 91.5 s in the worst case: three attempts of 30 s each, plus waits of 0.5 s and 1 s. To bound the whole call, pass a signal of your own, such as `AbortSignal.timeout(ms)`:

```js
import { PidgeyClient } from 'pidgey-client';

const client = new PidgeyClient({
  token: process.env.PIDGEY_TOKEN,
  baseUrl: 'https://pidgey.example.com',
  timeoutMs: 10_000, // each attempt
});

const result = await client.send(
  { to: 'alice@example.com', subject: 'Hello', text: 'Hi!' },
  { signal: AbortSignal.timeout(20_000) }, // the whole call
);

console.log(result.status);
```

Expected output:

```text
sent
```

When that signal fires, the call rejects with `ABORTED`. An attempt that runs out of `timeoutMs` is a `NETWORK_ERROR` instead, with `possiblySent: true`.

**Do not:** use a timeout of a few seconds in production; the request waits for the SMTP server, and cutting a slow send short leaves its delivery unknown.

## Aborting a call

A fired signal rejects the call with the code `ABORTED`, is never retried and also cancels a pending wait between attempts.

| When the signal fires | `possiblySent` |
| --- | --- |
| Already aborted when `send` is called | `false`: no request is made. |
| While a request is in flight | `true`: the message may have been delivered. |
| During a wait between attempts, after an attempt that may have delivered the message | `true`. |
| During a wait between attempts, after only failures that delivered nothing | `false`. |

```js
import { PidgeyClient, PidgeyError } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });
const message = { to: 'alice@example.com', subject: 'Hello', text: 'Hi!' };

const report = (error) => {
  if (!(error instanceof PidgeyError)) throw error;
  console.log(error.code, error.possiblySent);
};

// Aborted before the call: nothing was sent.
await client.send(message, { signal: AbortSignal.abort() }).catch(report);

// Aborted while the request is in flight: it may have been delivered.
const controller = new AbortController();
const pending = client.send(message, { signal: controller.signal });
controller.abort();
await pending.catch(report);
```

Expected output:

```text
ABORTED false
ABORTED true
```

**Do not:** read an abort as "not sent"; check `possiblySent`.

## Connections

Connections are reused through the dispatcher of the global `fetch` of Node.js, with its default keep-alive. The library does not manage a pool of its own. To tune connections, use `setGlobalDispatcher` of the `undici` package, which applies to every `fetch` of the process, not only to Pidgey.

**Do not:** expect a per-client connection setting; there is none.

## Quick reference

| Task | Code or option |
| --- | --- |
| Send | `await client.send({ to, subject, text, html })` |
| Choose the sender | `send({ to, subject, text, integration })` |
| Use your own key | `send(message, { idempotencyKey })` |
| Bound one attempt | `timeoutMs` |
| Bound the whole call | `send(message, { signal: AbortSignal.timeout(ms) })` |
| Cancel | `send(message, { signal: controller.signal })` |
| Detect a replay | `result.replayed` |
| Identify your application | `new PidgeyClient({ token, baseUrl, application: 'name/version' })` |

## Limitations

- One recipient per call. No `cc`, `bcc`, `from` override, attachments or templates; see [limits of the API](../pidgey-api/limits-and-compatibility.md#features-that-are-not-in-v1).
- There is no option for an overall deadline; use a signal.
- There is no option to replace `fetch`.
- There is no way to query a message after it was sent.

[← Back to the index](./README.md)
