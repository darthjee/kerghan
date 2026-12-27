# Limits And Compatibility

These are the limits to design your client around, and the promise `/v1` makes about changes.
Check them before you decide what your application sends and how it is deployed.

## Prerequisites

| Requirement | Detail |
| --- | --- |
| A reachable Pidgey over HTTPS | The examples use `https://pidgey.example.com`. For local development only, replace it with `http://localhost:8080`. |
| A Pidgey that serves `GET /v1/openapi.json` | For the contract download. |

## Quick Start

Download the machine-readable contract. No token is needed:

```bash
curl -sS -o openapi.json -w '%{http_code}\n' https://pidgey.example.com/v1/openapi.json
```

Expected output (the document is written to `openapi.json`):

```text
200
```

## Message limits

| Limit | Value | When exceeded |
| --- | --- | --- |
| Request body | 1 MiB for the whole request | `413 HTTP_413` |
| `subject` | 255 characters (UTF-8 characters, not bytes), no control characters | `400 VALIDATION_FAILED` |
| `text`, `html` | No limit of their own beyond the body limit | A message too large for the SMTP server answers `502 SMTP_REJECTED`. |
| Addresses | ASCII only: no `SMTPUTF8`, no Unicode local part, no internationalized domain name. `to` is at most 255 characters. | `400 VALIDATION_FAILED` |
| Recipients | Exactly one, in `to` | Send one request per recipient, each with its own `Idempotency-Key`. |
| `Idempotency-Key` | 1 to 255 printable ASCII characters, kept 24 hours | `400 VALIDATION_FAILED` for a bad format. |

See the two [subject length](./sending-a-message.md#subject-length) examples and the [oversized body](./sending-a-message.md#request-size-and-format) example.

**Do not:** assume a message that fits in 1 MiB is accepted by every SMTP server.

## Features that are not in v1

| Feature | Behaviour |
| --- | --- |
| `cc`, `bcc` | Not supported; the field is silently ignored. |
| `reply_to`, custom headers | Not supported; silently ignored. |
| `from` override or display name | Not supported; `From:` comes from the active SMTP connection. |
| Multiple recipients | Not supported. |
| Attachments | Not supported. |
| Templates | Not supported. |

**Do not:** send these fields and rely on the `200`.

## Rate limits

`/v1` has **no rate limit** in v1. The only `429 TOO_MANY_REQUESTS` in Pidgey belongs to the test email of an SMTP connection in the admin side, not to sending. Your SMTP server may still limit you, typically as `503 SMTP_TEMPORARY_FAILURE` or `502 SMTP_REJECTED`. Pace bulk sends yourself.

**Do not:** wait for a `429` from `/v1` to slow down.

## Browsers and CORS

`/v1` is for server-side callers. There is no CORS for untrusted browser origins: a cross-site browser request is rejected (`403 FORBIDDEN`, `Cross-site request rejected` on a send), by design, because API tokens must not live in browsers. Server callers send no `Origin` header and are unaffected.

| Scenario | Option |
| --- | --- |
| A web page needs to trigger an email | Call your own backend, which calls Pidgey. |
| A server, job or script | Call Pidgey directly. |

**Do not:** ship a token in browser or mobile application code.

## Compatibility of v1

`/v1` is additive-only.

| Change | Where it can happen |
| --- | --- |
| New optional request field | `/v1` |
| New response field | `/v1` |
| New error code | `/v1` |
| Removing or renaming a field | Only in a `/v2`, with a new major line of the official clients |
| Changing a type, or the meaning of a status or code | Only in a `/v2`, with a new major line of the official clients |
| Making an optional field required | Only in a `/v2`, with a new major line of the official clients |

Your client must therefore ignore unknown response fields and handle an unknown error code by its HTTP status (see [Decide by error code](./building-a-client.md#decide-by-error-code)).

An older Pidgey may lack a capability: one that predates `Idempotency-Key` ignores the header, one that predates the [`integration` field](./sending-a-message.md#choosing-the-integration) ignores it and picks the sender itself, and the contract download needs a Pidgey that serves the route.

**Do not:** fail on a response field you do not know.

## The OpenAPI document

| Property | Value |
| --- | --- |
| Request | `GET /v1/openapi.json` (`HEAD` too) |
| Authentication | None. Credentials are ignored: a Bearer header, valid or not, and a session cookie are not checked. |
| Success | `200`, `Content-Type: application/json`, an OpenAPI 3.1 document |
| `info.version` | The version of the contract, not of the Pidgey you are calling |
| Other methods or paths | `404 NOT_FOUND` with the [error envelope](./errors.md#the-error-envelope) |

Even an invalid token gets the document. This is intended, not an authentication bypass: the route is public.

```bash
curl -sS -o openapi.json -w '%{http_code}\n' https://pidgey.example.com/v1/openapi.json -H 'Authorization: Bearer not-a-real-token'
```

Expected output:

```text
200
```

The document starts like this:

```bash
head -n 4 openapi.json
```

Expected output:

```text
{
  "openapi": "3.1.0",
  "info": {
    "title": "Pidgey public API",
```

Use it to generate your types. The retry and idempotency guidance is in this guide, not in the document alone.

**Do not:** fetch the document on every send; generate from it when you build your client.

## Quick reference

| Topic | Value |
| --- | --- |
| Body | 1 MiB |
| Subject | 255 characters |
| Addresses | ASCII only |
| Recipients | One |
| Rate limit on `/v1` | None |
| CORS for untrusted origins | None |
| Versioning | `/v1` additive-only; breaking changes need `/v2` |

## Limitations

- The limits above are fixed; there is no per-organization setting a client can change.
- Pidgey does not tell a client which capabilities it has; the OpenAPI document it serves is the best description of its `/v1`.

[← Back to the index](./README.md)
