# Building A Client

This page turns the statuses of [Errors](./errors.md#statuses-of-post-v1messages) into one recommended client behaviour: which failures to retry, with which key, how long to wait and how to handle the token.
It is the policy the official `pidgey-client` library ships, so your client and the official one behave alike.

## Prerequisites

| Requirement | Detail |
| --- | --- |
| The sending request | See [Sending a message](./sending-a-message.md#sending-one-message). |
| The `Idempotency-Key` header | See [Idempotency](./idempotency.md#the-idempotency-key-header). |
| A token in a secret store or environment variable | The examples read it from `$PIDGEY_TOKEN`. |

## Quick Start

One logical send is one key, one body and a generous timeout:

```bash
IDEMPOTENCY_KEY=$(uuidgen)
curl -sS --max-time 30 -w '\n%{http_code}\n' -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -H "Idempotency-Key: $IDEMPOTENCY_KEY" -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (the body, then the status):

```text
{"status":"sent","smtp":{"code":250,"message":"2.0.0 Ok: queued as 1xyjJZrnyyrioXZybK66N9"}}
200
```

Running the `curl` command again with the same `IDEMPOTENCY_KEY` sends nothing new and prints the same stored answer:

```bash
curl -sS --max-time 30 -w '\n%{http_code}\n' -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -H "Idempotency-Key: $IDEMPOTENCY_KEY" -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (the body, then the status):

```text
{"status":"sent","smtp":{"code":250,"message":"2.0.0 Ok: queued as 1xyjJZrnyyrioXZybK66N9"}}
200
```

## One key per logical send

| Rule | Detail |
| --- | --- |
| Generate the key once per logical send | A UUID is enough. Send a key on every request. |
| Reuse it unchanged on every retry of that send | With the same body. |
| Never reuse it for a different message | A different payload answers `422 IDEMPOTENCY_KEY_REUSED`. |
| Persist it with the message if the send must survive a restart | Keys are honoured for 24 hours. |

**Do not:** generate the key inside the retry loop.

## Decide by error code

Branch on `error.code`, not on the HTTP status alone: `502` mixes a transient failure (`SMTP_CONNECTION_FAILED`) with permanent ones (`SMTP_REJECTED`, `SMTP_AUTH_FAILED`, `SMTP_TLS_FAILED`) and an unknown delivery (`SMTP_PROTOCOL_ERROR`).

| Failure | Retry | Why |
| --- | --- | --- |
| Every `400`, `401`, `403`, `409` (including `IDEMPOTENCY_KEY_IN_USE`), `413`, `415`, `422`, `429`, `500` | never | It will not fix itself, or delivery cannot be ruled out. `/v1` does not answer `429` today. |
| Any 3xx | never | See [Redirects](#redirects). |
| `SMTP_REJECTED`, `SMTP_AUTH_FAILED`, `SMTP_TLS_FAILED` | never | Permanent until a human changes something. |
| `SMTP_PROTOCOL_ERROR` | never | It may happen after the message was handed over: a retry risks a duplicate for no likely gain. |
| `SMTP_CONNECTION_FAILED`, `SMTP_TEMPORARY_FAILURE` | yes | Transient, nothing was delivered. |
| A network failure where the request certainly did not reach Pidgey | yes | Nothing was sent. |
| A network failure or your own timeout after the request may have reached Pidgey | only if the caller opts in | Ambiguous. |
| `SMTP_TIMEOUT` (`504`) | only if the caller opts in | Ambiguous. |
| An unknown `SMTP_*` code on `503` | yes | New codes follow their status. |
| An unknown `SMTP_*` code on `504` | only if the caller opts in | Ambiguous. |
| An unknown `SMTP_*` code on any other status, and any other unknown code | never | Surface it as received. |
| A response without the error envelope (for example an error page of a proxy), a `2xx` whose body is not a JSON object, or a response far larger than expected (the official client stops at 64 KiB) | never | You cannot tell what happened. A broken `2xx` may well have been delivered. |
| The caller cancelled the call | never | If the request had left, delivery is unknown. |

Not retried does not mean not delivered. Flag a failure as possibly sent, like the ambiguous ones above, in these cases too:

| Failure | Possibly sent | Why |
| --- | --- | --- |
| A `500`, with any `error.code` | yes | Pidgey stores a `500` raised after the SMTP conversation started because delivery cannot be ruled out, and you cannot tell it from a `500` raised before the send. |
| A `5xx` without the error envelope, or with a body far larger than expected | yes | A gateway page can come from a proxy that gave up while Pidgey was still sending. |
| A `2xx` whose body is not a JSON object, or is far larger than expected | yes | The message may well have been delivered. |
| A `4xx` without the error envelope, or with a body far larger than expected, and any 3xx | no | Something in front of Pidgey refused the request before forwarding it, for example a wrong base URL. |

Read the HTTP status for this, not the `statusCode` inside the body. Repeating a possibly sent message with the same `Idempotency-Key` is safe: Pidgey replays the stored answer, or sends the message if the key was never reserved.

A refused recipient is final, even though its status is `502`:

```bash
curl -sS --max-time 30 -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"rejected@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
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

**Do not:** retry every `5xx`.

## Network failures

Without a response you cannot know whether the message was sent, unless the failure proves the request never left.

| Failure | Certainly not sent |
| --- | --- |
| Connection refused, host name not resolved, host or network unreachable | yes |
| TLS handshake or certificate verification failure | yes |
| Connection reset or closed, your timeout, any failure you cannot identify | no: treat it as ambiguous |

For example, nothing listens on this local port, so the request certainly did not reach any Pidgey and may be retried:

```bash
curl -sS --max-time 30 -X POST http://127.0.0.1:9/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -H "Idempotency-Key: $IDEMPOTENCY_KEY" -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`curl` exit code `7`):

```text
curl: (7) Failed to connect to 127.0.0.1 port 9 after 0 ms: Couldn't connect to server
```

**Do not:** assume a timeout means the message was not sent.

## Ambiguous outcomes

A network failure or client timeout after the request may have reached Pidgey, and `504 SMTP_TIMEOUT`, leave delivery unknown. The safe default is **not** to retry them. A caller who prefers an occasional duplicate over a lost message may opt in, and then retries only with the same key:

| Ambiguous case | What a retry with the same key does |
| --- | --- |
| Network failure or client timeout, first request finished | Replays the stored answer, or really sends if that answer released the key. |
| Network failure or client timeout, first request still running | Answers `409 IDEMPOTENCY_KEY_IN_USE`, which is final. |
| A stored `504 SMTP_TIMEOUT` | Replays the stored `504`. Nothing is sent again, because SMTP itself has no idempotency. |

These guarantees hold only on a Pidgey that honours the header. A client cannot detect that, which is one more reason to keep ambiguous retries off by default.

**Do not:** switch to a new key to get past a replayed `504` without a human or an explicit policy accepting a duplicate.

## Backoff and attempts

Before retry *n* (the first retry is 1), wait:

```text
min(base * 2^(n-1), 8000) milliseconds
```

| Setting | Official client default | Notes |
| --- | --- | --- |
| Attempts | 3 (1 try and 2 retries) | |
| `base` | 500 ms | So the waits are 500 ms and 1000 ms. |
| Cap | 8000 ms | Applies to every wait, the first included. |
| Jitter | none | Not required. |
| `Retry-After` | not read | `/v1` sends none. |

The loop, in order:

1. Build the body and the key once.
2. Send. On `200`, stop with success; note whether `Idempotent-Replayed: true` is set.
3. On a failure, classify it with [Decide by error code](#decide-by-error-code), and remember whether this attempt was ambiguous.
4. If it may not be retried, or no attempt is left, report the **last** error, flagged as possibly sent if **any** attempt was ambiguous.
5. Otherwise wait, then send the same body with the same key.

**Do not:** retry without a limit.

## Timeouts

| Setting | Recommendation |
| --- | --- |
| Per-attempt timeout | Generous: the official client uses 30 s. The request waits for the SMTP conversation, and cutting a slow send short turns it into an ambiguous outcome. |
| Overall deadline | If you need one, the caller bounds the whole call. With the defaults above it can take about 91.5 s in the worst case. A cancellation also cancels a pending backoff wait. |

**Do not:** use a timeout of a few seconds on this request.

## Redirects

Never follow a 3xx on `POST /v1/messages`: following it would replay the request elsewhere and send your token to another host. Report it as a failure and fix the configured URL. `curl` does not follow redirects unless you pass `-L`; many HTTP libraries do by default, so turn it off.

**Do not:** enable redirect following for convenience.

## Identify your client

Optionally, send a `User-Agent` of the form `name/version`, for example `billing-worker/1.4.0`. Pidgey logs it with each send request for diagnostics, so that a failure can be traced to a client and its version.

```bash
curl -sS --max-time 30 -w '\n%{http_code}\n' -X POST https://pidgey.example.com/v1/messages -A 'billing-worker/1.4.0' -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -H "Idempotency-Key: $(uuidgen)" -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (the same as without the header):

```text
{"status":"sent","smtp":{"code":250,"message":"2.0.0 Ok: queued as 1xyjJZrnyyrioXZybK66N9"}}
200
```

The header is never required, and it never changes the answer.

**Do not:** put a token, a password, an address or any other secret or personal data in `User-Agent`: it is written to the server's logs.

## Handling the token

| Rule | Detail |
| --- | --- |
| Source | A secret store or an environment variable (`$PIDGEY_TOKEN`). Prefer a file or the environment over command-line arguments, which other local users can read. |
| Transport | HTTPS. Refuse a plain-HTTP base URL unless the host is `localhost` or a loopback address, or the user opted in explicitly. |
| Placement | Only in the `Authorization` header, never in a URL. |
| Logging | Never log it. Redact it from any response or request dump you keep. |

**Do not:** print your client's configuration object with the token in it.

## Quick reference

| Topic | Rule |
| --- | --- |
| Key | One UUID per logical send, unchanged across retries. |
| Decision | By `error.code`. |
| Retried | `SMTP_CONNECTION_FAILED`, `SMTP_TEMPORARY_FAILURE`, unknown `SMTP_*` on `503`, network failures that certainly did not reach Pidgey. |
| Opt-in only | Ambiguous network failures, `SMTP_TIMEOUT`, unknown `SMTP_*` on `504`. |
| Backoff | `min(500 * 2^(n-1), 8000)` ms, 3 attempts. |
| Timeout | 30 s per attempt. |
| Redirects | Never followed. |
| `User-Agent` | Optional `name/version`, logged for diagnostics. No secrets. |

| Scenario | Option |
| --- | --- |
| Fire-and-forget notification | Use the default policy (3 attempts, no ambiguous retries). Log the final error and move on. |
| Must-not-duplicate send | Keep ambiguous retries off. Record an ambiguous result as "unknown" and let a human decide. |
| Must-not-lose send | Persist the message and its key, opt in to ambiguous retries with the same key, and retry released failures later. A stored `504` or any final error goes to a human, who may send again under a new key and accept a possible duplicate. |

## Limitations

- No policy gives exactly-once delivery: SMTP has no idempotency.
- Key deduplication lasts 24 hours; a queue that retries later than that can send twice.
- `/v1` has no status query, so an unknown delivery stays unknown to the client.

[← Back to the index](./README.md)
