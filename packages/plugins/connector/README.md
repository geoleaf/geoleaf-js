# @geoleaf-plugins/connector

MIT plugin for GeoLeaf — transparent authentication and `Authorization` header injection on every
GeoJSON / WFS / REST fetch request.

[![npm](https://img.shields.io/npm/v/@geoleaf-plugins/connector)](https://www.npmjs.com/package/@geoleaf-plugins/connector)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

---

## Installation

```bash
npm install @geoleaf-plugins/connector
```

> **Important** — Requires `@geoleaf/core`, declared as a **peer dependency**: install it
> yourself — the plugin uses your copy, and never bundles a second one.

---

## Quick start

Static token — scenario S6 in the table below, for development and public demos:

```html
<script type="module" src="geoleaf-connector.plugin.js"></script>
<script type="module">
    GeoLeaf.Connector.configure({
        baseUrl: "http://localhost:3000",
        getToken: () => "MY_DEV_TOKEN",
    });
</script>
```

> **Note** — A `console.warn` is emitted when the token contains no `.` (not a JWT). This is
> expected in development mode.

---

## Usage scenarios

| Scenario | Config                                      | Use case                                  |
| -------- | ------------------------------------------- | ----------------------------------------- |
| S1       | `getToken: () => 'static'`                  | Development / smoke test without a server |
| S2       | `auth: { endpoint, ui: true }`              | Login modal + JWT + auto refresh (IDB)    |
| S3       | `getToken: () => localStorage.getItem(...)` | Existing SSO — external token             |
| S4       | `getToken: async () => await myAuth.get()`  | Async provider (any identity SDK)         |
| S5       | `auth: { endpoint, ui: false }`             | Token preloaded in IDB — silent           |
| S6       | `getToken: () => 'STATIC_DEV_TOKEN'`        | Non-sensitive data, public demo           |
| S7       | `auth: { endpoint, contract: "pair", … }`   | Access + rotating refresh token (OAuth 2) |

---

## What the server must answer

There are two modes, `getToken` and `auth`, and **no API-key mode**: a key is handed over by
`getToken` and travels as `Authorization: Bearer <key>`. The exchange the `auth` mode expects —
`POST {endpoint}` with `{ login, password }`, a `{ token, expiresIn }` answer, renewal at
`POST {endpoint}/refresh` with the current token as Bearer, and how every status is read — is
written once, in §3 of the
[server contract](https://github.com/geoleaf/geoleaf-js/blob/main/packages/core/docs/SERVER_CONTRACT.md).

A server that issues an access token and a **single-use refresh token** — the shape of an OAuth 2
token endpoint, `access_token` / `refresh_token` / `expires_in` — is served by the second contract,
`auth.contract: "pair"` (below, and §3.3 of the server contract). A server that speaks yet another
dialect — a key read from a header of its own — is served in one of two ways, both described in
§7.6 of the
[security guide](https://github.com/geoleaf/geoleaf-js/blob/main/packages/core/docs/SECURITY.md):
`getToken` with the page's own client, or a thin adapter on the server that answers the contract.

### The `"pair"` contract — access token and rotating refresh token

```javascript
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    auth: {
        contract: "pair",
        endpoint: "https://api.example.com/oauth/token", // POST { login, password }
        refreshEndpoint: "https://api.example.com/oauth/refresh", // POST { refresh_token }
        revokeEndpoint: "https://api.example.com/oauth/revoke", // POST { token } — optional
        probeEndpoint: "https://api.example.com/health", // GET, no token — optional, see below
        ui: true,
    },
});
```

| Gesture  | Request                                        | Answer expected                                                      |
| -------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| Sign-in  | `POST endpoint` `{ "login", "password" }`      | `{ access_token, refresh_token, expires_in, refresh_expires_in? }`   |
| Renewal  | `POST refreshEndpoint` `{ "refresh_token" }`   | the same shape, with a **new** `refresh_token` — no `Bearer` is sent |
| Sign-out | `POST revokeEndpoint` `{ "token": <refresh> }` | `2xx`; a `400` ("already revoked") counts as done                    |

What changes from the default contract, because a refresh token is **single-use** (a server may
revoke the whole family of one presented twice):

- the access token is held **in memory only**; the refresh token is stored in IndexedDB, keyed by
  `baseUrl`. After a reload there is no access token: the first read renews first;
- **one renewal at a time per device**, across tabs: a `navigator.locks` lock, the refresh token
  re-read from the database under it, the new one written before anything else, then the pair
  shared with the other tabs (`BroadcastChannel`), which renew nothing of their own. ⚠️ A browser
  without `navigator.locks` serialises the renewals of one tab only, and says so once in the
  console: two tabs still never present the same token, but one may wait for the other's next
  renewal;
- **a refresh token is presented once** (1.6.0). It is marked in the database, in one committed
  transaction, before it leaves. If the answer never comes — the connection dropped, the page was
  reloaded meanwhile — the token may have been used: it is not presented again, the session ends
  in every tab, and `auth-error` says why (`cause: "responseLost"`) — unless the server declares a
  tolerance (`reuseInterval`, below). A `408`, `429`, `500` or `503` means the server did not
  consume it: the mark is lifted, and the session kept. What was **not** sent leaves no mark, and
  the session is kept;
- the access token is renewed in the background past 80 % of `expires_in`, on a read — no timer;
  and once on a `401`, then the request is replayed;
- `expires_in` and `refresh_expires_in` are the server's: no lifetime is written in the plugin.
  `refresh_expires_in` bounds the session the pre-departure check and `getSession()` are told of;
  `auth.refreshLifetime` stands in for a server that does not send it;
- five minutes before that bound, a dialog says when the session ends and offers to extend it —
  a new sign-in, the only thing that gives a refresh token a new lifetime — or to be left alone;
- a sign-in, a renewal or a sign-out in one tab reaches the others: `token-refreshed` and
  `signed-out` are fired there too.

`refreshEndpoint` and `revokeEndpoint` carry a secret: they follow the HTTPS rule of `endpoint`.
All the members below are refused under the default contract, where they would be silently ignored.

| Member            | Default   | Effect                                                                                                                                                                          |
| ----------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `probeEndpoint`   | —         | A harmless route of the authentication server, asked with a `GET` and no token before each renewal. No answer, or a `502`, `503`, `504`: nothing was sent, the session is kept. |
| `reuseInterval`   | `0`       | How long, in seconds, the **server** tolerates a refresh token presented again. Within it, an answer lost or a reload during a renewal does not end the session.                |
| `refreshLifetime` | —         | The refresh token's lifetime, in seconds, when the server does not send `refresh_expires_in`.                                                                                   |
| `sharedSession`   | `"adopt"` | `"notify"`: a signed-out tab takes no session another one opens. See below.                                                                                                     |
| `secondFactor`    | —         | A sign-in in two steps: password, then a one-time code. See below.                                                                                                              |

> ⚠️ **Declare `probeEndpoint` when the application is used in the field.** A browser does not say
> whether a request that failed had left. Without a probe, only `navigator.onLine` being `false`
> counts as « not sent »: on a network that is there and carries nothing, a renewal that fails ends
> the session. The route is any one that answers (a health check, a public document); from another
> origin, it must allow yours (CORS).

> ⚠️ **Set `reuseInterval` from the server's own setting** — what identity providers call a reuse
> interval, a grace period or a rotation overlap. A value above it makes the plugin present a token
> the server takes for stolen.

### A signed-out tab, and the session another one opens

By default the tabs of one origin share everything: signing in in one signs the others in.
`auth.sharedSession: "notify"` keeps a signed-out tab aside instead. It takes no token from the
other tabs, reads none from the database, renews nothing, and `getSession()` answers `absent`.
`geoleaf:connector:session-available` tells the host, once per session; the tab joins by
**reloading**, or by signing in itself — a second `configure()` in the same page does not.

```javascript
document.addEventListener("geoleaf:connector:session-available", () => {
    showBanner("You are signed in in another tab.", { action: () => location.reload() });
});
```

It is for a host that runs a third-party script while signed out (an anti-robot challenge) and wants
that script never to share a page with a token. ⚠️ It is hygiene, not a security boundary: a hostile
script of the same origin reads the database by itself. Without `BroadcastChannel`, the tab stays
aside and is told nothing. `logout()` ends the device's session from any tab, this one included.

---

### A sign-in in two steps — `secondFactor`

A server that asks for a second factor (a six-digit code from an authenticator application)
refuses the first call with a `403`, a refusal code saying so, and an opaque **challenge** in the
body. The second call posts the challenge and the code to the **same** `endpoint`, and receives
the same pair as a one-step sign-in (1.7.0):

```javascript
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    auth: {
        contract: "pair",
        endpoint: "https://api.example.com/oauth/token",
        refreshEndpoint: "https://api.example.com/oauth/refresh",
        secondFactor: {
            refusalCode: "second_factor_required", // the 403's code — required
            challengePath: "challenge", // where the body carries the challenge (dotted path)
            expiresInPath: "expires_in", // its lifetime in seconds — optional in the body
            challengeField: "challenge", // member names of the second call
            codeField: "code",
            invalidCodeRefusal: "invalid_code", // a wrong code: the challenge stays valid
            expiredRefusal: "challenge_expired", // expired or used: back to the password
        },
        ui: true,
    },
});
```

| Step        | Request                                   | Answer expected                                                   |
| ----------- | ----------------------------------------- | ----------------------------------------------------------------- |
| First call  | `POST endpoint` `{ "login", "password" }` | `403`, code `refusalCode`, body `{ challenge, expires_in? }`      |
| Second call | `POST endpoint` `{ "challenge", "code" }` | the pair — `{ access_token, refresh_token, expires_in, … }`       |
| Wrong code  | the same                                  | a refusal of code `invalidCodeRefusal`: the challenge stays valid |
| Expired     | the same                                  | a refusal of code `expiredRefusal`: the user starts again         |

The refusal code is read as for any refusal — a problem's `code` or `error`, or `auth.readRefusal`
— and, under this setting, the `code` or `error` member of a plain JSON body.

- The window asks for the code in the same form: a numeric field that takes the one-time code the
  device offers (`autocomplete="one-time-code"`), a button to send it, and **Start over**, back to
  the password. A wrong code asks again; an expired challenge — the server says so, or its
  `expires_in` runs out on the device — goes back to the password, saying why.
- The **password is not kept** for the second step, and the challenge never leaves the plugin: no
  event, message or console line carries the password, the challenge or the code.
- A refusal of the second call reaches the host as `login-failed`, with its `status` and `code`
  and without `problem` (that body may echo the challenge). The `403` that asks for the code is not
  a failure: no event.
- Without the setting, nothing changes. With it, a `403` of that code whose body carries no
  challenge fails as it did.
- The session opened in two steps renews like any other.
- A host that keeps its own screen runs the same two steps with `signIn()` and
  `confirmSecondFactor()` — see the API.

## API

### `GeoLeaf.Connector.configure(config)`

```typescript
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    getToken: () => "JWT_TOKEN",
    // — OR —
    auth: {
        endpoint: "https://api.example.com/auth/login",
        contract: "token", // the default — or "pair", see above
        ui: true, // Show login modal if no valid token found — or an object, see below
        requireSession: true, // the default — false: start signed out, see below
        readRefusal: ({ status, contentType, body }) => ({ code, message }), // optional, see below
        signupUrl: "https://app.example.com/signup", // "Create an account" link (optional)
        forgotPasswordUrl: "https://app.example.com/forgot", // "Forgot password" link (optional)
        credentialButton: {
            enabled: true, // "Sign in" entry in the settings, and its panel
        },
    },
});
```

`getToken` and `auth` are mutually exclusive.

With `getToken`, the provider is called for **every** request that needs the token: each
intercepted `fetch`, each vector tile, each GeoJSON load the worker makes. Nothing keeps a copy.
A provider that answers with a promise reaches the tiles on MapLibre 5.21 or later, and the
GeoJSON worker on `@geoleaf/core` 3.4.0 or later; older versions send those requests without a
token. A provider that throws or rejects fails the page's request with its error, while tiles
and worker loads go without a token until it answers again.

### Starting without a session

`configure()` needs a session by default: without one it opens the login window (`auth.ui`), or
rejects with a `ConfigError`. An application whose public part works signed out sets
`auth.requireSession: false`: `configure()` resolves, opens nothing and rejects nothing. Everything
else is in place, the account of the settings included; `openLoginModal()` opens the form when the host
asks, with `mount`, `notice` and `reloadOnSuccess`. A session that ends **later** opens it as usual.

A session found at startup and refused by the server is erased, and `auth-error` says it, in both
cases. A stored session whose renewal cannot be reached is not an absence: it is kept.

### The login window — a modal, or a form in an element of the host

`auth.ui: true` is a modal. The object form configures it, and can mount the **same form** in an
element of the host — a side panel, a drawer on a phone:

```javascript
auth: {
    endpoint: "https://api.example.com/auth/login",
    ui: {
        mount: () => document.querySelector("#side-panel"), // or the element itself
        onDismiss: () => closeSidePanel(), // Escape or the close button
        notice: "Do not sign in on a shared device.", // shown above the fields, as text
        reloadOnSuccess: true, // reload the page once signed in
    },
},
```

| Option            | Effect                                                                                                                                                                                                                                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mount`           | The element to render the form into, or a function called when the window opens. Without it, a modal. Mounted, there is no backdrop and no page-wide focus trap.                                                                                                                                                                               |
| `onDismiss`       | Called when the user closes the window without signing in: the close button or `Escape` in both presentations (anywhere on the page for the modal, on the form when mounted), and a click on the modal's backdrop. Not called when the window closes because the session came back another way, nor when a second `configure()` takes it down. |
| `notice`          | A warning above the fields, rendered as text.                                                                                                                                                                                                                                                                                                  |
| `reloadOnSuccess` | Reloads the page after a successful sign-in: a third-party script loaded while signed out (an anti-robot challenge) never runs in a page that holds a token.                                                                                                                                                                                   |

In both presentations the password field is emptied as soon as the request leaves, and a `429`
whose `Retry-After` says how long keeps the button disabled for that time, with a countdown —
announced to a screen reader when it starts and when it ends, not at every second. A refusal
marks the fields it concerns invalid, described by the error line.

> ⚠️ For a cross-origin server, the countdown needs `Access-Control-Expose-Headers: Retry-After`:
> without it the browser hides the header and the form says « try again later ».

### `GeoLeaf.Connector.openLoginModal()`

Opens the login window manually, in the presentation `auth.ui` asks for. Requires a prior `configure()` call carrying `auth`. There is one
login window at a time: called while it is already on screen, it joins that window and its
promise settles with it.

```javascript
GeoLeaf.Connector.openLoginModal();
```

### `GeoLeaf.Connector.signIn(login, password)` and `confirmSecondFactor(challenge, code)`

The sign-in without the window (1.7.0), for a host that keeps its own screen — the same exchange,
under the configured contract.

```javascript
const result = await GeoLeaf.Connector.signIn(login, password);
if (result.status === "second-factor") {
    // Ask the user for the code, then — `result.challenge` as is:
    await GeoLeaf.Connector.confirmSecondFactor(result.challenge, code);
}
```

- `signIn()` resolves `{ status: "signed-in" }` once the session is stored, or — under
  `auth.secondFactor` — `{ status: "second-factor", challenge, expiresIn? }`, with nothing stored.
- `confirmSecondFactor()` resolves once the session is stored. Its refusal is an `AuthError` whose
  `code` is the server's: `invalidCodeRefusal` keeps the challenge for another try,
  `expiredRefusal` asks for `signIn()` again. It never carries the challenge.
- A success emits `geoleaf:connector:authenticated`. A refusal rejects the call and is **not**
  announced as `login-failed`: the host that called is the one told.
- Both reject with a `ConfigError` before a `configure()` carrying `auth`.

### `GeoLeaf.Connector.getSession()`

The session this plugin holds, read as stored: nothing is renewed, nothing is sent, and the token
is never given.

```javascript
const session = await GeoLeaf.Connector.getSession();
// { state: "valid" | "expired" | "absent", expiresAt: number | null, subject: string | null }
// — null before configure() and in getToken mode, where the host alone knows
```

`subject` (1.8.0) says **who** holds the session without naming them: a SHA-256 digest of the
identifier typed at sign-in and of the API's address — the same for the same person on the same
API, never the identifier itself. It is `null` for a session opened before 1.8.0, and where the
browser has no `crypto.subtle`. The core (3.32.0) stamps each offline capture with it and does
not send, under one person's session, the captures of a `write.auth: "bearer"` layer made under
another's.

`absent` is the one state in which no token can reach this page without a sign-in — here, or in
another tab unless `sharedSession` is `"notify"`. `expired` may still renew: the server decides.

### `GeoLeaf.Connector.logout()`

Ends the session: the stored token is erased, from memory and from the browser's database, and
`geoleaf:connector:signed-out` is fired. A renewal waiting to be retried is disarmed first.
Since 1.8.0 the other tabs of the application are told: each drops the token it holds in memory
and fires `signed-out` too, and a renewal one of them had in flight does not write the session
back. A tab the browser has frozen keeps its copy until the token expires, and can no longer
renew it.

`logout()` erases the token and nothing else. To hand a device over, the host calls the core's
`GeoLeaf.Storage.forgetDevice()` (3.32.0), which also runs this plugin's part: a `logout()`, then the erasure of **every** session stored on
the device, whatever its API — even from a page that never called `configure()`. An erasure the
browser refuses is named in the report's `failed`.

```javascript
await GeoLeaf.Connector.logout();
```

Under `contract: "pair"`, the session is erased in every tab, `signed-out` is fired, and then the
refresh token is revoked at `auth.revokeEndpoint` when one is set: the erasure does not wait for
the revocation — only for a renewal already in flight, whose new token is then the one revoked —
and a revocation that fails still leaves the device signed out. Under the default
contract it calls no route on the server. Either way it erases nothing else: edits waiting to be sent, photos and data
prepared for offline use stay on the device. In `getToken` mode it does nothing — the host
application holds the token, and ends its session itself. It never throws, and does nothing before
`configure()`.

### `createConnector(config)` — ESM named export

For advanced integration cases and unit tests:

```typescript
import { createConnector } from "@geoleaf-plugins/connector";

const conn = createConnector({ baseUrl: "...", getToken: () => "TOKEN" });
const token = await conn.getTokenAsync();
conn.destroy();
```

The instance installs no fetch interception, worker hook, tile bridge or renewal delegate, and never
opens the login window, `auth.ui` included. With `auth.endpoint`, it renews its own reads against
**its** endpoint, and `destroy()` only deactivates its token reads: the `configure()` singleton's
session, renewal included, is never its business. ⚠️ A session is still a `baseUrl`'s: an instance
and `configure()` on the same API share the stored token, and the **page** renews it (1.6.1). The
instance's reads then go through the routes given to `configure()`, and one warning says so when its
own differ. Call `configure()` first: an instance read before it presents the stored token to its
own route.

---

## DOM events

| Event                                         | Detail                                                                      | Fired when                                                                                 | Cancelable |
| --------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------- |
| `geoleaf:connector:authenticated`             | `{ baseUrl }`                                                               | A sign-in succeeded, from the login window or through `signIn()` / `confirmSecondFactor()` | No         |
| `geoleaf:connector:token-refreshed`           | `{ baseUrl }`                                                               | Automatic renewal succeeded — under `"pair"`, in another tab too                           | No         |
| `geoleaf:connector:auth-error`                | `{ baseUrl, error, cause, status?, code? }`                                 | The session ended — under `"pair"`, in another tab too                                     | No         |
| `geoleaf:connector:login-failed`              | `{ baseUrl, error, status?, problem?, code?, serverMessage?, retryAfter? }` | A sign-in from the login window was refused, or could not conclude                         | No         |
| `geoleaf:connector:signed-out`                | `{ baseUrl }`                                                               | `logout()` ended the session, in this tab or in another one                                | No         |
| `geoleaf:connector:session-available`         | `{ baseUrl }`                                                               | Another tab opened a session this one does not take (`sharedSession: "notify"`)            | No         |
| `geoleaf:connector:credential-button-clicked` | `{ baseUrl, authenticated }`                                                | The « Sign in » entry of the settings was pressed                                          | No         |
| `geoleaf:connector:signup-requested`          | `{ url }`                                                                   | "Create an account" clicked                                                                | **Yes**    |
| `geoleaf:connector:forgot-password-requested` | `{ url }`                                                                   | "Forgot password" clicked                                                                  | **Yes**    |

The `cancelable` events let the host application intercept the default behaviour through
`preventDefault()`:

```javascript
document.addEventListener("geoleaf:connector:signup-requested", (e) => {
    e.preventDefault(); // Prevents the link from opening
    myApp.showCustomSignup(); // Show a custom UI instead
});
```

```javascript
document.addEventListener("geoleaf:connector:authenticated", (e) => {
    console.log("Authenticated on", e.detail.baseUrl);
});
```

### Why a session ended

`auth-error` carries a `cause`, for a host that words it itself — `error` is English, for logs:

| `cause`        | What happened                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------- |
| `refused`      | The server refused the renewal, or answered one that cannot renew. `status` and `code` when it gave them.         |
| `responseLost` | `contract: "pair"`: the refresh token was sent and the answer never came. It may be spent, and is not sent again. |
| `hostToken`    | `getToken` mode: the host had no token to give after a `401`.                                                     |

### When the authentication server cannot be reached

`auth-error` means the session **ended**: the renewal was refused (a `401`, a `403`, no renewal
offered, an answer that cannot be used). A renewal that could not **conclude** keeps the session and
fires nothing — no network, a time-out, a `503`, a body cut in transit. Under `contract: "pair"` the
line is drawn at what was **sent**: no network, a probe without an answer, or a `408`, `429`, `500`,
`503` to the renewal keep it; an answer lost after the refresh token left ends it (`responseLost`).
When a session is kept:

- a request that met a `401` gets it back, and the core's drain waits for the session;
- `configure()` resolves when a stored session cannot be renewed right now — with or without
  `auth.ui` — instead of opening a login window that needs the missing network;
- the renewal is tried again when the network returns, when the application comes back to the
  foreground, and when a capture enters the offline queue. Online, in the foreground and with no
  new capture, it waits for the next of those moments.

A server that renews the session and then refuses the token it has just issued — a signing key out
of step between two nodes, a wrong audience — is treated the same way: the session is kept, the
request gets its `401`, and no renewal is tried again for as long as one renewal exchange may take,
except at the moments above. Without that pause, each refused request renewed again, and the
offline queue's resume could loop on it. Each tab waits on its own, and a pair renewed by another
tab does not end that wait (1.6.1).

### What a returning session does to the offline queue

When the session had died, the core's drain stopped at the first `401` and set that capture
aside; it cannot see a sign-in, so it waits. On `authenticated` and on `token-refreshed` naming
its session — the `baseUrl` given to `configure()` — this plugin therefore asks the core to take
them back, through two public calls:

```javascript
await GeoLeaf.Storage.requeueAll("authRequired");
await GeoLeaf.Storage.pushOutbox();
```

An application that signs in by its own means makes exactly those two calls. Without the
offline capability, there is nothing to resume and nothing happens. The session of another API
coming back — an instance of `createConnector()`, another copy of this plugin — resumes nothing.

A session can also come back before the offline engine does: a `configure()` called before
`GeoLeaf.boot()` renews an expired session while `GeoLeaf.Storage` has no engine yet, and both
calls answer `engineUnavailable`. The plugin then waits for `GeoLeaf.Storage.whenReady()`, lets
the core's own first pass end, and makes the two calls — once per page, however many renewals
came before.

### What the pre-departure check learns of the session

`GeoLeaf.Storage.preflight()` — the "can I leave?" check the offline panel shows — carries the
write session (`@geoleaf/core` ≥ 3.11.0): `valid` with its expiry, `expired`, or `absent`. An
expired or absent session makes its verdict `degraded`. In `auth` mode this plugin tells it,
reading the stored token without renewing it. In `getToken` mode it knows nothing of the expiry
and tells nothing: the host, which knows, registers its own reader.

```javascript
GeoLeaf.Sync.registerSessionReader(() => ({ state: "valid", expiresAt: authClient.expiresAt }));
```

The reader must not renew the session, and answers within two seconds — past that, the session
is reported unknown (`null`).

---

### A layer that takes no credential — `write.auth: "none"`

The token goes to every request under `baseUrl`, the offline queue's writes included. A layer
whose write endpoint is public says so in its configuration — `"write": { "auth": "none", … }` —
and the core marks each request of that write: the connector then attaches no token to it,
resolves none, and leaves a `401` on it to the caller. The mark is the `geoleafWriteAuth` member
of the request's `init`; `fetch` ignores it, and it reaches no server. Requires `@geoleaf/core`
3.15.0 — an earlier core sends no mark, and the token is attached as before.

### A refused sign-in says why

When the server refuses a sign-in with an [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)
body — `Content-Type: application/problem+json` — the login window shows its `detail`, or its
`title` when there is no `detail`, under its own message: the server's text, as text, cut at 300
characters, in the server's language. Nothing is asked of the server: a refusal without that
body reads as it always did.

`geoleaf:connector:login-failed` carries the same answer to the host — `status`, and `problem`
with `type`, `title`, `detail` and the whole parsed `body` — for an application that wants its own
wording, or its own next step:

```js
document.addEventListener("geoleaf:connector:login-failed", (e) => {
    const { status, problem } = e.detail;
    if (problem?.type === "https://example.com/problems/second-factor-required") {
        askForSecondFactor();
    } else if (status === undefined) {
        showOfflineNotice(); // the server was never reached
    }
});
```

The application's code for the refusal — a `code` member of the problem, or an `error` member
(the shape of RFC 6749 §5.2) — is in `problem.body`, and on the event, as `code`. A `429` is worded "Too many attempts"; its `Retry-After`, in seconds or as an HTTP
date, is on the event, as `retryAfter` (seconds).

A server that writes its refusals in a shape of its own is read by `auth.readRefusal`, called for a
refused sign-in and a refused renewal whose answer is **not** `application/problem+json`:

```js
readRefusal: ({ status, contentType, body }) => ({
    code: body?.error?.code, // reaches the host: login-failed, auth-error
    message: body?.error?.message, // shown under the window's own, as text, cut at 300 characters
}),
```

`body` is the parsed value when the answer is JSON, its text otherwise, for a body of at most 16,384
characters. A callback that throws, or gives anything but non-empty strings, changes nothing.

It is not `geoleaf:connector:auth-error`, which says an established session ended.

## Security

- The token is **never** passed in a query string.
- The password field is emptied as soon as the sign-in request leaves, and the plugin drops its
  own reference to the password once the exchange ends (`OWASP A02`). A JavaScript string cannot
  be wiped from memory: this bounds how long the plugin holds it, nothing more.
- A redirection of the authentication server is never followed: a `307` or a `308` would hand the
  password, the code or the refresh token to the address it names. A sign-in then fails
  (`login-failed`, error `"Redirection refused"`), and the window says so; a renewal keeps the
  session and is tried again later; a revocation is not confirmed. Configure the final address of
  each route, trailing slash included when the server asks for one.
- `baseUrl` and `auth.endpoint` must use HTTPS (an error is raised otherwise): the first
  receives the token, the second the password — and so must `auth.refreshEndpoint` and
  `auth.revokeEndpoint`, which receive the refresh token, and `auth.probeEndpoint`. `http://` is tolerated, with a console warning,
  only when the URL itself targets a development host — `localhost`, `*.localhost`, the
  loopback addresses, or a name under `.test`, reserved for testing (RFC 6761). A relative URL
  targets the page's own host. Otherwise the page does not matter: a page served on `localhost` may not send a credential over `http://` to a
  remote host or to a LAN address. `auth.signupUrl` and `auth.forgotPasswordUrl` follow the
  same rule.
- The login window's XSS sanitisation relies on `textContent` — no `innerHTML` with user data;
  the host's `notice` is rendered as text too.
- Under `contract: "pair"`, the access token is never written to storage, and no token appears in
  a log, an error message or an exception.
- Vector tiles (MVT) get the token through `map.setTransformRequest()` (MapLibre bridge) when
  the map displays them, and through `window.fetch` when the offline preparation downloads
  them — the same identity in both cases. PMTiles archives get it through `window.fetch`,
  which the `pmtiles` library reads them with.

---

## License

MIT — see [LICENSE](LICENSE).
