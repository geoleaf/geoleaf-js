---
title: "GeoLeaf Core — Security Guide"
description: "Content Security Policy to serve with GeoLeaf, its security architecture, authentication, disclosure process and what a lost device keeps."
---

# GeoLeaf Core — Security Guide

**Applies to:** `@geoleaf/core` v4.x

> Guide for consumers of `@geoleaf/core`. It covers the required CSP directives, the security architecture, the responsible disclosure process, authentication, and what a lost device keeps.

---

## 1. Recommended Content Security Policy (CSP)

GeoLeaf depends on MapLibre GL JS (WebGL, workers) and on external map resources. The recommended minimal CSP is:

```http
Content-Security-Policy:
  default-src 'self';
  script-src  'self';
  style-src   'self';
  img-src     'self' data: https:;
  connect-src 'self' https:;
  worker-src  'self' blob:;
  font-src    'self';
```

::: info

`connect-src` takes `wss:` as soon as a realtime layer or the `websocket` plugin opens a socket, and `img-src` takes `blob:` when a photo held on the device is shown before it is sent — the field renderer displays it from an object URL. The block above is the core alone, with no plugin.

`font-src` is `'self'` because the core loads no external font — the typeface is a system stack. The authoritative value is the one in [security/SECURITY_CONTRACT.md](security/SECURITY_CONTRACT.md) §4; both tables describe the same object.

:::

::: warning

This table is the minimum required by the **core**, not the policy of the deployed demonstration application. The two do not coincide, and do not have to: the demonstration application serves `font-src 'self' data:` (the `data:` covers its embedded icon fonts), declared in its own `index.html`. An integrator composing their own document starts from the table above; there is no need to inherit the demonstration application's requirements.

:::

> **Strict `style-src` (no `'unsafe-inline'`)**: since v2.2.1, GeoLeaf no longer requires `'unsafe-inline'`. Dynamic styles are applied through the CSSOM property by property (`element.style.setProperty`, public helper `GeoLeaf.Helpers.applyCssText`) or through CSS classes — forms that are **not** subject to `style-src`, unlike `element.style.cssText`, `setAttribute('style', …)` and `style` attributes (now eliminated from rendering: markers, panels, sprite). For the full inventory and CSP matrix, see [security/SECURITY_CONTRACT.md](security/SECURITY_CONTRACT.md) §4.

> **`worker-src 'self' blob:`** — `'self'` is what the workers need: the MapLibre worker is a same-origin `.mjs` module loaded by its URL, and so is GeoLeaf's GeoJSON worker. `blob:` covers the engine's fallback, taken only when MapLibre itself is loaded from another origin than the page (a CDN): it then starts its worker from a blob URL.

### Trusted Types

A page that enforces Trusted Types (`require-trusted-types-for 'script'`) refuses a plain string at the `DOMParser parseFromString` sink. The core parses markup and XML only through its own policy, named **`geoleaf-core`** — a name that does not change between versions. List it in the page's `trusted-types` directive, next to the policies of your own:

```http
Content-Security-Policy:
  require-trusted-types-for 'script';
  trusted-types geoleaf-core default;
```

- **What the policy covers.** Every `DOMParser` parse of the core: stripping markup to text, the HTML and SVG sanitisers, the profile's icon sprite, WMTS capabilities, the map credit. These parses are inert — a document built by `DOMParser` runs nothing — and the core rebuilds through an allowlist, or reduces to text, whatever it keeps. The policy object is never exposed. The engine's own credit control, which handed each credit to `DOMParser` as a string, is not used: the core renders the credit itself, with the same markup and display rules. The plugins of this repository parse through the core's `GeoLeaf.Security.parseXml` and `GeoLeaf.Security.stripHtml`.
- **When the name is not listed.** Creating the policy fails, silently: no exception, nothing logged. The core then parses plain strings, as it always did, and the page's `default` policy decides whether they pass.
- **`Element innerHTML`.** No source of the core, of the plugins of this repository or of its shared libraries assigns a string to `innerHTML`: interface components build nodes, the hover tooltip writes escaped markup through one sink of the core that parses it under `geoleaf-core`, and a popup opened from a string is handed to the engine as nodes rather than through `Popup.setHTML`. A page's `default` policy may refuse both `DOMParser parseFromString` and `Element innerHTML`: the map boots, tooltips and popups open. The markup of such a popup is the caller's, as written — it is not sanitised by the core.
- **The core's worker.** The address the core's GeoJSON worker is started from is created by `geoleaf-core` too — for an `http(s)` address of the page's own origin, and nothing else: the rule throws on any other. A page's `default` policy may refuse that address in `createScriptURL`.
- **What it does not cover.** The map engine starts its own worker: hand MapLibre a policy through its `setTrustedTypesPolicy`, or its worker address reaches the page's `default` policy (`createScriptURL`). So does anything the engine or a plugin from outside this repository assigns on its own.

---

## 2. GeoLeaf Core security architecture

GeoLeaf implements several independent layers of protection:

| Layer              | Module                               | Key functions                                                                                                                                                                       |
| ------------------ | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| XSS protection     | `kernel/security/`                   | `escapeHtml()`, `escapeAttribute()`, `sanitizeHTML()`, `sanitizeSvgContent()`                                                                                                       |
| DOM security       | `kernel/security/dom-security.ts`    | `DOMSecurity.setTextContent()`, `DOMSecurity.setSafeHTML()` — no direct `innerHTML`                                                                                                 |
| Input validation   | `kernel/security/validators.ts`      | URL protocol allowlist (`https:`, `http:`, `data:image/*`), coordinate bounds, GeoJSON structure                                                                                    |
| Fetch security     | `utils/general/fetch-helper.ts`      | URL validation + rate limiting (50 requests / 10 s / domain)                                                                                                                        |
| Error sanitisation | `utils/errors/errors.ts`             | `sanitizeErrorMessage()` — escapes HTML in error messages                                                                                                                           |
| Prototype guard    | `utils/general/object-path-guard.ts` | `isUnsafeKey()` / `hasUnsafeSegment()` — **single canonical** blocklist (`__proto__`, `constructor`, `prototype`), imported by every sink that writes under a key it did not choose |

### Covered vectors (summary)

- **DOM injection** — feature popup and side panel built as DOM nodes, hover tooltip written as escaped text through a sink that accepts nothing else, icons, markers and the profile sprite passed through an allowlist, the map credit rebuilt node by node. No shipped source assigns a string to `innerHTML`; a new site is refused at lint.
- **URL injection** — links, images and data addresses (`url`, `website`, `image` fields, tile and data sources) validated by `validateUrl()`; permalink coordinates by `validateCoordinates()` and `validateNumber()`.
- **Prototype pollution** — JSON profile config, **a profile's `modules` bag**, POI properties, GeoJSON styles, a permalink (its compact payload, and the names of its per-field `gl_f.*` parameters): blocked by the **single canonical** blocklist above; the permalink additionally goes through a type revalidation. A new unguarded write under a dynamic key fails `npm run check:dynamic-key-writes`.

No count of vectors is written here: the inventory is the contract's, and a number copied beside it drifts.

For the full inventory with source files and tests, see [security/SECURITY_CONTRACT.md](security/SECURITY_CONTRACT.md).

---

## 3. CSRF — no client-side module

`GeoLeaf.Security.CSRFToken` was removed in 3.4.0. It minted its token in the browser and checked it in the same context, so no server could verify it: it protected nothing while reading like a protection. GeoLeaf authenticates writes with the bearer token of `@geoleaf-plugins/connector`, which adds it to the requests it intercepts — and a browser never attaches a bearer token on its own, which is the condition a CSRF attack relies on.

---

## 4. Known limitations

| Limitation                                    | Reason                                     | Mitigation                                                                                                                                                             |
| --------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data:` URLs allowed for images               | POI profiles support base64 icons          | Exact MIME whitelist (`ALLOWED_DATA_URL_TYPES`, via `_validateDataUrl()`) — not an `image/*` prefix test                                                               |
| `http:` allowed by default in `validateUrl()` | Non-HTTPS contexts (development, intranet) | Enforce HTTPS at the deployment layer (CSP `upgrade-insecure-requests`, HSTS). `{ httpsOnly: true }` hardens only a call you make yourself: there is no setting for it |
| Unauthenticated service worker                | Outside the scope of the library           | Implement service worker authentication in the application                                                                                                             |

---

## 5. Responsible disclosure

**Do not report vulnerabilities through public GitHub issues.**

### Contact

|                   |                           |
| ----------------- | ------------------------- |
| Email             | **contact@geoleaf.dev**   |
| Acknowledgement   | Within 48 h               |
| Initial triage    | Within 5 days             |
| Fix or workaround | Within 30 days            |
| Public disclosure | After the fix is released |

GeoLeaf follows a **coordinated disclosure** model. Please allow time for the vulnerability to be addressed before any publication.

### Scope

**In scope:** XSS in the security module, prototype pollution, unsafe HTML injection through the DOM, URL validation bypass, dependency vulnerabilities with a direct exploitation path.

**Out of scope:** vulnerabilities in MapLibre GL JS or other dependencies (report them to those projects directly), physical access, social engineering, unsupported versions (any major release earlier than the current one), denial of service.

---

## 6. References

| Document                                                                                   | Description                                               |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| [security/GeoLeaf_Security_README.md](security/GeoLeaf_Security_README.md)                 | Full API of the security module (signatures, examples)    |
| [security/SECURITY_CONTRACT.md](security/SECURITY_CONTRACT.md)                             | Exhaustive inventory of injection vectors and their tests |
| [.github/SECURITY.md](https://github.com/geoleaf/geoleaf-js/blob/main/.github/SECURITY.md) | Official security policy (responsible disclosure)         |

---

## 7. HTTP authentication — JWT integration guide

> This section covers integrating the `@geoleaf-plugins/connector` plugin with external authentication providers. For installation and basic scenarios, see the `docs/CONNECTOR_GUIDE.md` shipped by `@geoleaf-plugins/connector` — that guide belongs to the plugin package, not to the core.

---

### 7.1 HTTP protocol expected by `@geoleaf-plugins/connector`

The wire contract — the sign-in and renewal requests, the fields each answer must carry, and how
every status is read — is written once, in §3 of the [server contract](./SERVER_CONTRACT.md). What
it means for security:

- The token travels in `Authorization: Bearer <token>`, never in a query string. GeoLeaf never
  decodes it.
- `expiresIn` is a lifetime **in seconds**, and sign-in fails without it.
- **A renewal the server refuses ends the session** — a `404` included: the token is erased and
  `geoleaf:connector:auth-error` is emitted. A server that offers no `POST {endpoint}/refresh`
  therefore ends every session 30 seconds before its expiry. ⚠️ This page used to call the refresh
  route "optional", and said a `404` "degrades silently" with the token staying in use until it
  expires: the session does end then, and loudly.
- Signing out calls no route: a token that must stop working before its expiry has to be revoked
  by the server.
- Under `auth.contract: "pair"` (connector 1.5.0), the access token is held **in memory only** and
  the single-use refresh token is persisted; renewals are serialised per device across tabs, and
  signing out revokes the refresh token when `auth.revokeEndpoint` is set — §3.3 of the server
  contract. From 1.6.0 a refresh token is presented **once**: an answer lost after it left ends the
  session on this device (`auth-error`, `cause: "responseLost"`) rather than risk a replay, which a
  server may answer by revoking every session of the user.
- Two tabs of one origin share the session. `auth.sharedSession: "notify"` (connector 1.6.0) keeps a
  signed-out tab out of it, for a page that runs a third-party script while signed out. ⚠️ **It is
  hygiene, not a boundary**: every script of an origin reads the same IndexedDB and may listen to the
  same channel. What isolates a hostile script is another origin.
- What a server says of a refusal — a problem's `detail`, or the message `auth.readRefusal` gives —
  is shown as **text**, cut at 300 characters.
- A sign-in in two steps (`auth.secondFactor`, connector 1.7.0) sends the password **once**: the
  second step carries the server's single-use challenge and the code. Neither the password, the
  challenge nor the code reaches an event, a message or the console; a refusal of the second step
  reaches `login-failed` without its body, which may echo the challenge.

---

### 7.2 JWT token lifecycle

The plugin manages the token through a three-level cache cycle:

| Phase               | Behaviour                                                                           |
| ------------------- | ----------------------------------------------------------------------------------- |
| `configure()`       | Reads the session once: IndexedDB → RAM, and renews an expired token                |
| Synchronous access  | RAM only — the MapLibre bridge and the worker hook, in `auth.endpoint` mode         |
| Asynchronous access | RAM → IDB → refresh if expiry < 5 min                                               |
| Proactive refresh   | Triggered in the background if expiry < 5 min, without blocking the current request |
| Expiry              | Forced refresh; `geoleaf:connector:auth-error` only if the renewal is **refused**   |
| `401` retry         | One retry at most after a refresh attempt; otherwise the **server's own** `401`     |
| Outage              | A renewal that cannot conclude keeps the session and fires nothing (see below)      |

**Persistence:** IndexedDB, database `geoleaf-connector`, store `auth-tokens`, key `baseUrl`.  
The token survives page reloads but **not** navigation to another origin.

**Only a refusal ends a session.** A renewal the server refuses — a `401`, a `403`, no renewal
offered, a `501`, an answer received whole but unusable — erases the stored token and fires
`geoleaf:connector:auth-error`. A renewal that cannot **conclude** — no network, the time budget spent
(the whole exchange is bounded, body included), a `408`, `429`, `500`, `502`, `503` or `504`, a
body cut in transit — keeps the session: the request gets its `401`, `configure()` resolves
instead of blocking, and the renewal is tried again when the network returns, when the page
comes back to the foreground, and when a capture enters the offline queue. Under
`auth.contract: "pair"` the line is drawn at what was **sent**, not at what came back: a refresh token
that left and whose answer never came ends the session — §3.3 of the server contract. A renewed token is
stored, and a refused one erased, only if it is still the one the renewal presented — a sign-in
or a sign-out made meanwhile wins. With no stored session at all, a `401` is returned as the
server sent it, without a renewal and without `geoleaf:connector:auth-error`.

**Security constraints enforced by the code:**

| Constraint                   | Behaviour                                                                                                                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTPS required in production | `ConfigError` thrown if `baseUrl` or `auth.endpoint` uses HTTP toward a host that is not a development host — `localhost`, `*.localhost`, loopback, `*.test`. The destination is judged, not the page                                                   |
| Token in the header only     | `Authorization: Bearer {token}` — never in a query string                                                                                                                                                                                               |
| Password not kept            | Sent once, in the sign-in request; the field is emptied as the request leaves and the plugin drops its reference when the exchange ends (OWASP A02). A JavaScript string cannot be overwritten: the value stays in the browser's memory until collected |
| Non-JWT token                | `console.warn` if the token contains no `.` — **only in `getToken` callback mode** (not in `auth.endpoint` mode)                                                                                                                                        |
| Modal XSS                    | `textContent` only in the login modal — no `innerHTML` with user data                                                                                                                                                                                   |

---

### 7.3 Choosing the authentication mode

`getToken` and `auth` are **mutually exclusive** — a `ConfigError` is thrown if both are provided.

| Mode                   | Configuration                   | Use case                                                                                                                                                                                                                            |
| ---------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Standalone + modal** | `auth: { endpoint, ui: true }`  | Own backend returning `{ token, expiresIn }`; the modal is handled by the plugin                                                                                                                                                    |
| **Silent standalone**  | `auth: { endpoint, ui: false }` | Token preloaded into IDB during an earlier session — no modal. If no session is stored, or its renewal is refused, a `ConfigError` is thrown; a stored session whose renewal cannot be reached is kept, and `configure()` resolves. |
| **Async callback**     | `getToken: async () => token`   | External SSO through an identity SDK running in the page — the plugin delegates resolution                                                                                                                                          |

---

### 7.4 Mode callback (`getToken`) — delegating to an identity provider

Use this mode when an identity SDK already runs in the page and owns the session: it holds the
token, refreshes it, and the connector merely reads the current value at each request.

```js
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    getToken: async () => {
        // Ask the SDK to refresh if the token expires within 30 s, then hand it over.
        await authClient.refreshIfExpiringWithin(30);
        return authClient.token ?? null;
    },
});
```

**Returning `null` sends the request without a token.** If the server answers `401`, the connector
asks once more, and a second `null` emits `geoleaf:connector:auth-error`. Never return an expired
token to avoid a `null` — a silent `401` is harder to diagnose than an explicit auth error.

The provider is called for every request that needs the token — each intercepted `fetch`, each
vector tile, each GeoJSON load the worker makes — and nothing keeps a copy. A provider that
answers with a promise reaches the tiles on MapLibre 5.21 or later and the worker on
`@geoleaf/core` 3.4.0 or later. One that throws or rejects fails the page's request with its
error; tiles and worker loads go without a token until it answers again.

A JWT signed with RS256 is passed straight into `Authorization: Bearer`, unchanged.

---

### 7.5 Mode `auth.endpoint` — a login endpoint on your server

Use this mode when the server exposes a login route. The connector posts
`{ login, password }` as **JSON** and expects `{ token, expiresIn }` back. When `ui: true`, the
plugin renders the modal itself.

```js
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    auth: {
        endpoint: "https://api.example.com/api/auth/login",
        ui: true,
    },
});
```

**Refresh is derived, not configured**: the connector reaches `POST {endpoint}/refresh`
automatically — with the endpoint above, that is `/api/auth/login/refresh`. A server that answers
`{ access_token, refresh_token, expires_in }` and rotates its refresh token is configured with
`auth.contract: "pair"` and an explicit `auth.refreshEndpoint` instead — §3.3 of the
[server contract](./SERVER_CONTRACT.md).

⚠️ **`expiresIn` is frequently missing.** Many JWT libraries return only the token, and their
default success response carries no lifetime. Without it, sign-in fails ("Invalid server response:
missing token or expiresIn"). If your library omits it, add it to the response payload — its own
token-TTL setting is the value to expose.

---

### 7.6 Three traps that do not depend on which server you run

**① A native OAuth 2.0 password flow is NOT compatible with this contract.** The ROPC grant
(RFC 6749 §4.3, the `/token` endpoint of most OIDC servers) expects `grant_type=password` encoded
as `application/x-www-form-urlencoded`. The connector sends **JSON** — under both its contracts:
`auth.contract: "pair"` reads the OAuth 2 **answer** (`access_token`, `refresh_token`,
`expires_in`), not the grant's request. Two ways out: use the callback mode of §7.4 with the
provider's own SDK, or put a thin adapter in front:

```
POST /api/auth/login          ← receives { login, password }   (connector format)
    → POST <provider> /token  ← grant_type=password, form-encoded
    ← { token: access_token, expiresIn: expires_in }
```

⚠️ Note that ROPC is **deprecated by most modern providers** — prefer §7.4 when the provider
offers a browser SDK.

**② Opaque tokens are accepted, but only in one of the two modes.** Some API-token schemes issue
opaque strings rather than JWTs. Because they contain no `.`, the plugin emits a `console.warn`
**in `getToken` mode**. Through `auth.endpoint` that check does not apply and no warning is
emitted — the mode you choose changes the diagnostics you get, not the validity of the token.

**③ Field names are part of the contract.** The connector sends `login`, not `username`. Servers
whose login route reads `username` need an explicit mapping — most authentication layers expose a
setting for exactly this, and getting it wrong yields a `401` with no other symptom.

---

## 8. A lost or stolen device

GeoLeaf keeps on the device what it needs to work without a network, and does not encrypt it: a
key the application can derive would protect nothing ([Direction](./DIRECTION.md), "What is
guaranteed"). Whoever unlocks the device, or reads its storage, reads what this section lists.
What protects a lost device lies outside the library — the device's own encryption and lock, a
remote wipe by your fleet management, and your server refusing the session.

### 8.1 What stays on the device

| Where                                                    | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IndexedDB `geoleaf-db`, store `features`                 | The entities pulled for offline use, and those edited on the device — each a GeoJSON feature, attribute values included                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `geoleaf-db`, store `outbox`                             | The edits the server has not accepted yet. An entry names its entity; the values are in `features`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `geoleaf-db`, store `local_images`                       | Photos taken offline, or whose upload failed, as binary files, with the opaque name of who took them when the session gives one — until the server acknowledges them. A photo on a field that declares no upload endpoint is never uploaded, and stays                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `geoleaf-db`, store `conflicts`                          | The server's version of each entity a last-write-wins push overwrote                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `geoleaf-db`, stores `layers`, `metadata`, `preferences` | What was prepared for offline use — layer data, tiles, styles, sprites, glyphs — its manifest, and the engine's state: what each pull learned, the last synchronisation time, option lists                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| IndexedDB `geoleaf-connector`, store `auth-tokens`       | In `auth.endpoint` mode only: the session token, its expiry and the API's address (§7.2). Never the password — but a JWT is readable by whoever holds it: what your server puts in its claims is on the device too                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Cache Storage, caches named `geoleaf-…`                  | The application's files, the profile's resources, the tiles viewed, and other responses kept as an offline fallback. The service worker keeps no response to a request that carries an `Authorization` header or is sent with `credentials: "include"`, nor one the server marks `private` or `no-store`. Since 3.32.0 its run-time fallback cache also keeps no answer of the page's own origin asked with that origin's cookies (the default of `fetch`), and holds 200 entries at most, the oldest leaving first — a server that authenticates by cookie should still mark its responses `private`. A copy is dropped when the server answers 401, 403, 404 or 410 for it |
| `localStorage`                                           | Display choices — theme, language, palette, last profile, dismissed install banners. With `@geoleaf-plugins/measure`: the measures and annotations drawn, a GPS measure being the device's own track (`GeoLeaf.Measure.clearAll()` erases them). With `@geoleaf-plugins/position-share`: the random identifier sent with every position (`GeoLeaf.PositionShare.clearClientId()`)                                                                                                                                                                                                                                                                                            |

GeoLeaf sets no cookie.

**One call erases what GeoLeaf keeps, and the others erase one thing each:**

- `GeoLeaf.Storage.forgetDevice()` (since 3.32.0) is the call for a device handed to someone
  else. It empties every store of `geoleaf-db`, deletes the `geoleaf-…` caches except the one of
  the application's own files, removes the display choices above and the log's record, and runs the
  part each plugin registered: the connector ends the session it holds and erases those kept for
  other APIs, `position-share` stops sharing and erases its identifier, `measure` erases the saved
  measures, `studio` its draft and files. 🛑 It **refuses while edits or photos wait to be sent**,
  and says how many: `{ discardUnsent: true }` erases them too. Read `failed`: it names what could
  not be erased. It keeps
  the application shell and the service worker's registration, so the page still opens
  off-network, and whatever the host page stored itself. Views already drawn still show what
  they loaded: reload before handing the device over.
- `GeoLeaf.Connector.logout()` erases the token, from memory and from `auth-tokens`, and emits
  `geoleaf:connector:signed-out` — in the other tabs of the application too, which drop their
  copy. Under `auth.contract: "pair"` it also asks the server to revoke the session. It erases
  nothing else: edits, photos and prepared data stay. In `getToken` mode it erases nothing — the
  host application holds the token, and keeps it where it chooses.
- `GeoLeaf.Storage.clearAll()` empties what was prepared for offline use and the engine's state.
  It leaves entities, edits, photos and conflicts alone, by design.
- An edit leaves the device when the server accepts it, or when an edit that is quarantined, or
  held for another person's session, is discarded, one at a time (`GeoLeaf.Storage.discardQuarantined()`). Nothing evicts it to make room.
- Unmounting the application (`unmount()`) leaves stored data in place.

### 8.2 When a device is lost

**A lost device cannot sign out: its session ends on your server.**

- In `auth.endpoint` mode, revoke the session there: reject the token on your data routes, and
  refuse its renewal — the renewal presents the stored token, expired or not, and your server
  decides (§3.2 of the [server contract](./SERVER_CONTRACT.md)). The next request the device makes
  gets a `401`, the renewal that follows is refused, and the device erases the token and emits
  `geoleaf:connector:auth-error`. For as long as it stays offline, it keeps the token — and the
  data.
- A token copied off the device works wherever it is presented, until it expires or your server
  rejects it. `expiresIn` bounds the first; revocation is the second.
- In `getToken` mode, the session belongs to the host's identity provider, and so does revoking
  it.
- **Edits not yet sent exist only on the device**, and are lost with it. Since 3.32.0 an edit of
  a layer declaring `write.auth: "bearer"` is sent only under the session that made it, when the
  holder of the session can be named (the connector names it in `auth.endpoint` mode): if the
  device comes back and somebody else signs in, it waits. An edit nobody could be named for, or
  of a layer that does not declare `"bearer"`, is sent by the next session that signs in.

### 8.3 What GeoLeaf does not provide

- **Encryption at rest** — the decision is in [Direction](./DIRECTION.md).
- **A remote wipe.** Erasing a lost device belongs to your fleet management.
- **A call that erases what the host page or a plugin without a step stored** —
  `GeoLeaf.Storage.forgetDevice()` erases what GeoLeaf and the plugins that registered with it
  keep (§8.1).
- **A wall between the users of one device.** The session is kept apart — sign-out in every tab,
  an edit sent under the session that made it, `forgetDevice()` — but what is stored is readable
  by whoever holds the device ([Direction](./DIRECTION.md)).
