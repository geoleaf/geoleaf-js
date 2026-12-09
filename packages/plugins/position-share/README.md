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

| Key               | Type                          | Default  | Role                                                   |
| ----------------- | ----------------------------- | -------- | ------------------------------------------------------ |
| `enabled`         | `boolean`                     | `false`  | hard opt-in                                            |
| `mode`            | `"auto" \| "manual" \| "off"` | `"off"`  | emit at boot · on user action · never                  |
| `transport`       | `string`                      | `"http"` | `"http"`, `"websocket"`, or a registered key           |
| `endpoint`        | `string`                      | —        | POST URL — required when `transport: "http"`           |
| `channel`         | `string`                      | —        | channel — required when `transport: "websocket"`       |
| `intervalMs`      | `number`                      | `30000`  | emission period                                        |
| `minDistanceM`    | `number`                      | `10`     | below this movement, nothing is sent                   |
| `showButton`      | `boolean`                     | `true`   | toolbar button (`manual` mode)                         |
| `receive.enabled` | `boolean`                     | `false`  | display the other users                                |
| `receive.layerId` | `string`                      | —        | target layer, delegated to `realtime-layer`            |
| `longitudeField`  | `"lng" \| "lon"`              | `"lng"`  | name of the longitude in what is sent (1.1.0)          |
| `sendClientId`    | `boolean`                     | `true`   | `false`: the sample leaves without `clientId` (1.1.0)  |
| `resendAfterMs`   | `number`                      | —        | resend a still position after this delay (1.1.0)       |
| `stopOnRefusal`   | `string[]`                    | —        | refusal codes of a `403` that stop the emitter (1.1.0) |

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

A rejected `send()` means **this sample is lost**, not "retry later": the plugin keeps no
queue, because replaying a stale position publishes a false fact about where someone is. A
rejection that carries `status: 403` and a `code` listed in `stopOnRefusal` stops the emitter, as
the built-in HTTP transport's does (1.1.0). Your transport receives the canonical payload —
`longitudeField` and `sendClientId` shape the built-in transports' wire only.

---

## Authentication

Authentication is **asymmetric between the two built-in transports**, and the difference is
silent:

- **HTTP** — the `connector` plugin replaces `window.fetch` and injects the bearer token, but
  **only when the endpoint shares the origin of `connector.baseUrl`**. Anywhere else, the
  request goes out unauthenticated without a warning.
- **WebSocket** — there is **no** authentication. Wrap it in your own registered transport if
  you need one.

---

## License

MIT © Mattieu Pottier
