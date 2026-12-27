# Idempotency

**Minimum version:** `pidgey-client` `0.1.0` on Node.js 22.12 or later.

The library sends an idempotency key with every call, so that its own retries do not deliver a message twice.
This page covers the key you may give yourself and how to read a replayed answer.
How the server treats a key is described in [idempotency of the API guide](../pidgey-api/idempotency.md).

## Prerequisites

| Requirement | Detail |
| --- | --- |
| A working send | See [Sending a message](./sending.md#quick-start). |
| A Pidgey that honours `Idempotency-Key` | An older Pidgey ignores the header, so a retried attempt may deliver twice, see [Server compatibility](./limits-and-compatibility.md#server-compatibility). |
| The token in `process.env.PIDGEY_TOKEN` | See [Authentication](./authentication.md). |

## Quick Start

Give two calls the same key to make them one send:

```js
import { PidgeyClient } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });
const message = { to: 'alice@example.com', subject: 'Order 1042 confirmed', text: 'We received your order.' };
const options = { idempotencyKey: 'order-1042-confirmation' };

console.log(await client.send(message, options));
console.log(await client.send(message, options));
```

Expected output (the first run with this key):

```text
{
  status: 'sent',
  smtp: { code: 250, message: '2.0.0 Ok: queued as 2uqWTrQHemsamqbkoOh4x4' },
  replayed: false
}
{
  status: 'sent',
  smtp: { code: 250, message: '2.0.0 Ok: queued as 2uqWTrQHemsamqbkoOh4x4' },
  replayed: true
}
```

The second call sent nothing: it got the answer of the first one again.

## Which key is sent

| Case | Key sent |
| --- | --- |
| `send(message, { idempotencyKey })` | Yours. |
| `send(message)` | A `crypto.randomUUID()`, generated once per `send` call. |

Every attempt of one call reuses the same key and the same body. Two separate calls without a key of yours get two different keys, so they are two sends. To make a send safe to repeat from your own code, a queue or another process, derive the key from what you are sending, store it with the message and pass it every time.

**Do not:** build a new key when you repeat a send; a new key means a new message.

## The idempotencyKey option

Your key must be a string of 1 to 255 characters, each in the range `0x21` to `0x7E`: printable ASCII without spaces. This is the syntax the server accepts. A key outside it rejects with `CLIENT_CONFIGURATION` before any request:

```js
import { PidgeyClient, PidgeyError } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });

try {
  await client.send(
    { to: 'alice@example.com', subject: 'Hello', text: 'Hi!' },
    { idempotencyKey: 'order 1042' }, // a space is not allowed
  );
} catch (error) {
  if (!(error instanceof PidgeyError)) throw error;
  console.log(error.code, error.possiblySent);
  console.log(error.message);
}
```

Expected output:

```text
CLIENT_CONFIGURATION false
idempotencyKey must be 1 to 255 printable ASCII characters (0x21-0x7E).
```

**Do not:** put personal data or a secret in a key.

## Replayed answers

A result with `replayed: true` means: a stored answer was replayed, nothing was sent by this call. A result with `replayed: false` is the answer of a send made for this call.

How long a key is remembered, who shares it, what is stored and the answers `422` and `409` of a key used wrongly are rules of the server: see [the header](../pidgey-api/idempotency.md#the-idempotency-key-header) and [what is stored](../pidgey-api/idempotency.md#what-is-stored-and-what-releases-the-key) in the API guide. A stored failure comes back as a [`PidgeyError`](./errors.md), as the first answer did.

| Scenario | Option |
| --- | --- |
| One call, and you only want its own retries to be safe | Pass no key. |
| Your code may call `send` again for the same message | Pass your own `idempotencyKey` and reuse it. |
| You changed the message | Use a new key. |

**Do not:** count a replayed result as a second delivery.

## Quick reference

| Item | Value |
| --- | --- |
| Option | `send(message, { idempotencyKey })` |
| Default key | `crypto.randomUUID()`, one per `send` call |
| Accepted syntax | 1 to 255 characters, `0x21` to `0x7E` |
| Retries of one call | Same key, same body |
| Replay marker | `result.replayed` |

## Limitations

- The library does not persist keys: a key that must survive a restart is yours to store.
- The library cannot tell whether a server honours the header.
- A key cannot turn an unknown delivery into a known one, see [the limit of the mechanism](../pidgey-api/idempotency.md#the-limit-of-the-mechanism).

[← Back to the index](./README.md)
