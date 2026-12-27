# Limits And Compatibility

**Minimum version:** `pidgey-client` `0.1.0` on Node.js 22.12 or later.

This page states what you can count on when you upgrade the library, the server or Node.js.
It is written from the side of the library; the promise of the API itself is in [limits and compatibility of the API guide](../pidgey-api/limits-and-compatibility.md).

## Prerequisites

| Requirement | Detail |
| --- | --- |
| The package installed | See [Quick Start of the hub](./README.md#quick-start). |
| Node.js 22.12 or later | See [Node.js](#nodejs). |

## Quick Start

The library exports its version:

```js
import { VERSION } from 'pidgey-client';

console.log(VERSION);
```

Expected output:

```text
0.1.0
```

## Versioning

The library follows semantic versioning on `0.x`: a breaking change bumps the minor (`0.1.x` to `0.2.0`), anything else bumps the patch. Its version is independent from the version of your Pidgey.

| Change | Breaking |
| --- | --- |
| Removing or renaming an export, an option or a `PidgeyError` field | yes |
| Changing a default | yes |
| Retrying **more** cases | yes |
| Changing a client-local code | yes |
| Narrowing or removing the loopback exemption for `http://` | yes |
| Raising the Node.js floor | yes |
| A new export, option or `PidgeyError` field | no |
| A new client-local code | no |
| A case that is no longer retried | no |
| A new opt-in | no |

While the library is on `0.x`, a range such as `^0.1.0` stays within the `0.1` line.

**Do not:** write code that breaks on a new field or a new code.

## Server compatibility

| Capability | Needs |
| --- | --- |
| Sending | Any Pidgey that serves `POST /v1/messages`. |
| Choosing the sender with `integration` | A Pidgey with support for the field. An older one ignores it and sends through the usable integration with the lowest id. |
| Retries that cannot duplicate a message | A Pidgey that honours `Idempotency-Key`. The library always sends the header; an older Pidgey ignores it, so sending still works but a retried attempt may deliver twice. |
| An old Pidgey with the default options | Only failures that delivered nothing are retried by default, see [Retries](./errors.md#retries). |

The library never calls `GET /v1/openapi.json` at runtime, so a Pidgey without that route works.

**Do not:** turn on `retryAmbiguous` against a Pidgey you do not know to honour the header.

## Node.js

| Item | Statement |
| --- | --- |
| Floor | Node.js 22.12. Older releases, Node.js 20 included, are not supported. |
| Newer majors | Expected to work. |
| Modules | ESM. A CommonJS module can `require('pidgey-client')` on a supported Node.js. |
| Dependencies | No runtime dependency. |

## Forward compatibility

| What the server does | What the library does |
| --- | --- |
| Adds a field to the success body | Passes the body through, so you receive it. |
| Adds an `SMTP_*` code | The code follows its status: it is retried only on `503` or `504`, and on `504` only with `retryAmbiguous: true`. |
| Adds any other code | Surfaces it as received, and does not retry it. |
| Adds a request field | Nothing: the body is a whitelist of the message fields the release knows, so a new field needs a release of the library. |

The server side of this is the additive-only guarantee of `/v1`, see [compatibility of v1](../pidgey-api/limits-and-compatibility.md#compatibility-of-v1).

## Quick reference

| Topic | Value |
| --- | --- |
| Versioning | `0.x`: breaking changes bump the minor |
| Server | Any Pidgey with `POST /v1/messages` |
| Duplicate-free retries | Need `Idempotency-Key` support |
| Node.js | 22.12 or later |
| New request fields | Need a library release |

## Limitations

- The size limits and the features missing from `/v1` apply to the library too: see [message limits](../pidgey-api/limits-and-compatibility.md#message-limits).
- A response body over 64 KiB is refused with `INVALID_RESPONSE`.
- The library is meant for server-side code; there is no browser build, see [browsers and CORS](../pidgey-api/limits-and-compatibility.md#browsers-and-cors).

[← Back to the index](./README.md)
