# Idempotency

A lost response leaves you not knowing whether your message went out.
The `Idempotency-Key` request header is your duplicate guard: repeating a request with the same key does not send the message twice.

## Prerequisites

| Requirement | Detail |
| --- | --- |
| A working send | See [Sending a message](./sending-a-message.md#sending-one-message). The examples read the token from `$PIDGEY_TOKEN`. |
| A Pidgey that honours the header | A Pidgey predating `Idempotency-Key` ignores it, and a repeated request is sent again. |

## Quick Start

Add a key of your own to the request:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -H 'Idempotency-Key: order-1042-confirmation' -d '{"to":"alice@example.com","subject":"Order 1042 confirmed","text":"Thanks! We received your order #1042."}'
```

Expected output (`200`):

```json
{ "status": "sent", "smtp": { "code": 250, "message": "2.0.0 Ok: queued as 1CeNP4AtUsJ5UYXGmgjW7H" } }
```

## The Idempotency-Key header

| Property | Rule |
| --- | --- |
| Header | `Idempotency-Key`, optional. Without it nothing is deduplicated. |
| Format | 1 to 255 characters, each printable ASCII (`0x21` to `0x7E`, so no spaces). A UUID fits. |
| Scope | Per **organization**, not per token. |
| Lifetime | 24 hours (86400 seconds) from the first request. After that the key is treated as new. |
| In-flight lease | 5 minutes while the first request is still being processed. |
| Payload | `to`, `subject`, `text`, `html` and, when present, `integration` are compared. Unknown fields and the order of the JSON keys do not matter. |

Because keys belong to the organization, two tokens of the same organization using the same key refer to the same send: the second request gets the stored answer replayed, or `422` if its payload differs. Do not expect isolation between tokens; make keys unique across all your systems that share an organization. Different organizations never see each other's keys.

| Status | Code | Meaning | What to do |
| --- | --- | --- | --- |
| `400` | `VALIDATION_FAILED` | The header is present but empty, over 255 characters or has a forbidden character; `error.details` holds `Idempotency-Key must be 1 to 255 printable ASCII characters`. | Fix the key. |
| `409` | `IDEMPOTENCY_KEY_IN_USE` | A request with this key is still in progress. | Do not retry automatically, see [A request still in flight](#a-request-still-in-flight). |
| `422` | `IDEMPOTENCY_KEY_REUSED` | The key was already used with a different payload. | Use a new key for a new message; never change a message under its key. |

Adding, removing or changing [`integration`](./sending-a-message.md#choosing-the-integration) under a used key is a different payload, so it answers `422 IDEMPOTENCY_KEY_REUSED`. A `null` value counts as absent.

**Do not:** generate a new key for a retry; a new key means a new message.

## Replaying a stored answer

Repeat the request of [Quick Start](#quick-start) with the same key and the same body. Nothing is sent; the stored status and body are returned, and the response header `Idempotent-Replayed: true` marks it:

```bash
curl -sS -i -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -H 'Idempotency-Key: order-1042-confirmation' -d '{"to":"alice@example.com","subject":"Order 1042 confirmed","text":"Thanks! We received your order #1042."}'
```

Expected output (`200`; unrelated headers omitted):

```text
HTTP/1.1 200 OK
Idempotent-Replayed: true
Content-Type: application/json

{"status":"sent","smtp":{"code":250,"message":"2.0.0 Ok: queued as 1CeNP4AtUsJ5UYXGmgjW7H"}}
```

| Response header | Content |
| --- | --- |
| `Idempotent-Replayed` | `true` on a replayed answer. Never sent on any other answer. |

The replay is verbatim: a stored error comes back with its original `timestamp`. A stored answer is replayed even if the SMTP connection that was used was deleted in the meantime, so a replay is no proof that the connection still exists.

## The same key with another payload

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -H 'Idempotency-Key: order-1042-confirmation' -d '{"to":"alice@example.com","subject":"Order 1042 confirmed","text":"Thanks! We received your order #1042 and are packing it."}'
```

Expected output (`422`):

```json
{
  "error": { "code": "IDEMPOTENCY_KEY_REUSED", "message": "Idempotency-Key was already used with a different payload" },
  "statusCode": 422,
  "timestamp": "2026-12-02T19:55:12.280Z"
}
```

## A request still in flight

If you repeat a request while the first one with that key is still being processed, the answer is `409`.

Expected answer (`409`; shape from the contract, not a captured run):

```json
{
  "error": { "code": "IDEMPOTENCY_KEY_IN_USE", "message": "A request with this Idempotency-Key is still in progress" },
  "statusCode": 409,
  "timestamp": "2026-01-01T12:00:00.000Z"
}
```

The first request may still deliver the message. Repeating the same key later returns its stored answer, or really sends if that attempt ended in a way that released the key. If the first request never finished and the 5-minute lease has passed, the key is closed as a stored `504 SMTP_TIMEOUT` (delivery unknown), which is then replayed.

## What is stored and what releases the key

| Outcome of the first request | Key | A retry with the same key |
| --- | --- | --- |
| `200` | Stored | Replays the `200`. |
| `504 SMTP_TIMEOUT` | Stored | Replays the `504`. Nothing is sent. |
| `502 SMTP_PROTOCOL_ERROR` | Stored | Replays the `502`. Nothing is sent. |
| `500 INTERNAL_ERROR` raised after the SMTP transaction started | Stored | Replays the `500`. Nothing is sent. |
| `409 NO_SMTP_CONNECTION`, `SMTP_INSECURE_CREDENTIALS`, `SMTP_HOST_NOT_ALLOWED`, `SMTP_PASSWORD_UNREADABLE` | Released | Really sends, once the connection is fixed. |
| `422 UNKNOWN_INTEGRATION` | Released | Handled as a first request. |
| `502 SMTP_CONNECTION_FAILED`, `SMTP_REJECTED`, `SMTP_AUTH_FAILED`, `SMTP_TLS_FAILED` | Released | Really sends. |
| `503 SMTP_TEMPORARY_FAILURE` | Released | Really sends. |
| Refused before the key was looked at (`400` payload, `401`, `403`, `413`, `415`) | Untouched | Behaves as if the refused request never happened. |

| Scenario | Option |
| --- | --- |
| You got no response (network failure, your own timeout) | Repeat with the same key and body: while the key is stored this cannot create a duplicate between you and Pidgey. |
| You got a released failure that is worth retrying | Repeat with the same key; it really sends. |
| You got a stored failure and a human decided to send again, accepting a possible duplicate | Send as a new message with a new key. |
| You changed the message | Use a new key. |

When no response arrives at all, you cannot know whether the message was sent. The key is what makes asking again safe.

## The limit of the mechanism

The key removes duplicates between your code and Pidgey only. SMTP itself has no idempotency: after a `504 SMTP_TIMEOUT` or a `502 SMTP_PROTOCOL_ERROR`, Pidgey does not know whether the SMTP server delivered the message. It therefore replays that stored result and never sends again under that key. Sending under a new key may deliver the message twice.

**Do not:** treat a replayed `504` as a failed delivery; delivery is unknown.

## Quick reference

| Item | Value |
| --- | --- |
| Request header | `Idempotency-Key` |
| Response header | `Idempotent-Replayed: true` |
| Format | 1 to 255 printable ASCII characters |
| Scope | Organization |
| Lifetime | 24 hours |
| In-flight lease | 5 minutes |
| Different payload | `422 IDEMPOTENCY_KEY_REUSED` |
| Still in progress | `409 IDEMPOTENCY_KEY_IN_USE` |

## Limitations

- Deduplication ends 24 hours after the first request with the key.
- SMTP has no idempotency; a key cannot turn an unknown delivery into a known one.
- A Pidgey predating the header ignores it.
- There is no way to look up or delete a key.

[← Back to the index](./README.md)
