# Authentication

**Minimum version:** `pidgey-client` `0.1.0` on Node.js 22.12 or later.

The library authenticates with an API token that you give to its constructor.
This page covers the client side of that credential: how it is sent, how it is protected and which transport it travels on.
Obtaining and revoking a token is described in [authentication of the API guide](../pidgey-api/authentication.md).

## Prerequisites

| Requirement | Detail |
| --- | --- |
| The package installed | See [Quick Start of the hub](./README.md#quick-start). |
| An API token with scope `send` | The examples read it from `process.env.PIDGEY_TOKEN`. |
| A reachable Pidgey over HTTPS | The examples use `https://pidgey.example.com`; replace it with your own host. |

## Quick Start

Build the client with the token from the environment. Printing the client does not print the token:

```js
import { PidgeyClient } from 'pidgey-client';

const client = new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'https://pidgey.example.com' });

console.log(client);
console.log(JSON.stringify(client));
```

Expected output:

```text
PidgeyClient {}
{}
```

## The token option

| Property | Behaviour |
| --- | --- |
| Presence | `token` is required; the accepted values are in [Options](./sending.md#options). |
| On the wire | Sent as `Authorization: Bearer <token>` on every attempt, and nowhere else. |
| Storage | Held in private fields of the client, so `console.log(client)` and `JSON.stringify(client)` do not print it. |
| Configuration errors | The message of a `CLIENT_CONFIGURATION` error never contains the token. |

Constructing the client makes no request. Whether the token is accepted is known only from the answer to a `send`.

**Do not:** keep a copy of the token in an object that your application logs.

## Cleartext transport

An `http://` address sends the token in clear text. The constructor therefore checks the host of `baseUrl`:

| `baseUrl` | Needs |
| --- | --- |
| `https://`, any host | Nothing. |
| `http://` on a literal loopback host: `localhost`, any `127.0.0.0/8` address or `[::1]` | Nothing. |
| `http://` on any other host, a LAN address included | `allowInsecureHttp: true`. Without it the constructor throws `CLIENT_CONFIGURATION`. |

The check reads the host as written: no name is resolved, so a name of your own that points at your machine is not a loopback host. Redirects cannot downgrade the connection, because they are [never followed](./errors.md#redirects).

Without the opt-in:

```js
import { PidgeyClient, PidgeyError } from 'pidgey-client';

try {
  new PidgeyClient({ token: process.env.PIDGEY_TOKEN, baseUrl: 'http://pidgey.example.com' });
} catch (error) {
  if (!(error instanceof PidgeyError)) throw error;
  console.log(error.code);
  console.log(error.message);
}
```

Expected output:

```text
CLIENT_CONFIGURATION
baseUrl uses http://, which would send the token in clear text; use https:// or pass allowInsecureHttp: true.
```

The fix is to use `https://`. If the network between your code and Pidgey is one you accept sending the token over in clear text, opt in:

```js
import { PidgeyClient } from 'pidgey-client';

const client = new PidgeyClient({
  token: process.env.PIDGEY_TOKEN,
  baseUrl: 'http://pidgey.example.com',
  allowInsecureHttp: true,
});

console.log('client built');
```

Expected output:

```text
client built
```

**Do not:** set `allowInsecureHttp: true` for a Pidgey reached over a public network.

## Quick reference

| Topic | Rule |
| --- | --- |
| Source of the token | The environment or a secret store (`process.env.PIDGEY_TOKEN`). |
| Header | `Authorization: Bearer <token>`. |
| Printing the client | The token is not shown. |
| `https://` | Nothing to configure. |
| `http://` outside loopback | Needs `allowInsecureHttp: true`. |

## Limitations

- The library takes a token; it does not log in, create, list or revoke tokens.
- One client holds one token. Build one client per token.
- The token cannot be changed on a built client; build a new one to rotate it.

[← Back to the index](./README.md)
