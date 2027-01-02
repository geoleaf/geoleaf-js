# @geoleaf-plugins/position-share

Position sharing plugin for [GeoLeaf JS](https://github.com/geoleaf/geoleaf-js). It sends the
user's GPS position to a backend over an interchangeable transport, and optionally shows where
the other users are.

---

## Installation

```bash
npm install @geoleaf-plugins/position-share
```

> **Note** — Prerequisite: `@geoleaf/core` must be loaded before this plugin.

---

## Quick start

```js
import "@geoleaf-plugins/position-share";

// After GeoLeaf.boot() — GeoLeaf.PositionShare is available on globalThis.GeoLeaf
const cfg = GeoLeaf.PositionShare.getConfig();

// The identifier that labels every sample this browser emits.
console.log(GeoLeaf.PositionShare.getClientId()); // → "loc:3f2504e0-…"
```

Emission is **off by default, twice over**: `enabled` and `mode` must both be opened in the
profile. A position is personal data, so neither a half-filled profile nor a copied snippet can
start sending on its own.

```json
{
    "modules": {
        "position-share": {
            "enabled": true,
            "mode": "manual",
            "transport": "http",
            "endpoint": "https://api.example.com/positions",
            "intervalMs": 30000,
            "minDistanceM": 10
        }
    }
}
```

---

## Configuration — `modules.position-share`

| Key                   | Type                          | Default     | Role                                                                                                            |
| --------------------- | ----------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------- |
| `enabled`             | `boolean`                     | `false`     | hard opt-in                                                                                                     |
| `mode`                | `"auto" \| "manual" \| "off"` | `"off"`     | emit at boot · on user action · never                                                                           |
| `transport`           | `string`                      | `"http"`    | `"http"`, `"websocket"`, or a registered key                                                                    |
| `endpoint`            | `string`                      | —           | POST URL, `https://` without credentials, on an origin the page may send to — required when `transport: "http"` |
| `channel`             | `string`                      | —           | channel, 256 characters at most, no `#`, `+` nor control character — required when `transport: "websocket"`     |
| `intervalMs`          | `number`                      | `30000`     | emission period, 1 000 ms at least; 0, a negative or a non-number is read as the default                        |
| `minDistanceM`        | `number`                      | `10`        | below this movement, nothing is sent                                                                            |
| `showButton`          | `boolean`                     | `true`      | button of the sharing panel (`position-share.panel`, in the profile's menu)                                     |
| `receive.enabled`     | `boolean`                     | `false`     | display the other users                                                                                         |
| `receive.layerId`     | `string`                      | —           | target layer, delegated to `realtime-layer`                                                                     |
| `longitudeField`      | `"lng" \| "lon"`              | `"lng"`     | name of the longitude in what is sent (1.1.0)                                                                   |
| `sendClientId`        | `boolean`                     | `true`      | `false`: the sample leaves without `clientId` (1.1.0)                                                           |
| `resendAfterMs`       | `number`                      | —           | resend a still position after this delay (1.1.0)                                                                |
| `stopOnRefusal`       | `string[]`                    | —           | refusal codes of a `403` that stop the emitter (1.1.0)                                                          |
| `stopOnRefusalStatus` | `number[]`                    | `[403]`     | statuses `stopOnRefusal` applies to (1.2.0)                                                                     |
| `refusalCodePath`     | `string`                      | —           | dotted path of the refusal code in a nested body (1.2.0)                                                        |
| `positionSource`      | `"control" \| "watch"`        | `"control"` | where the position is read (1.2.0)                                                                              |
| `showBadge`           | `boolean`                     | `true`      | the « sharing » badge and its announcements (1.2.0); `false` is honoured in `manual` mode only                  |
| `showMessages`        | `boolean`                     | `true`      | the plugin's notifications (1.2.0)                                                                              |

### The sharing panel

The menu function `position-share.panel` opens a panel with one switch: on while the position leaves
this device, whoever started it. The badge « sharing my position » stays on the map while the emission
runs, whether the panel is open or not. The switch starts the emission even when `enabled` is
`false` — that key governs the start at boot; `mode: "off"` refuses it, and says so.

### What is sent, and when it stops (1.1.0)

- **The names on the wire.** The built-in transports send the longitude as `lng`, or as `lon`
  with `longitudeField: "lon"` — never both — and leave `clientId` out with `sendClientId: false`,
  for a server that refuses a member it does not know. A transport of your own receives the
  canonical payload (`clientId`, `lat`, `lng`, …) and names things itself.
- **A still position is resent.** A server that forgets a position after a few minutes needs to
  hear it again even when nobody moves: `resendAfterMs` (for instance `120000`) resends the last
  position, stamped with the time of sending, once that long has passed without a move past
  `minDistanceM`. It is checked at each cycle, so a resend comes within one `intervalMs` after
  the delay.
- **Nothing leaves while the page is hidden** — a tab in the background, a phone locked —, and the
  page that comes back sends at once. ⚠️ Before 1.1.0 the loop ran hidden too.
- **A refusal can stop the emitter.** With `stopOnRefusal: ["sharing_disabled"]`, a `403` whose
  body declares that code (its `code` or `error`, plain JSON or problem details) stops the emitter
  — the badge comes down, the user is told — and `geoleaf:position-share:refused` carries
  `{ status, code }`; no new attempt follows until someone starts it again. Any other refusal drops
  the sample, as before.
- **Stopping forgets the last position**: a restart sends the position of its own moment, never
  one a previous run left behind.

### For a host that shows the sharing state itself (1.2.0)

Every default is unchanged; each key below is opt-in.

- **A refusal in a nested body.** A server that answers `{"error": {"code": "…", "message": "…"}}`
  is read with `refusalCodePath: "error.code"`, tried before the first-level `code` and `error`,
  under the same bounds (16 384 characters, 3 seconds; 8 segments at most).
- **Which statuses stop.** `stopOnRefusalStatus` lists the statuses `stopOnRefusal` applies to —
  `[403]` by default; a server that refuses for good with a `422` is followed with `[403, 422]`.
  `geoleaf:position-share:refused` carries the actual status.
- **A position source of the plugin's own.** By default the position comes from the core's
  geolocation control, started by a click on it — which also centres the map, and which the user
  can switch off without knowing it feeds the sharing. `positionSource: "watch"` runs a
  `navigator.geolocation` watch of the plugin's own, started and stopped with the emission,
  touching neither the control nor the map, and without needing the geolocation capability. A
  refused permission stops the emitter (`stopped`, reason `permission-denied`); any other error
  leaves it waiting for the next fix. In `auto` mode the emission starts at `geoleaf:app:ready`,
  with no grace period. ⚠️ The sharing panel is declared with the geolocation capability as a
  requirement: without it, drive the emission with `start()` and `stop()`.
- **No identifier when none is sent.** With `sendClientId: false` the identifier is neither minted
  nor kept in the browser's storage, and the payload a transport of your own receives has no
  `clientId`. `getClientId()` still mints one if you call it.
- **The plugin's own UI, switched off piece by piece.** `showButton: false` hides the button of
  the sharing panel, `showBadge: false` the « sharing my position » badge and its announcements,
  `showMessages: false` the plugin's notifications (a start refused, a server refusal). The
  console logs stay.
- **What a profile cannot decide.** A profile is a document; five things are not left to it.
  The `http` transport's `endpoint` must start with `https://` and carry no credentials
  (`user:pass@`): otherwise the emitter does not start and the log says why. When the page lists
  the origins it may send to (`GeoLeaf.Sync.setWriteOrigins`, core 3.33.0), that endpoint is on one
  of them or on the page's own origin: asked at the start and before each sample, a refusal sends
  nothing and stops a running emitter (`stopped`, reason `origin-refused`); without a list every
  origin is accepted, and the log says once that positions leave the page's origin. The page's
  code can keep the sharing from starting by itself (`autoStart: false`, below). In `auto` mode —
  a sharing nobody pressed a button for — the badge is shown even when the profile says
  `showBadge: false`; only the page's own code hides it. And the identifier is replaced once it
  is thirty days old, unless the page's code gives another duration:

    ```js
    GeoLeaf.PositionShare.configure({
        autoStart: false, // never without a gesture, whatever `enabled` and `mode` say
        showBadge: false, // the host shows the sharing state itself, in every mode
        clientIdLifetimeMs: 7 * 24 * 60 * 60 * 1000, // a new identifier every week
    });
    ```

    🛑 `enabled: false` in the application's own configuration is **not** that lock: a profile is
    merged over it, and its `enabled: true` wins. `autoStart: false` is read from code alone; call
    it once the plugin is loaded, before `GeoLeaf.boot()` — later, it stops a sharing that had
    started by itself. The user's button and `start()` are unchanged.

    With `transport: "websocket"`, the connection is the page's but the **channel is the profile's
    choice**: 256 characters at most, without a wildcard (`#`, `+`) nor a control character, and
    no list of origins applies to it. A page that does not want a profile to choose where positions
    are published sets `autoStart: false`: nothing leaves without the user's gesture. What that
    gesture then sends still goes to the profile's channel — the server of the connection decides
    which channels a user may publish on.

- **Forgetting stops.** `clearClientId()` removes the identifier and its date from the browser's
  storage, and stops an emitter that was sending under it (`stopped`, reason
  `identifier-cleared`); an emitter whose profile sends none (`sendClientId: false`) keeps
  running. The host's `GeoLeaf.Storage.forgetDevice()` (core 3.32.0) goes further: it stops the
  emitter whether or not it sends the identifier, then removes the identifier and its date.
- **The state, as events.** `geoleaf:position-share:status` is dispatched on `document` at each
  change of the emitter's state, and at each sample the server accepted; its detail carries no
  position and no identifier. `GeoLeaf.PositionShare.getStatus()` returns the same object at any
  time, for a host that loads after the start.

```js
document.addEventListener("geoleaf:position-share:status", (e) => {
    const { state, reason, lastSentAt } = e.detail;
    // state: "idle" | "waiting" | "sending" | "hidden" | "stopped"
    // reason (stopped only): "user" | "refused" | "permission-denied" | "unmounted"
    //                        | "identifier-cleared" | "origin-refused"
    // lastSentAt: epoch ms of the last accepted sample, or null
});
```

---

## Writing your own transport

Adding a transport modifies no existing code — register a factory under a key, then name that
key in the profile. It must be registered **before** the first send.

```js
import { registerTransport } from "@geoleaf-plugins/position-share";

registerTransport("my-backend", (cfg) => ({
    async send(payload) {
        await fetch(cfg.endpoint, { method: "POST", body: JSON.stringify(payload) });
    },
}));
```

`GeoLeaf.Sync.setWriteOrigins` is not asked for a transport of your own: judge its address yourself,
with `GeoLeaf.Sync.isWriteOriginAllowed(address)`. The built-in HTTP transport does not follow a
redirection — the sample is dropped —: declare the final address.

A rejected `send()` means **this sample is lost**, not "retry later": the plugin keeps no
queue, because replaying a stale position publishes a false fact about where someone is. A
rejection that carries a `status` listed in `stopOnRefusalStatus` (`403` by default) and a `code`
listed in `stopOnRefusal` stops the emitter, as the built-in HTTP transport's does (1.1.0). Your
transport receives the canonical payload — `longitudeField` shapes the built-in transports' wire
only; with `sendClientId: false` the payload itself has no `clientId` (1.2.0).

---

## Authentication

Authentication is **asymmetric between the two built-in transports**, and the difference is
silent:

- **HTTP** — the `connector` plugin replaces `window.fetch` and injects the bearer token, but
  **only when the endpoint shares the origin of `connector.baseUrl`**. Anywhere else, the
  request goes out unauthenticated without a warning.
- **WebSocket** — authentication is that of the connection your page opened with
  `GeoLeaf.Ws.init()`. The `socket.io` and `mqtt` transports send its `auth`; `native-ws` cannot,
  and only sends the cookies of its origin.

---

## License

MIT © Mattieu Pottier
