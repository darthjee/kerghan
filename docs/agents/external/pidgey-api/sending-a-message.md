# Sending A Message

`POST /v1/messages` is the single sending operation of Pidgey: one request, one email to one recipient.
The request waits for the SMTP server, so the answer tells you whether that server accepted the message.

## Prerequisites

| Requirement | Detail |
| --- | --- |
| An API token with scope `send` | See [Authentication](./authentication.md#creating-a-token). The examples read it from `$PIDGEY_TOKEN`. |
| An active SMTP connection | Configured and activated for your organization in the admin UI. |
| A reachable Pidgey over HTTPS | The examples use `https://pidgey.example.com`. For local development only, replace it with `http://localhost:8080`. |

## Quick Start

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`200`):

```json
{ "status": "sent", "smtp": { "code": 250, "message": "2.0.0 Ok: queued as 6HSaqbdS5puIENZKjZtzID" } }
```

## Sending one message

### Request fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `to` | string | yes | A single recipient address, ASCII only. |
| `subject` | string | yes | UTF-8 plain text, at most 255 characters, without control characters (CR, LF and TAB included). |
| `text` | string | one of `text` or `html` | Plain-text body. An empty string counts as not sent. |
| `html` | string | one of `text` or `html` | HTML body. An empty string counts as not sent. |
| `integration` | string | no | The slug of one of your token's integrations to send through, see [Choosing the integration](#choosing-the-integration). |

Unknown fields are silently dropped, not rejected. A request with `cc`, `bcc` or `from` still succeeds, and those values have no effect.

The `From:` address (and the envelope sender) comes from the SMTP connection Pidgey picks for your token, never from the request: the active connection of an integration the token is linked to (with several usable ones and no `integration` field, the one with the lowest id).

**Do not:** assume an extra field worked because the answer was `200`.

### Request headers

| Header | Required | Value and notes |
| --- | --- | --- |
| `Authorization` | yes | `Bearer <token>`. |
| `Content-Type` | yes | `application/json`. The only accepted `charset` parameter is `utf-8`. |
| `Accept` | no | `application/json`. Recommended. |
| `Idempotency-Key` | no | Guards a retry against sending twice. Recommended, see [Idempotency](./idempotency.md#the-idempotency-key-header). |
| `Origin` | no | Do not send it. A server caller sends neither `Origin` nor `Sec-Fetch-Site`; a cross-site browser request is rejected with `403 FORBIDDEN`. |

### Success

Success is `200` (not `201`).

| Field or header | Type | Content |
| --- | --- | --- |
| `status` | string | `sent`. |
| `smtp.code` | integer | The code of the final reply of the SMTP server. |
| `smtp.message` | string | The text of that reply. Its content depends on the server; do not parse it. |
| `Idempotent-Replayed` | response header | `true` when the answer is a stored one and nothing was sent by this request, see [Idempotency](./idempotency.md#replaying-a-stored-answer). Absent otherwise. |

A response may gain new fields at any time: ignore the ones you do not know.

## Choosing the integration

A token linked to several integrations sends through the usable one with the lowest id. To send through another of them, name its slug in `integration`. The slug of each integration is listed in [Finding the integration ids](./authentication.md#finding-the-integration-ids).

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your invoice","text":"Your invoice is ready.","integration":"billing"}'
```

The success answer is the same as without the field: it does not say which integration was used.

| Value of `integration` | Answer |
| --- | --- |
| Absent or `null` | No choice: the usable integration with the lowest id sends. |
| `""` | `400 VALIDATION_FAILED`, `integration should not be empty` |
| Not a string | `400 VALIDATION_FAILED`, `integration must be a string` |
| Over 64 characters | `400 VALIDATION_FAILED`, `integration must be shorter than or equal to 64 characters` |
| Any character other than `a-z`, `0-9` and `-` | `400 VALIDATION_FAILED`, `integration must contain only lowercase letters, digits and hyphens` |
| A slug that is not linked to your token | `422 UNKNOWN_INTEGRATION` |
| A linked integration that is disabled or has no active SMTP connection | `409 NO_SMTP_CONNECTION`; no other integration is used instead |

The value is neither trimmed nor lowercased. `422 UNKNOWN_INTEGRATION` is the same answer for a slug that does not exist, one your token is not linked to and one of another organization.

**Warning:** a Pidgey that predates this field ignores it and sends through the usable integration with the lowest id, still answering `200`. The same happens when the field name is misspelled, or when a client library that does not know it drops it. Check that your server and your client support the field before you rely on it.

**Do not:** send an empty string to mean "no choice"; omit the field.

## Choosing the body format

| Fields sent | Message built |
| --- | --- |
| `text` only | A plain-text message. |
| `html` only | An HTML message. |
| `text` and `html` | A `multipart/alternative` message: the mail reader shows the HTML part when it can, the text part otherwise. |

| Scenario | Option |
| --- | --- |
| Notifications read in any client | Send `text` only. |
| Formatted mail | Send both `text` and `html`. |
| You really have only HTML | Send `html` only, and omit `text`. |

With both bodies:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way.","html":"<p>Your order <strong>#1042</strong> is on its way.</p>"}'
```

Expected output (`200`):

```json
{ "status": "sent", "smtp": { "code": 250, "message": "2.0.0 Ok: queued as 0c52rTNIKywwX2do5Hjdcl" } }
```

## Empty bodies count as absent

At least one of `text` or `html` must be a non-empty string. Without either:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped"}'
```

Expected output (`400`):

```json
{
  "error": { "code": "VALIDATION_FAILED", "message": "text or html is required", "details": ["text or html is required"] },
  "statusCode": 400,
  "timestamp": "2026-12-02T19:55:12.369Z"
}
```

Empty strings give the same answer:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"","html":""}'
```

Expected output (`400`):

```json
{
  "error": { "code": "VALIDATION_FAILED", "message": "text or html is required", "details": ["text or html is required"] },
  "statusCode": 400,
  "timestamp": "2026-12-02T19:55:12.384Z"
}
```

**Do not:** send `"text": ""` as a way of saying "HTML only" next to an empty `html`; fill the body you mean to send and omit the other.

## Subject length

The `subject` is limited to 255 characters, counted as UTF-8 characters, not bytes. Exactly 255 characters are accepted:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d "{\"to\":\"alice@example.com\",\"subject\":\"$(printf 'a%.0s' $(seq 1 255))\",\"text\":\"Hi!\"}"
```

Expected output (`200`):

```json
{ "status": "sent", "smtp": { "code": 250, "message": "2.0.0 Ok: queued as 1EzLfVDWFWGtU0hNju4X4q" } }
```

256 characters are rejected:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d "{\"to\":\"alice@example.com\",\"subject\":\"$(printf 'a%.0s' $(seq 1 256))\",\"text\":\"Hi!\"}"
```

Expected output (`400`):

```json
{
  "error": { "code": "VALIDATION_FAILED", "message": "subject must be shorter than or equal to 255 characters", "details": ["subject must be shorter than or equal to 255 characters"] },
  "statusCode": 400,
  "timestamp": "2026-12-02T19:55:12.472Z"
}
```

**Do not:** truncate a subject by bytes; count characters.

## Request size and format

The whole request body is limited to **1 MiB**. `text` and `html` have no limit of their own. A body over the limit is refused with `413` after the token was checked and before any field is validated, so no field error comes with it:

```bash
{ printf '{"to":"alice@example.com","subject":"Too large","text":"'; head -c 1100000 /dev/zero | tr '\0' a; printf '"}'; } | curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' --data-binary @-
```

Expected output (`413`):

```json
{
  "error": { "code": "HTTP_413", "message": "Content Too Large" },
  "statusCode": 413,
  "timestamp": "2026-12-02T19:55:12.561Z"
}
```

The reason phrase of the HTTP status line may differ from `error.message` (for example `Request Entity Too Large`): decide by `error.code`.

A message under 1 MiB can still be too large for the SMTP server, which then rejects it (`502 SMTP_REJECTED`).

A `Content-Type` other than `application/json` is refused:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: text/plain' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`415`):

```json
{
  "error": { "code": "HTTP_415", "message": "Unsupported Media Type" },
  "statusCode": 415,
  "timestamp": "2026-12-02T19:55:12.504Z"
}
```

A body that is not valid JSON, not valid UTF-8, or not a JSON object is refused:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Hello",'
```

Expected output (`400`):

```json
{
  "error": { "code": "BAD_REQUEST", "message": "Bad Request" },
  "statusCode": 400,
  "timestamp": "2026-12-02T19:55:12.488Z"
}
```

**Do not:** build the JSON body by string concatenation in your client; use a JSON encoder.

## Quick reference

| Status | Code | Meaning | What to do |
| --- | --- | --- | --- |
| `200` | none | The SMTP server accepted the message. | Done. |
| `400` | `BAD_REQUEST` | The body is not a valid JSON object. | Fix the client. |
| `400` | `VALIDATION_FAILED` | A field or the `Idempotency-Key` is invalid. | Fix the request, see `error.details`. |
| `413` | `HTTP_413` | The body is over 1 MiB. | Send a smaller message. |
| `415` | `HTTP_415` | The `Content-Type` is not accepted. | Send `application/json`. |
| Other | see the table | Authentication, connection, idempotency, SMTP and server failures. | See [Errors](./errors.md#statuses-of-post-v1messages). |

## Limitations

- One recipient per request. No `cc`, `bcc`, `reply_to`, `from` override, attachments or templates.
- Addresses are ASCII only.
- A `200` means the SMTP server accepted the message, not that it was delivered to the inbox.

[← Back to the index](./README.md)
