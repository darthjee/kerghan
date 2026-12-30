# Authentication

Sending mail needs an API token, and a token cannot be obtained with a token.
This page covers the whole credential path: log in, find your integration, create a token with the `send` scope, send it, list it and revoke it.

## Prerequisites

| Requirement | Detail |
| --- | --- |
| A reachable Pidgey over HTTPS | The examples use `https://pidgey.example.com`. For local development only, replace it with `http://localhost:8080`. |
| An approved account | A username and a password. A new account may have to wait for an administrator's approval. |
| `curl` | For the examples. |

## Quick Start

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

## Two credentials that never overlap

| Surface | Credential | Wrong credential presented |
| --- | --- | --- |
| Admin side: `/auth/*.json`, `/api-tokens*.json` and the rest of the admin UI's routes | Session cookie `access_token` | A Bearer header is ignored; without a valid cookie the answer is `401`. |
| Public API: `/v1/*` (`POST /v1/messages`) | Bearer API token | An `access_token` cookie is ignored; without a Bearer token the answer is `401`. |

The only exception is `GET /v1/openapi.json`, which is public and ignores every credential.

**Do not:** reuse the session cookie to send mail; it is ignored on `/v1`.

## Logging in

`POST /auth/login.json` with a JSON body. Login is by `username`, never by email. The command is in [Quick Start](#quick-start).

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `username` | string | yes | Not empty. |
| `password` | string | yes | Not empty. |

| Response field or header | Content |
| --- | --- |
| `user.id` | Id of your user. |
| `user.username` | Your username. |
| `user.email` | Your email address. |
| `user.isAdmin` | Whether the user is an administrator of the Pidgey instance. Irrelevant for sending. |
| `refreshToken` | A long-lived secret of the login session, which the admin UI uses to renew the cookie. It is **not** an API token and sending mail does not need it. Discard it, and never log or store it. |
| `Set-Cookie: access_token` | The session cookie (`HttpOnly`, `Secure`, `SameSite=Strict`), valid for 15 minutes by default. |

| Status | Code | Meaning | What to do |
| --- | --- | --- | --- |
| `201` | none | Logged in; the cookie is set. | Continue with the token. |
| `400` | `VALIDATION_FAILED` | A field is missing or empty. | Fix the body, see `error.details`. |
| `400` | `BAD_REQUEST` | The body is not valid JSON. | Fix the body. |
| `401` | `UNAUTHORIZED` | `Invalid username or password`. | Check the credentials. |
| `403` | `USER_DENIED` | The password is correct, but the account was denied access. | Ask an administrator of your Pidgey. |
| `403` | `FORBIDDEN` | Cross-site browser request. | Call from a server or a shell, without an `Origin` header. |

A user who is still **pending** approval also gets `201`, but every protected route, the token routes included, answers `401 UNAUTHORIZED` until the user is approved.

When the cookie expires, the token routes answer `401 UNAUTHORIZED` with `Invalid or expired access token`: log in again.

**Do not:** build a long-running integration on the session cookie; use it only to manage tokens.

## Creating a token

There are two ways to create a token.

| Scenario | Option |
| --- | --- |
| A person sets up one integration | Use the admin UI: open **Organization**, then **API tokens**, then **New token**, give it a name, keep the `send` scope checked, select at least one entry under **Integrations** (preselected when there is only one) and copy the token shown. |
| An automated setup, or no browser available | Use `POST /api-tokens.json` with the session cookie, as in [Quick Start](#quick-start). |

### Finding the integration ids

`GET /integrations.json` lists the integrations of your organization, ordered by `id`, without pagination. The command is in [Quick Start](#quick-start).

| Field, under `integrations[]` | Type | Content |
| --- | --- | --- |
| `id` | integer | The value to put in `integrationIds`. |
| `slug` | string | Stable name, unique in the organization. |
| `name` | string | Display name. |
| `enabled` | boolean | Whether the integration is on. |
| `activeSmtpConnectionId` | integer or `null` | `null` when the integration has no active SMTP connection. |
| `createdAt`, `updatedAt` | string | ISO 8601 UTC with milliseconds. |

| Status | Code | Meaning | What to do |
| --- | --- | --- | --- |
| `200` | none | The list, under `integrations`. | Pick the ids. |
| `401` | `UNAUTHORIZED` | No valid session cookie, or the user is not approved. | Log in again. |

### The request

Request of `POST /api-tokens.json`:

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | string | yes | A label, 1 to 255 characters after trimming. Not unique. |
| `scopes` | array of strings | yes | Not empty. The only scope is `send`, which grants `POST /v1/messages`. Duplicates are removed. |
| `integrationIds` | array of integers | yes | Not empty. Ids of integrations of your organization, see [Finding the integration ids](#finding-the-integration-ids). Duplicates are removed. The links cannot be changed later. |

Response, under `apiToken`:

| Field | Type | Content |
| --- | --- | --- |
| `id` | integer | Id of the token, used to revoke it. |
| `name` | string | The label. |
| `tokenPrefix` | string | A non-secret display prefix. It does not identify one token. |
| `scopes` | array of strings | The scopes of the token. |
| `createdAt` | string | ISO 8601 UTC with milliseconds. |
| `lastUsedAt` | string or `null` | Last successful use on `/v1`. |
| `revokedAt` | string or `null` | When the token was revoked; `null` while it is not. |
| `integrations` | array of objects | The linked integrations, each with `id`, `slug` and `name`, ordered by `id`. |
| `token` | string | The plain token. Present **only** in this answer. |

| Status | Code | Meaning | What to do |
| --- | --- | --- | --- |
| `201` | none | Token created. | Store `apiToken.token` at once. |
| `400` | `VALIDATION_FAILED` | Missing or invalid `name`, `scopes` or `integrationIds` (for example an unknown scope, an empty array or an id that is not an integration of your organization). | Fix the body, see `error.details`. |
| `400` | `BAD_REQUEST` | The body is not valid JSON. | Fix the body. |
| `401` | `UNAUTHORIZED` | No valid session cookie, or the user is not approved. | Log in again, or wait for approval. |
| `403` | `FORBIDDEN` | Cross-site browser request. | Call from a server or a shell. |

The plain token is returned **exactly once**. It is never listed again, Pidgey never stores or logs it in plain form, and it cannot be recovered. If you lose it, revoke it and create a new one.

**Do not:** write the plain token to a log, a ticket or a repository.

## Sending the token

Every request to `POST /v1/messages` carries the token in a header:

| Header | Value |
| --- | --- |
| `Authorization` | `Bearer <token>` |

Keep the token in a secret store or in an environment variable. The examples read it from `$PIDGEY_TOKEN`. Send it only over HTTPS (plain HTTP is acceptable only against `localhost` or `127.0.0.1` during development), only in this header, and never in a URL. The request itself is described in [Sending a message](./sending-a-message.md#sending-one-message).

Every way a token can be refused gives the **same** answer, with the same status, code and message:

| Situation | Answer |
| --- | --- |
| No `Authorization` header | `401 UNAUTHORIZED` |
| Malformed header or unknown token | `401 UNAUTHORIZED` |
| Revoked token | `401 UNAUTHORIZED` |
| The organization of the token has no approved user (all pending or denied) | `401 UNAUTHORIZED` |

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

You cannot tell these situations apart from the answer, so do not build logging or branching that assumes you can.

The last situation changes nothing on the token: a token is created normally, is refused while its organization has no approved user, and works again as soon as a user of the organization is approved.

A session cookie does not help on `/v1`. If you logged in and have a cookie but send no token, the answer is a `401`, whatever the body of the request:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -b cookies.txt -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`401`):

```json
{
  "error": { "code": "UNAUTHORIZED", "message": "Invalid or revoked API token" },
  "statusCode": 401,
  "timestamp": "2026-12-02T19:58:01.809Z"
}
```

In the other direction, a Bearer token never opens the token routes:

```bash
curl -sS https://pidgey.example.com/api-tokens.json -H "Authorization: Bearer $PIDGEY_TOKEN"
```

Expected output (`401`):

```json
{
  "error": { "code": "UNAUTHORIZED", "message": "Invalid or expired access token" },
  "statusCode": 401,
  "timestamp": "2026-12-02T19:58:01.795Z"
}
```

**Do not:** put a token in browser code; `/v1` is for server-side callers.

## Listing tokens

`GET /api-tokens.json` lists the tokens of your organization, revoked ones included, ordered by `id`, without pagination. The plain token is never part of it.

```bash
curl -sS https://pidgey.example.com/api-tokens.json -b cookies.txt
```

Expected output (`200`):

```json
{
  "apiTokens": [
    { "id": 1, "name": "Retired worker", "tokenPrefix": "pdg_", "scopes": ["send"], "createdAt": "2026-12-02T19:55:09.000Z", "lastUsedAt": null, "revokedAt": "2026-12-02T19:55:09.000Z", "integrations": [{ "id": 1, "slug": "default", "name": "Default" }] },
    { "id": 2, "name": "Old shop backend", "tokenPrefix": "pdg_", "scopes": ["send"], "createdAt": "2026-12-02T19:55:09.000Z", "lastUsedAt": null, "revokedAt": null, "integrations": [{ "id": 1, "slug": "default", "name": "Default" }] },
    { "id": 4, "name": "Shop backend", "tokenPrefix": "pdg_", "scopes": ["send"], "createdAt": "2026-12-02T19:55:09.000Z", "lastUsedAt": null, "revokedAt": null, "integrations": [{ "id": 1, "slug": "default", "name": "Default" }] }
  ]
}
```

| Status | Code | Meaning | What to do |
| --- | --- | --- | --- |
| `200` | none | The list, under `apiTokens`. | Nothing. |
| `401` | `UNAUTHORIZED` | No valid session cookie, or the user is not approved. | Log in again. |

Being in the list is not evidence that a token works: check that `revokedAt` is `null`, and remember that even then the token is refused while the organization has no approved user.

## Revoking a token

`DELETE /api-tokens/:id.json` revokes the token with that `id`, effective immediately. The row stays in the list with `revokedAt` set. There is no un-revoke. In the admin UI, use the **Revoke** button of the token in **API tokens**.

```bash
curl -sS -i -X DELETE https://pidgey.example.com/api-tokens/2.json -b cookies.txt
```

Expected output (status line; the answer has no body):

```text
HTTP/1.1 204 No Content
```

Revoking an already revoked token is not an error: it answers `204` again and keeps the original revocation time.

```bash
curl -sS -i -X DELETE https://pidgey.example.com/api-tokens/2.json -b cookies.txt
```

Expected output (status line; the answer has no body):

```text
HTTP/1.1 204 No Content
```

| Status | Code | Meaning | What to do |
| --- | --- | --- | --- |
| `204` | none | The token is revoked (now or already). | Nothing. |
| `400` | `BAD_REQUEST` | The `id` is not a number. | Use the numeric `id` of the list. |
| `401` | `UNAUTHORIZED` | No valid session cookie, or the user is not approved. | Log in again. |
| `403` | `FORBIDDEN` | Cross-site browser request. | Call from a server or a shell. |
| `404` | `NOT_FOUND` | `API token not found`: unknown `id`, or a token of another organization. | Check the `id` in the list. |

A revoked token used on `/v1` gets the uniform `401`:

```bash
curl -sS -X POST https://pidgey.example.com/v1/messages -H "Authorization: Bearer $PIDGEY_TOKEN" -H 'Content-Type: application/json' -d '{"to":"alice@example.com","subject":"Your order shipped","text":"Your order #1042 is on its way."}'
```

Expected output (`401`, with `PIDGEY_TOKEN` holding a revoked token):

```json
{
  "error": { "code": "UNAUTHORIZED", "message": "Invalid or revoked API token" },
  "statusCode": 401,
  "timestamp": "2026-12-02T19:55:12.320Z"
}
```

To rotate a token without downtime, create the new one, deploy it, then revoke the old one.

**Do not:** leave a leaked or lost token active; revoke it and create a new one.

## Quick reference

| Task | Request | Credential | Success |
| --- | --- | --- | --- |
| Log in | `POST /auth/login.json` | Username and password | `201` |
| Create a token | `POST /api-tokens.json` | Session cookie | `201` |
| List integrations | `GET /integrations.json` | Session cookie | `200` |
| List tokens | `GET /api-tokens.json` | Session cookie | `200` |
| Revoke a token | `DELETE /api-tokens/:id.json` | Session cookie | `204` |
| Use a token | `Authorization: Bearer <token>` on `POST /v1/messages` | API token | `200` |

## Limitations

- Tokens do not expire on their own in v1; revoke the ones you no longer use.
- There is one scope, `send`.
- A lost token cannot be recovered.
- Registration, approval and the management of users and organizations are done in the admin UI and are not described here.

[← Back to the index](./README.md)
