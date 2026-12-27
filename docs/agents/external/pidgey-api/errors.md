# Errors

Every failure of Pidgey answers the same JSON envelope.
This page explains the envelope, lists every status and code of `POST /v1/messages`, and says what to do about each.

## Prerequisites

| Requirement | Detail |
| --- | --- |
| A client that reads the body of non-2xx answers | The information you need is in `error.code`. |
| The sending request | See [Sending a message](./sending-a-message.md#sending-one-message). |

## Quick Start

Read `error.code` first, then the status. For example, sending with a token that has no SMTP connection available:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`409`):

```json
{
  "error": { "code": "NO_SMTP_CONNECTION", "message": "No SMTP connection is available for this API token" },
  "statusCode": 409,
  "timestamp": "2026-12-02T19:55:12.303Z"
}
```

Retrying does not help here. Pidgey sends only through an integration your token is linked to, and none of them is enabled and has an active SMTP connection. An administrator of your organization has to activate an SMTP connection for one of them in the admin UI. Then send again. A token's links are fixed: to reach another integration, create a [new token](./authentication.md#creating-a-token).

## The error envelope

A refused recipient shows the envelope with an SMTP reply:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"rejected@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`502`, from an SMTP server that refuses this recipient):

```json
{
  "error": {
    "code": "SMTP_REJECTED",
    "message": "The SMTP server rejected the recipient",
    "smtp": { "code": 550, "message": "5.1.0 Requested action not taken: mailbox unavailable" }
  },
  "statusCode": 502,
  "timestamp": "2026-12-02T19:55:25.294Z"
}
```

Read it like this: Pidgey reached the SMTP server, the server refused the recipient with its own reply `550`, and nothing was delivered. This is permanent: do not retry; check the address, and hand the `error.smtp` text to a human.

| Field | Type | Presence | Content |
| --- | --- | --- | --- |
| `error.code` | string | always | Upper-case code. Branch on this. |
| `error.message` | string | always | Human-readable message. Show or log it; do not branch on it. |
| `error.details` | array of strings | validation errors only | One entry per failed rule; `message` is the entries joined by `; `. |
| `error.smtp.code` | integer | SMTP failures, when a reply is available | The reply code of the SMTP server. |
| `error.smtp.message` | string | with `error.smtp.code` | The reply text of the SMTP server: printable ASCII, at most 512 characters. Do not parse it. |
| `statusCode` | integer | always | The HTTP status, repeated. |
| `timestamp` | string | always | ISO 8601 UTC with milliseconds. |

New codes may be added to `/v1`: handle a code you do not know by its HTTP status.

**Do not:** branch on `error.message` or on the reason phrase of the status line.

## Statuses of `POST /v1/messages`

| Status | Code | Meaning | What to do |
| --- | --- | --- | --- |
| `200` | none | Sent: the SMTP server accepted the message. | Done. |
| `401` | `UNAUTHORIZED` | `Invalid or revoked API token`. See [One answer for every refused token](#one-answer-for-every-refused-token). | Do not retry. Check the token; ask a human. |
| `403` | `FORBIDDEN` | The token lacks the `send` scope. Cannot happen with a token created through Pidgey today, since `send` is the only scope and is required. | Do not retry. Create a token with `send`. |
| `403` | `FORBIDDEN` | `Cross-site request rejected`: a browser request from another origin. | Do not retry. Call from a server, without `Origin`. |
| `400` | `BAD_REQUEST` | The body is not valid JSON, not valid UTF-8 or not a JSON object. | Do not retry. Fix the client. |
| `413` | `HTTP_413` | The body is over 1 MiB. Answered before validation, so no field errors come with it. | Do not retry. Send a smaller message. |
| `415` | `HTTP_415` | `Content-Type` is not `application/json` (or has a charset other than `utf-8`). | Do not retry. Fix the header. |
| `400` | `VALIDATION_FAILED` | Invalid field or invalid `Idempotency-Key`; see `error.details`. | Do not retry. Fix the request. |
| `422` | `IDEMPOTENCY_KEY_REUSED` | The key was used with another payload. | Do not retry. Use a new key for a new message. |
| `422` | `UNKNOWN_INTEGRATION` | The `integration` field names no integration linked to your token. The slug is not repeated in the answer. | Do not retry. Fix the slug, or use a token linked to that integration. |
| `409` | `IDEMPOTENCY_KEY_IN_USE` | A request with this key is still in progress. | Do not retry automatically. See [Idempotency](./idempotency.md#a-request-still-in-flight). |
| `409` | `NO_SMTP_CONNECTION` | No SMTP connection is available for this API token: no integration linked to it, or not the one named in `integration`, is enabled and has an active connection. | Do not retry. An administrator activates a connection for a linked integration in the admin UI, or you use a new token linked to a usable one. |
| `409` | `SMTP_INSECURE_CREDENTIALS` | The active connection has credentials but no encryption. | Do not retry. An administrator sets the encryption to `tls` or `ssl`. |
| `409` | `SMTP_HOST_NOT_ALLOWED` | The host of the active connection resolves to an address that is not allowed. | Do not retry. An administrator changes the host, or asks the operator of the Pidgey. |
| `409` | `SMTP_PASSWORD_UNREADABLE` | The stored SMTP password cannot be read. | Do not retry. An administrator enters the password again. |
| `502` | `SMTP_CONNECTION_FAILED` | Pidgey could not connect to the SMTP server. | Retry with backoff and the same key. |
| `502` | `SMTP_TLS_FAILED` | TLS negotiation with the SMTP server failed. | Do not retry. An administrator checks encryption and port. |
| `502` | `SMTP_AUTH_FAILED` | The authentication with the SMTP server failed. | Do not retry. An administrator checks the credentials. |
| `502` | `SMTP_REJECTED` | The SMTP server rejected the connection, sender, recipient or message. | Do not retry. A human reads `error.smtp`. |
| `502` | `SMTP_PROTOCOL_ERROR` | The SMTP server sent an invalid reply. Delivery unknown. | Do not retry. A human checks whether it arrived. |
| `503` | `SMTP_TEMPORARY_FAILURE` | The SMTP server is temporarily unavailable (a 4xx reply). | Retry with backoff and the same key. |
| `504` | `SMTP_TIMEOUT` | The SMTP server timed out. Delivery unknown. | Do not retry by default. See [Ambiguous outcomes](#ambiguous-outcomes). |
| `500` | `INTERNAL_ERROR` | `Internal server error`. | Do not retry. Report it to the operator; if it happened during sending, delivery cannot be ruled out. |
| `404` | `NOT_FOUND` | Wrong path or method (there is no `405`). | Do not retry. Fix the URL: `POST /v1/messages`. |

## One answer for every refused token

A missing header, a malformed header, an unknown token, a revoked token and a token of an organization with no approved user all produce **one indistinguishable answer**: `401`, `UNAUTHORIZED`, `Invalid or revoked API token`. Your client cannot know which one happened, so do not build logging or branching on the difference.

With no token:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`401`):

```json
{
  "error": { "code": "UNAUTHORIZED", "message": "Invalid or revoked API token" },
  "statusCode": 401,
  "timestamp": "2026-12-02T19:55:12.338Z"
}
```

With a revoked token in `PIDGEY_TOKEN`:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`401`):

```json
{
  "error": { "code": "UNAUTHORIZED", "message": "Invalid or revoked API token" },
  "statusCode": 401,
  "timestamp": "2026-12-02T19:55:12.320Z"
}
```

A human checks, in the admin UI, that the token is not revoked and that the organization has an approved user.

**Do not:** report "token revoked" to your users on a `401`; you only know the token was refused.

## SMTP codes

The messages are fixed text, part of the API. Text from the SMTP server appears only in `error.smtp.message`.

| Code | Status | `error.message` | `error.smtp` | Delivery ambiguous |
| --- | --- | --- | --- | --- |
| `SMTP_INSECURE_CREDENTIALS` | `409` | `The SMTP connection has credentials but no encryption; set encryption to tls or ssl` | absent | no |
| `SMTP_HOST_NOT_ALLOWED` | `409` | `The SMTP host resolves to an address that is not allowed` | absent | no |
| `SMTP_PASSWORD_UNREADABLE` | `409` | `The stored SMTP password could not be decrypted; set it again` | absent | no |
| `SMTP_CONNECTION_FAILED` | `502` | `Could not connect to the SMTP server` | absent | no |
| `SMTP_TLS_FAILED` | `502` | `TLS negotiation with the SMTP server failed`, possibly with a hint | the `STARTTLS` reply, if any | no |
| `SMTP_AUTH_FAILED` | `502` | see the variants below | depends on the variant | no |
| `SMTP_REJECTED` | `502` | see the variants below | present | no |
| `SMTP_TEMPORARY_FAILURE` | `503` | `The SMTP server is temporarily unavailable; try again later` | present | no |
| `SMTP_PROTOCOL_ERROR` | `502` | `The SMTP server sent an invalid reply` | absent | **yes** |
| `SMTP_TIMEOUT` | `504` | `The SMTP server timed out`, possibly with a hint | absent | **yes** |

`NO_SMTP_CONNECTION` (`409`, `No SMTP connection is available for this API token`) belongs to the same family of connection problems, without the prefix. No `503` carries a `Retry-After` header.

| `SMTP_REJECTED`: what was refused | `error.message` |
| --- | --- |
| The connection | `The SMTP server rejected the connection` |
| The sender | `The SMTP server rejected the sender` |
| A recipient | `The SMTP server rejected the recipient` |
| The message (including one too large for the server) | `The SMTP server rejected the message` |

| `SMTP_AUTH_FAILED`: situation | `error.message` | `error.smtp` |
| --- | --- | --- |
| The credentials were refused | `The SMTP server rejected the credentials` | present, if the server replied |
| The server offers no mechanism Pidgey supports | `The SMTP server offers no supported authentication mechanism` | absent |
| The server requires authentication and the connection has no credentials | `The SMTP server requires authentication` | present |

| Port and encryption mismatch | `error.message` |
| --- | --- |
| Port 465 with `tls` or `none`, timeout | `The SMTP server timed out; port 465 usually requires encryption ssl` |
| Port 587 with `ssl`, TLS failure | `TLS negotiation with the SMTP server failed; port 587 usually uses encryption tls` |
| Port 25 with `ssl`, TLS failure | `TLS negotiation with the SMTP server failed; port 25 usually uses encryption tls` |

## Ambiguous outcomes

`504 SMTP_TIMEOUT` and `502 SMTP_PROTOCOL_ERROR` mean that Pidgey does not know whether the message was delivered. Neither carries `error.smtp`. With an `Idempotency-Key`, the result is stored: a repeat with the same key replays it and does not send again, see [Idempotency](./idempotency.md#what-is-stored-and-what-releases-the-key).

Expected answer of a timeout (`504`; shape from the contract, not a captured run):

```json
{
  "error": { "code": "SMTP_TIMEOUT", "message": "The SMTP server timed out" },
  "statusCode": 504,
  "timestamp": "2026-01-01T12:00:00.000Z"
}
```

Expected answer of a protocol error (`502`; shape from the contract, not a captured run):

```json
{
  "error": { "code": "SMTP_PROTOCOL_ERROR", "message": "The SMTP server sent an invalid reply" },
  "statusCode": 502,
  "timestamp": "2026-01-01T12:00:00.000Z"
}
```

| Scenario | Option |
| --- | --- |
| A duplicate would be harmful | Do not send again. Record the outcome as unknown and let a human check the mail logs or ask the recipient. |
| A missing message is worse than a duplicate | After a human or your policy accepts the risk, send as a new message with a new `Idempotency-Key`. |

**Do not:** retry a `502` by its status alone; the same status covers a transient failure, permanent ones and an unknown delivery.

## Quick reference

| Status | Meaning | What to do |
| --- | --- | --- |
| `200` | Accepted by the SMTP server. | Done. |
| `400`, `413`, `415`, `422` | The request is wrong. | Do not retry; fix the code or the data. |
| `401`, `403` | The credential or the origin is refused. | Do not retry; a human checks the token. |
| `409` with a connection code | The SMTP connection must be fixed. | Do not retry; an administrator fixes it in the admin UI. |
| `409 IDEMPOTENCY_KEY_IN_USE` | The first request is still running. | Do not retry automatically. |
| `502 SMTP_CONNECTION_FAILED`, `503 SMTP_TEMPORARY_FAILURE` | Transient, nothing was delivered. | Retry with backoff and the same key. |
| `502 SMTP_REJECTED`, `SMTP_AUTH_FAILED`, `SMTP_TLS_FAILED` | Permanent. | Do not retry; surface to a human. |
| `502 SMTP_PROTOCOL_ERROR`, `504 SMTP_TIMEOUT` | Delivery unknown. | Do not retry by default; surface to a human. |
| `500` | Unexpected error. | Do not retry; surface to the operator. |

## Limitations

- `error.smtp.message` is the text of a third-party server and varies between servers.
- A refused token gives no reason.
- `/v1` has no endpoint to ask what happened to a message.

[← Back to the index](./README.md)
