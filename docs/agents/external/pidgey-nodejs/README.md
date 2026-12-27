# Using The Pidgey Node.js Client

**Minimum version:** `pidgey-client` `0.1.0` on Node.js 22.12 or later.

`pidgey-client` is the official Node.js library for sending email through a Pidgey.
This guide is for anyone calling a Pidgey from Node.js code.
It covers installing the package, authenticating, sending a message, using idempotency keys, reading failures and the compatibility you can count on.

## Table of Contents

- [Authentication](./authentication.md): how the library takes the token and protects it.
- [Sending a message](./sending.md): the `send` call, every option, the result, timeouts and aborts.
- [Idempotency](./idempotency.md): how a call avoids delivering the same message twice.
- [Errors](./errors.md): every field of `PidgeyError`, the client-local codes and what is retried.
- [Limits and compatibility](./limits-and-compatibility.md): versioning, supported servers and Node.js, and what may change.

## Prerequisites

| Requirement | Detail |
| --- | --- |
| A reachable Pidgey | Served over HTTPS. This guide uses `https://pidgey.example.com`; replace it with your own host. |
| An API token with scope `send` | See [how to obtain one](../pidgey-api/authentication.md). The examples read it from the environment variable `PIDGEY_TOKEN`. |
| An active SMTP connection | Configured and activated for your organization in the admin UI. It decides the `From:` address of every message. |
| Node.js 22.12 or later | With `npm`, or any package manager that installs from the npm registry. |

## Quick Start

Install the package:

```bash
npm install pidgey-client
```

You need a token already; [authentication of the API guide](../pidgey-api/authentication.md) explains how to get one.
Save this as `send.mjs`, with your own host and recipient, and run `node send.mjs`:

```js
import { PidgeyClient } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });

const result = await client.send({ to: 'alice@example.com', subject: 'Hello', text: 'Hi!' });

console.log(result);
```

Expected output:

```text
{
  status: 'sent',
  smtp: { code: 250, message: '2.0.0 Ok: queued as 6MvEW4tgldfqX9rvBhEOnU' },
  replayed: false
}
```

**Do not:** write the token in your source code; read it from the environment or a secret store.

## Quick reference

| Name | Purpose | Described in |
| --- | --- | --- |
| `token` | The API token the client sends. | [Authentication](./authentication.md#the-token-option) |
| `baseUrl` | The address of your Pidgey. | [Sending a message](./sending.md#options) |
| `allowInsecureHttp` | Opt-in for cleartext transport. | [Authentication](./authentication.md#cleartext-transport) |
| `timeoutMs` | The time limit of an attempt. | [Sending a message](./sending.md#options) |
| `maxRetries` | The number of retries. | [Sending a message](./sending.md#options) |
| `retryAmbiguous` | Retrying failures of unknown delivery. | [Errors](./errors.md#retries) |
| `retryDelayMs` | The pace of the retries. | [Errors](./errors.md#retries) |
| `application` | The name and version of your application, sent in `User-Agent`. | [Sending a message](./sending.md#identifying-your-application) |
| `PidgeyClient` | The client class. | [Sending a message](./sending.md) |
| `PidgeyError` | The class of every failure. | [Errors](./errors.md#the-pidgeyerror-fields) |
| `VERSION` | The version of the library, as a string. | [Limits and compatibility](./limits-and-compatibility.md#versioning) |

## TypeScript

The package ships its type declarations, generated from the `/v1` OpenAPI document. They type the argument of `send` (`SendMessageRequest`), its result (`SendMessageResponse` plus `replayed`) and the `details` and `smtp` fields of `PidgeyError`. No `@types` package is needed for `pidgey-client`; `process.env` is typed by `@types/node`, as in any TypeScript project on Node.js.

```ts
import { PidgeyClient } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN!, baseUrl: 'https://pidgey.example.com' });
const result = await client.send({ to: 'alice@example.com', subject: 'Hello', text: 'Hi!' });
const code: number = result.smtp.code;
console.log(code);
```

Expected output, once compiled and run:

```text
250
```

## Limitations

- Node.js 22.12 or later is required: it is the first 22.x release where `require(esm)` works without a flag.
- The package is ESM only, and so are the examples. A CommonJS module loads it with `require('pidgey-client')`, for which Node.js 22.12 prints an `ExperimentalWarning`.
- It sends email through `/v1` and does nothing else; see [Limits and compatibility](./limits-and-compatibility.md).

| Scenario | Option |
| --- | --- |
| You want to send a first message | Follow [Quick Start](#quick-start). |
| The constructor throws `CLIENT_CONFIGURATION` for an `http://` address | Read [Cleartext transport](./authentication.md#cleartext-transport). |
| A send failed and you wonder whether to try again | Read [Errors](./errors.md#retries). |
| You must bound the total time of a call | Read [Timeouts](./sending.md#timeouts). |
| You are about to upgrade the library | Read [Limits and compatibility](./limits-and-compatibility.md). |
