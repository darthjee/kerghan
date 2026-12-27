# Using The Pidgey API

**Minimum version:** a Pidgey that serves `POST /v1/messages`. `Idempotency-Key` deduplication needs a Pidgey that honours the header (a Pidgey predating the header ignores it), and the contract download needs a Pidgey that serves `GET /v1/openapi.json`.

Pidgey sends transactional email through the SMTP connection of your organization, behind a small JSON API.
This guide is for anyone who sends mail through a Pidgey and wants to write their own client, or understand the wire protocol.
It covers getting a token, sending a message, retrying safely and reading every failure.

## Table of Contents

- [Authentication](./authentication.md): how to obtain, send and revoke an API token.
- [Sending a message](./sending-a-message.md): the request, the success answer and the size limits of `POST /v1/messages`.
- [Idempotency](./idempotency.md): how to retry a send without delivering it twice.
- [Errors](./errors.md): what every status and code means and what to do about it.
- [Building a client](./building-a-client.md): the recommended retry policy, keys, timeouts and secret handling.
- [Limits and compatibility](./limits-and-compatibility.md): the limits to design around and what may change in `/v1`.

## Prerequisites

| Requirement | Detail |
| --- | --- |
| A reachable Pidgey | Served over HTTPS. This guide uses `https://pidgey.example.com`; replace it with your own host. |
| An account | In an organization with at least one approved user. You can register or log in through the admin UI of your Pidgey; a new account may have to wait for an administrator's approval. |
| An active SMTP connection | Configured and activated for your organization in the admin UI (**Organization**, then **SMTP connections**). It decides the `From:` address of every message. |
| `curl` | For the examples. Any HTTP client works. |

For local development only, a Pidgey on your own machine may be addressed as `http://localhost:8080` or `http://127.0.0.1:8080`. Everywhere else, HTTPS is required: the password, the session cookie and the token travel in the request.

## Before you build your own client

| Official package | Use it for |
| --- | --- |
| [`pidgey-client`](https://www.npmjs.com/package/pidgey-client) | Sending from Node.js code (library). |
| [`pidgey-client`](https://pypi.org/project/pidgey-client/) | Sending from Python or Django code (library). |
| [`pidgey-cli`](https://www.npmjs.com/package/pidgey-cli) | Sending from a shell or a script (command line). |

This guide is for anyone writing a client in another language, or wanting to understand the wire protocol. The libraries have their own usage guides, for [Node.js](../pidgey-nodejs/README.md) and for [Python](https://github.com/darthjee/pidgey/blob/main/docs/guides/pidgey-python/README.md).

| Scenario | Option |
| --- | --- |
| Your code runs on Node.js | Use `pidgey-client` from npm. |
| Your code runs on Python | Use `pidgey-client` from PyPI. |
| You send from a shell script or a scheduled job | Use `pidgey-cli`. |
| You use any other language | Follow this guide and [Building a client](./building-a-client.md). |

## Quick Start

The shortest path is three requests: log in, create a token with the `send` scope, send a message. Log in once, as the token cannot be obtained with a token.

Log in and keep the session cookie in the file `cookies.txt`:

```bash
curl -sS -X POST https://pidgey.example.com/auth/login.json -H 'Content-Type: application/json' -c cookies.txt -d '{"username":"bob","password":"s3cretpass"}'
```

Expected output (`201`):

```json
{
  "user": { "id": 1, "username": "bob", "email": "bob@example.com", "isAdmin": false },
  "refreshToken": "refresh_example"
}
```

A token is linked to one or more **integrations** of your organization. List them with that cookie to find their ids:

```bash
curl -sS https://pidgey.example.com/integrations.json -b cookies.txt
```

Expected output (`200`):

```json
{
  "integrations": [
    { "id": 1, "slug": "default", "name": "Default", "enabled": true, "activeSmtpConnectionId": 4, "createdAt": "2026-12-02T19:50:00.000Z", "updatedAt": "2026-12-02T19:50:00.000Z" }
  ]
}
```

Create a token for the integration with `id` `1`:

```bash
curl -sS -X POST https://pidgey.example.com/api-tokens.json -b cookies.txt -H 'Content-Type: application/json' -d '{"name":"Shop backend","scopes":["send"],"integrationIds":[1]}'
```

Expected output (`201`):

```json
{
  "apiToken": {
    "id": 5,
    "name": "Shop backend",
    "tokenPrefix": "pdg_",
    "scopes": ["send"],
    "createdAt": "2026-12-02T19:57:01.000Z",
    "lastUsedAt": null,
    "revokedAt": null,
    "integrations": [{ "id": 1, "slug": "default", "name": "Default" }],
    "token": "pdg_example…"
  }
}
```

Store the value of `apiToken.token` now, in a secret store or in the environment variable `PIDGEY_TOKEN`: it is shown only once. Then send:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`200`):

```json
{ "status": "sent", "smtp": { "code": 250, "message": "2.0.0 Ok: queued as 6HSaqbdS5puIENZKjZtzID" } }
```

**Do not:** commit `cookies.txt` or the token to a repository; delete the cookie file once the token is created.

## The machine-readable contract

`GET /v1/openapi.json` serves the OpenAPI 3.1 document of `/v1`. It is public (no token) and is the right input for generating the types of your client. Read it before transcribing the tables of this guide by hand.

```bash
curl -sS -o openapi.json -w '%{http_code}\n' https://pidgey.example.com/v1/openapi.json
```

Expected output (the document itself is written to `openapi.json`):

```text
200
```

## Quick reference

| Request | Credential | Success | Described in |
| --- | --- | --- | --- |
| `POST /auth/login.json` | Username and password | `201` | [Authentication](./authentication.md) |
| `GET /integrations.json` | Session cookie | `200` | [Authentication](./authentication.md#finding-the-integration-ids) |
| `POST /api-tokens.json` | Session cookie | `201` | [Authentication](./authentication.md) |
| `GET /api-tokens.json` | Session cookie | `200` | [Authentication](./authentication.md) |
| `DELETE /api-tokens/:id.json` | Session cookie | `204` | [Authentication](./authentication.md) |
| `POST /v1/messages` | Bearer token with scope `send` | `200` | [Sending a message](./sending-a-message.md) |
| `GET /v1/openapi.json` | None | `200` | [Limits and compatibility](./limits-and-compatibility.md) |

## Limitations

- The guide covers the sending API and the way to obtain a token. Managing organizations, users and SMTP connections is done in the admin UI and is not described here.
- `/v1` has one sending operation: one message to one recipient. There is no way to query a message after it was sent.
- A `200` means the SMTP server accepted the message, not that it reached the inbox.
- `/v1` is meant for server-side callers. Do not call it from a browser; see [Limits and compatibility](./limits-and-compatibility.md).
