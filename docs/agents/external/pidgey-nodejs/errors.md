# Errors

**Minimum version:** `pidgey-client` `0.1.0` on Node.js 22.12 or later.

Every failure of `send`, and every mistake in the configuration, is a `PidgeyError`.
This page covers its fields, the codes the library adds, what `possiblySent` means and what is retried.
What each code of the server means is listed in [errors of the API guide](../pidgey-api/errors.md#statuses-of-post-v1messages).

## Prerequisites

| Requirement | Detail |
| --- | --- |
| A configured client | See [Sending a message](./sending.md#quick-start). |
| The token in `process.env.PIDGEY_TOKEN` | See [Authentication](./authentication.md). |
| A reachable Pidgey over HTTPS | The examples use `https://pidgey.example.com`; replace it with your own host. |

## Quick Start

Catch `PidgeyError` and read `code`. Here no SMTP connection is available for the token:

```js
import { PidgeyClient, PidgeyError } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });

try {
  await client.send({ to: 'alice@example.com', subject: 'Hello', text: 'Hi!' });
} catch (error) {
  if (!(error instanceof PidgeyError)) throw error;
  console.log(error.statusCode, error.code, error.possiblySent);
  console.log(error.message);
  console.log(JSON.stringify(error)); // no body, no bodyTruncated
  console.log(error.body); // read on purpose
  console.log(error.bodyTruncated);
}
```

Expected output (with `PIDGEY_TOKEN` holding a token with no SMTP connection available, for example of an organization without an active one):

```text
409 NO_SMTP_CONNECTION false
No SMTP connection is available for this API token
{"message":"No SMTP connection is available for this API token","name":"PidgeyError","code":"NO_SMTP_CONNECTION","possiblySent":false,"statusCode":409}
{"error":{"code":"NO_SMTP_CONNECTION","message":"No SMTP connection is available for this API token"},"statusCode":409,"timestamp":"2026-12-02T22:55:58.845Z"}
false
```

A send that names an [`integration`](./sending.md#the-send-call) your token is not linked to rejects with `statusCode` `422` and the code `UNKNOWN_INTEGRATION`. It is never retried.

**Do not:** branch on `error.message`; branch on `error.code`.

## The PidgeyError fields

`PidgeyError` extends `Error`, with the `name` `PidgeyError`. These are the six fields to read:

| Field | Presence | Content |
| --- | --- | --- |
| `code` | always | The `error.code` of the API, or a [client-local code](#client-local-codes). |
| `message` | always | A human-readable description. It never contains the token. |
| `statusCode` | when there was an HTTP response | The status of the answer. |
| `details` | when the API sends validation details | An array with one entry per failed rule. |
| `smtp` | when the API sends the reply of the SMTP server | `{ code, message }`. |
| `possiblySent` | always | Whether the message may have been delivered, see [possiblySent](#possiblysent). |

An optional field that does not apply is absent from the object, not set to `undefined`.

`message`, `code`, `statusCode`, `details`, `smtp`, `possiblySent` and `name` are enumerable, so `JSON.stringify(error)` and `{ ...error }` keep the message, while `body` and `bodyTruncated` are not.

Two more fields are deliberately **not** enumerable, so `JSON.stringify(error)` and loggers that list the fields of an object leave them out. Reading them is a deliberate act. Both are read-only and set only when the text of a response was read:

| Field | Content |
| --- | --- |
| `body` | The text of the response, with the token redacted and cut to 4 KiB. |
| `bodyTruncated` | `true` when `body` was cut. |

Printing the client itself is safe too: `console.log(client)` does not show the token.

A refused value comes with `details`:

```js
import { PidgeyClient, PidgeyError } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });

try {
  await client.send({ to: 'not-an-address', subject: 'Hello', text: 'Hi!' });
} catch (error) {
  if (!(error instanceof PidgeyError)) throw error;
  console.log({ ...error });
}
```

Expected output:

```text
{
  message: 'to must be an email',
  name: 'PidgeyError',
  code: 'VALIDATION_FAILED',
  possiblySent: false,
  statusCode: 400,
  details: [ 'to must be an email' ]
}
```

**Do not:** write `error.body` to a log by habit; it holds whatever the other side answered.

## Client-local codes

Some failures have no answer of the API to take a code from. The library gives them its own:

| Code | Meaning |
| --- | --- |
| `CLIENT_CONFIGURATION` | An invalid option, message argument, signal or idempotency key. No request was made. |
| `NETWORK_ERROR` | No usable answer: a failure of the connection, or an attempt that ran out of `timeoutMs`. |
| `INVALID_RESPONSE` | The answer is not what the API sends: no error envelope, a success body that is not a JSON object, a body over 64 KiB or a redirect. |
| `ABORTED` | Your `signal` fired, see [Aborting a call](./sending.md#aborting-a-call). |

New client-local codes may be added in a minor release, and the server may add codes of its own. Do not treat the codes you know as a closed set: give your handler a default branch.

An invalid option throws from the constructor:

```js
import { PidgeyClient, PidgeyError } from 'pidgey-client';

try {
  new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com', maxRetries: -1 });
} catch (error) {
  if (!(error instanceof PidgeyError)) throw error;
  console.log(error.code, error.possiblySent);
  console.log(error.message);
}
```

Expected output:

```text
CLIENT_CONFIGURATION false
maxRetries must be a non-negative integer.
```

A fired signal rejects the call:

```js
import { PidgeyClient, PidgeyError } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });

try {
  await client.send({ to: 'alice@example.com', subject: 'Hello', text: 'Hi!' }, { signal: AbortSignal.abort() });
} catch (error) {
  if (!(error instanceof PidgeyError)) throw error;
  console.log({ ...error });
}
```

Expected output:

```text
{
  message: 'The call was aborted before any request was made.',
  name: 'PidgeyError',
  code: 'ABORTED',
  possiblySent: false
}
```

**Do not:** catch a `PidgeyError` and ignore the codes you did not expect.

## Redirects

A 3xx is never followed: following it would send your token to another host. The call rejects with `INVALID_RESPONSE`, keeping the `statusCode` of the redirect. Fix `baseUrl`.

```js
import { PidgeyClient, PidgeyError } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });

try {
  await client.send({ to: 'alice@example.com', subject: 'Hello', text: 'Hi!' });
} catch (error) {
  if (!(error instanceof PidgeyError)) throw error;
  console.log(error.code, error.statusCode, error.possiblySent);
  console.log(error.message);
}
```

Expected output (when the address in `baseUrl` answers with a `301` redirect):

```text
INVALID_RESPONSE 301 false
The API answered a redirect, which is not followed.
```

**Do not:** point `baseUrl` at an address that redirects.

## possiblySent

| Value | Meaning | Examples |
| --- | --- | --- |
| `true` | The call failed, but the message may have been delivered. | An attempt that timed out, a connection reset, an SMTP timeout or protocol error, a request still in progress under the same key, a `500`, a `5xx` answer without the error envelope, a success answer that cannot be read, an abort after the request left. |
| `false` | The library does not classify the failure as a possible delivery. | A refused option, a validation error, a refused connection, an unknown host, a TLS failure, a `4xx` answer without the error envelope, a redirect. |

A `500` (with or without the error envelope), any `5xx` answer without the error envelope (for example a proxy's gateway page) and a `5xx` answer with a body over 64 KiB report `true`. The server stores a `500` raised after the SMTP transaction started, because delivery cannot be ruled out, and the library cannot tell it from a `500` raised before the send; a gateway page can come from a proxy that gave up while Pidgey was still sending. A `4xx` answer without the envelope (or over 64 KiB) and a redirect report `false`: they come from something in front of Pidgey that refused the request before forwarding it. The rule reads the HTTP status, never the `statusCode` of the body. They are never retried.

| Answer | `code` | `possiblySent` |
| --- | --- | --- |
| A `500` with the error envelope | The envelope's `code` | `true` |
| A `5xx` without the error envelope, or with a body over 64 KiB | `INVALID_RESPONSE` | `true` |
| A `4xx` (or 1xx) without the error envelope, or with a body over 64 KiB | `INVALID_RESPONSE` | `false` |
| A redirect (3xx) | `INVALID_RESPONSE` | `false` |
| A `2xx` whose body is not a JSON object, or is over 64 KiB | `INVALID_RESPONSE` | `true` |

When a call made several attempts, `possiblySent` is `true` if **any** of them may have delivered the message, not only the last one.

| Scenario | Option |
| --- | --- |
| `possiblySent` is `false` and the cause is fixed | Send again. |
| `possiblySent` is `true` and you want to try again | Repeat with the same [`idempotencyKey`](./idempotency.md), or record the outcome as unknown. |

**Do not:** send again under a new key when `possiblySent` is `true`, unless a duplicate is acceptable.

## Retries

`send` retries on its own. Which failures it retries depends on their category:

| Category | What it is | Retried |
| --- | --- | --- |
| Transient | A temporary failure that delivered nothing, on the network or at the SMTP server. | By default, up to `maxRetries` times. |
| Ambiguous | A temporary failure that may have delivered the message: a timeout or a lost connection after the request left, or an SMTP timeout. | Only with `retryAmbiguous: true`, up to `maxRetries` times. |
| Everything else | A refusal that will not fix itself, an answer that cannot be trusted, a configuration mistake or your abort. | Never, whatever the options. |

Not every failure with `possiblySent: true` is in the ambiguous category: some, such as an SMTP protocol error, a `500`, an answer without the error envelope, an unreadable success answer or an abort, are never retried.

The code-by-code statement of this policy is in [building a client](../pidgey-api/building-a-client.md#decide-by-error-code): that table is the normative one, and the library ships it.

With `retryAmbiguous: true` you accept the risk of a duplicate email. It is off by default, so the default client never causes a duplicate. Turn it on only when an occasional duplicate is better than a lost message.

| Option | Effect on retries |
| --- | --- |
| `maxRetries` | Limits how many times a call retries. |
| `retryAmbiguous` | Adds the ambiguous category. |
| `retryDelayMs` | The wait before the first retry. It doubles before each further one, and every wait is capped at 8000 ms, the first included: `min(retryDelayMs * 2^(n-1), 8000)` before retry `n`. |

Their defaults and accepted values are in [Options](./sending.md#options). Every attempt sends the same body and the same key. When the retries run out, the call rejects with the error of the last attempt. For the total duration, see [Timeouts](./sending.md#timeouts).

**Do not:** wrap `send` in a retry loop of your own without reusing the same `idempotencyKey`.

## Quick reference

| Question | Read |
| --- | --- |
| What failed? | `error.code` |
| Which HTTP status? | `error.statusCode` |
| Which values were refused? | `error.details` |
| What did the SMTP server say? | `error.smtp` |
| Could it have been delivered? | `error.possiblySent` |
| What exactly came back? | `error.body`, `error.bodyTruncated` |

## Limitations

- The library has no hook or log of its retries: you see the outcome of the call only.
- A custom retry decision cannot be plugged in; you can turn retrying off with [`maxRetries`](./sending.md#options) and decide yourself.
- A serializer that lists every own property of an object, enumerable or not, includes `body`.

[← Back to the index](./README.md)
