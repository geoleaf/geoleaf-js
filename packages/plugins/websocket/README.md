# @geoleaf-plugins/websocket

Real-time transport plugin for [GeoLeaf JS](https://github.com/geoleaf/geoleaf-js): plain WebSocket, Socket.IO or MQTT. It
provides one connection with automatic reconnection, offline buffering and built-in metrics.

---

## Installation

```bash
npm install @geoleaf-plugins/websocket
```

> **Note** — Prerequisite: `@geoleaf/core` must be loaded before this plugin.

---

## Quick start

```js
import "@geoleaf-plugins/websocket";

// After GeoLeaf.boot() — GeoLeaf.Ws is available on globalThis.GeoLeaf
await GeoLeaf.Ws.init({
    transport: "native-ws",
    url: "wss://api.example.com/ws",
    reconnect: { maxRetries: 10 },
    heartbeat: { enabled: true },
});

// Subscribe to a channel
const unsubscribe = GeoLeaf.Ws.subscribe("poi-updates", (payload) => {
    console.log("POI update received:", payload);
});

// Send a message
GeoLeaf.Ws.send("user-action", { type: "map-click", lngLat: [2.35, 48.85] });

// Clean shutdown
GeoLeaf.Ws.destroy();
```

---

## Configuration — `WsPluginConfig`

Passed to `GeoLeaf.Ws.init()`.

| Option                     | Type                         | Default     | Description                                                                                                                                                   |
| -------------------------- | ---------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `transport`                | `string`                     | —           | Transport key. Built in: `"native-ws"`, `"socket.io"`, `"mqtt"`. See [Transports](#transports) and [Custom transport](#custom-transport).                     |
| `url`                      | `string`                     | —           | Address of the server. Required. `wss://` (`https://` is taken too by `socket.io`) in production.                                                             |
| `auth`                     | `JwtAuth \| CredentialsAuth` | `undefined` | See [Authentication](#authentication). Not used by `native-ws`.                                                                                               |
| `socketIo`, `mqtt`         | `object`                     | `undefined` | Settings of these two transports. See [Transports](#transports).                                                                                              |
| `reconnect.initialDelayMs` | `number`                     | `1000`      | Delay before the first retry (ms). See [Reconnection](#reconnection).                                                                                         |
| `reconnect.maxDelayMs`     | `number`                     | `30000`     | Ceiling of the exponential backoff (ms).                                                                                                                      |
| `reconnect.maxRetries`     | `number`                     | `10`        | Maximum number of retries. `0` means unlimited (recommended for offline-first PWAs).                                                                          |
| `heartbeat.enabled`        | `boolean`                    | `false`     | Enables ping/pong keep-alive.                                                                                                                                 |
| `heartbeat.intervalMs`     | `number`                     | `25000`     | Interval between pings (ms).                                                                                                                                  |
| `heartbeat.timeoutMs`      | `number`                     | `5000`      | How long to wait for the pong before declaring the connection lost (ms). Must be `< intervalMs`.                                                              |
| `queueOnDisconnect`        | `boolean`                    | `true`      | Buffers outgoing messages while disconnected.                                                                                                                 |
| `maxQueueSize`             | `number`                     | `100`       | Maximum buffer size. On overflow, the oldest message is evicted.                                                                                              |
| `maxMessageBytes`          | `number`                     | `33554432`  | Largest message read, in bytes. A larger one is set aside, with `geoleaf:ws:message-dropped` and a warning once a minute at most. Not applied by `socket.io`. |
| `allowProfileWildcards`    | `boolean`                    | `false`     | Lets a layer of the profile subscribe to `+`, `#` or `$share/`. See [Channels read by a layer](#channels-read-by-a-layer).                                    |

### Full example

```js
await GeoLeaf.Ws.init({
    transport: "native-ws",
    url: "wss://api.example.com/ws",
    reconnect: {
        initialDelayMs: 500,
        maxDelayMs: 60000,
        maxRetries: 0, // unlimited — offline-first PWA
    },
    heartbeat: {
        enabled: true,
        intervalMs: 30000,
        timeoutMs: 8000,
    },
    queueOnDisconnect: true,
    maxQueueSize: 50,
});
```

---

## Reconnection

Each retry waits twice as long as the one before, up to `reconnect.maxDelayMs`. Part of that time is drawn at random,
between half of it and the whole, so that all the clients of a server that restarts do not come back at once.

The retries are counted again from zero **after a connection has held for 30 seconds**. A server that accepts the
connection and closes it at once is therefore retried like one that refuses it, and given up after `maxRetries`: the
state becomes `failed`. The retries start again, all given back, when the browser says the network is back (`online`), or when
you call `reconnect()`. A refused credential is not tried again by the network: only `reconnect()` does.

---

## Transports

| Key         | Protocol                       | Address                | Downloaded                             |
| ----------- | ------------------------------ | ---------------------- | -------------------------------------- |
| `native-ws` | JSON frames over a WebSocket   | `wss://`               | On demand, a small file of the plugin  |
| `socket.io` | Socket.IO 4                    | `https://` or `wss://` | 14 KB gzipped, when `init()` names it  |
| `mqtt`      | MQTT 3.1.1 or 5 over WebSocket | `wss://`               | 108 KB gzipped, when `init()` names it |

A layer that reads a channel does not know which one is in use: its declaration stays the same. On an `https` page, an
address in clear (`ws:`, `http:`, `mqtt:`) is refused by `init()`, which says the form expected.

**With a credential, an address in clear is refused on every page**, in development too: `auth`, a name and a password
written in the address, or a parameter of the address such as `token` or `api_key`. The only exception is the machine
itself: `localhost`, `*.localhost`, `127.0.0.1` and `::1`. A broker reached by its address on the local network needs TLS.

- **Add the host to `connect-src`** if the page sets a Content-Security-Policy: `wss://broker.example.com`, and
  `https://…` too for Socket.IO with `polling`. Neither library needs `eval` nor a `blob:` worker here.
- **Without a network, neither library is there.** They are not part of what an offline preparation keeps: a live stream
  needs a connection anyway. A library that cannot be fetched is retried like a server that does not answer.
- **There is one reconnection, the plugin's.** The libraries' own is off: `reconnect` rules the three transports.
- **A server that stays silent for 10 seconds** during the connection counts as a failed attempt.

### Socket.IO

A channel is the name of an event: `subscribe("levels", …)` receives what the server emits with
`socket.emit("levels", payload)`, and `send("orders", payload)` emits `orders`.

```js
await GeoLeaf.Ws.init({
    transport: "socket.io",
    url: "https://live.example.com",
    auth: { type: "jwt", token: await fetchToken(), refreshCallback: fetchToken },
    socketIo: { namespace: "/sensors", path: "/live/socket.io" },
});
```

| Option               | Type      | Default        | Description                                                      |
| -------------------- | --------- | -------------- | ---------------------------------------------------------------- |
| `socketIo.namespace` | `string`  | `"/"`          | Namespace to join.                                               |
| `socketIo.path`      | `string`  | `"/socket.io"` | Path of the server, when it sits behind a prefix.                |
| `socketIo.polling`   | `boolean` | `false`        | Allows long HTTP requests, for a network that blocks WebSockets. |

Only the first argument of an event is delivered. `heartbeat` is not used: the server has its own.

### MQTT

A channel is a topic, wildcards included: `+` for one level, `#` for the rest. The handler receives the topic of each
message as a second argument, which often says which sensor speaks.

```js
await GeoLeaf.Ws.init({
    transport: "mqtt",
    url: "wss://broker.example.com/mqtt",
    auth: { type: "credentials", username, password },
    mqtt: { qos: 1, qosByTopic: { "alarms/#": 2 } },
});

GeoLeaf.Ws.subscribe("sensors/+/level", (payload, topic) => {
    console.log(topic, payload);
});
```

| Option                 | Type                      | Default | Description                                                                                 |
| ---------------------- | ------------------------- | ------- | ------------------------------------------------------------------------------------------- |
| `mqtt.qos`             | `0 \| 1 \| 2`             | `0`     | Quality of service of subscriptions and messages.                                           |
| `mqtt.qosByTopic`      | `Record<string, 0\|1\|2>` | —       | The same, for one topic as it is subscribed to.                                             |
| `mqtt.clientId`        | `string`                  | random  | Set it only when the broker requires one: two tabs with the same name throw each other out. |
| `mqtt.username`        | `string`                  | `"jwt"` | User name sent with a token, which goes in the password.                                    |
| `mqtt.protocolVersion` | `4 \| 5`                  | `4`     | `4` is MQTT 3.1.1.                                                                          |

- A payload that is JSON is decoded; anything else arrives as text.
- A message that several of your topics cover reaches each handler once, whether the broker sends one copy or several.
  Two identical messages on one topic within 50 ms count as one when several of your topics cover it.
- A topic the broker refuses fires `geoleaf:ws:channel-refused` with its name; the others go on.
- `heartbeat.intervalMs` sets the keep-alive of the protocol when `heartbeat.enabled` is `true`, 60 s otherwise.

### Authentication

`auth` is used by `socket.io` and `mqtt`, and by a transport of yours that reads it. **`native-ws` does not use it**, and
says so in the console: a browser cannot add a header to a WebSocket. It relies on the session cookie.

| Form                                          | Socket.IO reads, in `handshake.auth` | MQTT sends                |
| --------------------------------------------- | ------------------------------------ | ------------------------- |
| `{ type: "jwt", token, refreshCallback? }`    | `token`                              | The token as the password |
| `{ type: "credentials", username, password }` | `username`, `password`               | Both                      |

When the server refuses a token, `refreshCallback` is asked for a new one, **once**; refused again, the connection fails
with `geoleaf:ws:auth-required`. It may be asked again after a connection has held for 30 seconds.

> ⚠️ **Never write a secret in a profile or in a file the page loads**: anyone can read it. Ask your server for a
> short-lived token when the page opens. The plugin strikes the token and the credentials out of the errors and events it
> publishes.

---

## API — `GeoLeaf.Ws`

| Method / property  | Signature                                                                              | Description                                                                                                                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `init`             | `(config: WsPluginConfig) => Promise<void>`                                            | Initialises and connects. Resolves once the first attempt has ended, connected or not: read `state`, or listen to `geoleaf:ws:connected`. Rejects on an invalid configuration or an unknown transport. |
| `destroy`          | `() => void`                                                                           | Disconnects, drops subscriptions and resets metrics. Idempotent.                                                                                                                                       |
| `reconnect`        | `() => void`                                                                           | Forces a reconnection and resets the retry counter. No-op if already connected.                                                                                                                        |
| `state`            | `readonly TransportState`                                                              | Current connection state. See [Connection states](#connection-states).                                                                                                                                 |
| `subscribe`        | `(channel: string, handler: MessageHandler, options?: SubscribeOptions) => () => void` | Subscribes to a channel, beside its other subscribers. Returns an idempotent function that removes this subscriber only.                                                                               |
| `unsubscribe`      | `(channel: string) => void`                                                            | Removes every handler of the application from a channel, by name. The layers that read it go on. No-op if not subscribed.                                                                              |
| `send`             | `(channel: string, payload: unknown) => void`                                          | Sends a message. Buffered when disconnected and `queueOnDisconnect: true`.                                                                                                                             |
| `getSubscriptions` | `() => string[]`                                                                       | Names of the active channels.                                                                                                                                                                          |
| `getMetrics`       | `() => WsMetrics`                                                                      | Metrics snapshot. Usable before `init()`.                                                                                                                                                              |

### Several subscribers on one channel

Every subscriber of a channel receives its messages, in the order they subscribed. None takes the place of another, and a
handler that throws does not deprive the next one. To replace a handler of yours, call the function its subscription
returned, then subscribe the new one.

A broker that keeps the last message of a topic gives it again when a subscriber joins: the handlers already there receive
it once more.

### Channels read by a layer

`@geoleaf-plugins/realtime-layer` subscribes to the channels written in the profile, with `{ fromProfile: true }`. A profile
is a file your application may not have written, so such a subscription:

- leaves the handlers of your code in place, and `unsubscribe(channel)` leaves it in place;
- is **refused when its channel holds a wildcard**: a level that is `+` or `#`, or `$share/`, whatever the transport. One
  line in a profile would otherwise read every channel the account may read. The refusal is logged, and fires
  `geoleaf:ws:channel-refused`.

If your profiles are yours and need wildcards, say so with `allowProfileWildcards: true`:

```js
await GeoLeaf.Ws.init({
    transport: "mqtt",
    url: "wss://broker.example.com/mqtt",
    allowProfileWildcards: true,
});
```

### Connection states

```
disconnected → connecting → connected
connected    → disconnected → reconnecting → connected
reconnecting → failed  (when maxRetries > 0 and exhausted)
failed       → connecting  (network back after exhausted retries, or reconnect())
```

| State          | Description                                       |
| -------------- | ------------------------------------------------- |
| `disconnected` | No active connection.                             |
| `connecting`   | Initial connection attempt in progress.           |
| `connected`    | Connection established and ready.                 |
| `reconnecting` | Connection lost, recovery attempt in progress.    |
| `failed`       | All retries exhausted, or an unrecoverable error. |

---

## The `queueOnDisconnect` pattern

With `queueOnDisconnect: true` (the default), messages sent through `GeoLeaf.Ws.send()` while
disconnected are buffered FIFO and replayed automatically on reconnection.

### Offline / online lifecycle

```
Connection lost
  → state: reconnecting
  → send() → message placed in the buffer (geoleaf:ws:send-queued)

Reconnection succeeds
  → state: connected
  → resubscribeAll() — every channel is reactivated
  → SendQueue.flush() — buffered messages are replayed in FIFO order
```

### Buffer overflow

When the buffer reaches `maxQueueSize`, **the oldest message is evicted** to make room for the new
one:

```js
// Listen for overflows
document.addEventListener("geoleaf:ws:send-queued-overflow", (e) => {
    console.warn("Message evicted from the buffer:", e.detail.channel, e.detail.droppedPayload);
});
```

### Disabling buffering

```js
await GeoLeaf.Ws.init({
    transport: "native-ws",
    url: "wss://api.example.com/ws",
    queueOnDisconnect: false, // messages are lost while disconnected
});

// Detect dropped messages
document.addEventListener("geoleaf:ws:send-dropped", (e) => {
    console.warn("Message dropped on channel:", e.detail.channel);
});
```

---

## Metrics and monitoring

`GeoLeaf.Ws.getMetrics()` returns an immutable `WsMetrics` snapshot at any time, including before
`init()`.

### The `WsMetrics` interface

| Field              | Type             | Description                                                                      |
| ------------------ | ---------------- | -------------------------------------------------------------------------------- |
| `connectedAt`      | `string \| null` | ISO 8601 timestamp of the last successful connection. `null` if never connected. |
| `reconnectCount`   | `number`         | Total successful reconnections since `init()`.                                   |
| `messagesSent`     | `number`         | Messages sent, including those replayed from the buffer.                         |
| `messagesReceived` | `number`         | Messages delivered on the subscribed channels.                                   |
| `lastPingMs`       | `number \| null` | Round trip of the last answered ping, in milliseconds; `null` before the first.  |
| `activeChannels`   | `string[]`       | Names of the currently subscribed channels.                                      |
| `queueLength`      | `number`         | Number of messages waiting in the buffer.                                        |

### Monitoring examples

```js
// Metrics dashboard
function logMetrics() {
    const m = GeoLeaf.Ws.getMetrics();
    console.table({
        "Connected since": m.connectedAt ?? "—",
        Reconnections: m.reconnectCount,
        "Msgs sent": m.messagesSent,
        "Active channels": m.activeChannels.join(", ") || "—",
        Buffer: m.queueLength,
    });
}

// Periodic snapshot
setInterval(logMetrics, 10_000);

// React to metrics updates
document.addEventListener("geoleaf:ws:metrics-updated", (e) => {
    const metrics = e.detail; // WsMetrics
    if (metrics.queueLength > 50) {
        console.warn("Messages waiting:", metrics.queueLength);
    }
});
```

### Alerting on connection events

```js
document.addEventListener("geoleaf:ws:reconnecting", (e) => {
    const { attempt, nextDelayMs } = e.detail;
    console.warn(`Reconnection #${attempt}, next attempt in ${nextDelayMs} ms`);
});

document.addEventListener("geoleaf:ws:failed", (e) => {
    const { error } = e.detail;
    console.error(`Connection permanently lost [${error.code}]:`, error.message);
});
```

---

## Events

All events are dispatched through `document.dispatchEvent()` and consumed with
`document.addEventListener()`.

> **Note** — These events are separate from the `GeoLeaf.Events` system — they do not travel
> through it.

| Event                             | Payload                                   | Fired when                                                                            |
| --------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------- |
| `geoleaf:ws:connected`            | `{ transport, channels }`                 | The connection is established and ready.                                              |
| `geoleaf:ws:disconnected`         | `{ transport, reason }`                   | The connection is lost.                                                               |
| `geoleaf:ws:reconnecting`         | `{ attempt, nextDelayMs }`                | A reconnection attempt is in progress.                                                |
| `geoleaf:ws:failed`               | `{ transport, error }`                    | Unrecoverable failure (maxRetries reached, or auth error).                            |
| `geoleaf:ws:auth-required`        | `{ transport }`                           | The session expired and user action is required.                                      |
| `geoleaf:ws:channel-subscribed`   | `{ channel }`                             | A subscriber was added to a channel.                                                  |
| `geoleaf:ws:channel-refused`      | `{ transport, channel, message }`         | The server refused this channel, or a profile asked for a wildcard; the others go on. |
| `geoleaf:ws:message-dropped`      | `{ transport, channel, maxMessageBytes }` | A message over `maxMessageBytes` was set aside, one event per channel that missed it. |
| `geoleaf:ws:channel-unsubscribed` | `{ channel }`                             | The last subscriber of a channel was removed.                                         |
| `geoleaf:ws:send-queued`          | `{ channel, queueLength }`                | A message was placed in the offline buffer.                                           |
| `geoleaf:ws:send-dropped`         | `{ channel }`                             | A message was dropped (`queueOnDisconnect: false`).                                   |
| `geoleaf:ws:send-queued-overflow` | `{ channel, droppedPayload }`             | A message was evicted from the buffer (maxQueueSize hit).                             |
| `geoleaf:ws:heartbeat-timeout`    | `{ transport }`                           | The pong timed out — a reconnection was triggered.                                    |
| `geoleaf:ws:metrics-updated`      | `WsMetrics`                               | The metrics snapshot was updated.                                                     |

### Example: listening for incoming messages

Channel messages are delivered through the **callback** passed to `subscribe()`; there is no
dedicated `document` event for messages (see the event table above):

```js
GeoLeaf.Ws.subscribe("layer-updates", (payload) => {
    GeoLeaf.Layers.setData("my-layer", payload.geojson.features);
});
```

---

## Custom transport

To replace or complement `native-ws`, register your own `IWsTransport` implementation (the type is
exported by the package):

```js
import { registerTransport } from "@geoleaf-plugins/websocket";

registerTransport("my-transport", () => ({
    // usesAuth: true — says that you read `config.auth`, and lets `refreshCallback` be called
    async connect(config) {
        /* ... */
    },
    disconnect(reason) {
        /* ... */
    },
    subscribe(channel, handler) {
        return () => {};
    },
    send(channel, payload) {
        /* ... */
    },
    async ping() {
        /* ... */
    },
    get state() {
        return "connected";
    },
    onConnected: null,
    onDisconnected: null,
    onError: null,
}));

await GeoLeaf.Ws.init({
    transport: "my-transport",
    url: "wss://api.example.com/ws",
});
```

The factory may also return a promise, to fetch its code when it is needed.

> **Important** — `registerTransport()` must be called **before** `GeoLeaf.Ws.init()`. An unknown
> key at `init()` time raises an `INVALID_TRANSPORT` error.

---

## Consumer tests

The package exposes `registerTransport()` so an integrator can plug in a fake transport of their
own for unit tests.

> **Note — `MockTransport` is NOT published, and that is deliberate (decided 17/08/2026).**
> It lives in the repository at `test-utils/mock-transport.ts` and drives this plugin's own test
> suites, but it no longer travels in the tarball: `files[]` stopped carrying `test-utils/`.
>
> Until then it _was_ shipped while the `exports` map declared no `./test-utils` — so the import
> below cost download weight and raised `ERR_PACKAGE_PATH_NOT_EXPORTED` for anyone who tried it.
> The alternative — declaring the subpath — would have pointed at **uncompiled TypeScript**,
> where every other subpath in this package targets `dist/`; supporting a test helper publicly was
> judged not worth a second build entry and its type emission.
>
> **What to do instead:** implement `IWsTransport` yourself (it is five methods) and register it
> with `registerTransport()`, exactly as the snippet below does. The package root exports the type,
> with those of its members: `import type { IWsTransport, WsError } from "@geoleaf-plugins/websocket"`. `test-utils/mock-transport.ts` in the
> repository is a working reference you may copy from.

```js
import { registerTransport } from "@geoleaf-plugins/websocket";

// `MockTransport` here is YOUR implementation of `IWsTransport` — see the note above.

// Register the mock before init()
registerTransport("mock", () => new MockTransport());

await GeoLeaf.Ws.init({ transport: "mock", url: "wss://test" });

// Simulate an incoming message
const mock = MockTransport.lastInstance;
mock.simulateMessage("poi-updates", { id: 42, name: "Test" });

// Assert on the sent messages
expect(mock.sentMessages).toContainEqual({
    channel: "user-action",
    payload: { type: "map-click" },
});
```

---

## Error handling

`geoleaf:ws:failed` carries a `WsError` whose code is `AUTH_FAILED`, `AUTH_EXPIRED` or
`MAX_RETRIES_EXCEEDED`. An invalid configuration (`CONNECTION_REFUSED`) or an unknown transport
(`INVALID_TRANSPORT`) rejects `init()` instead; an unreachable server is retried. An overflow is
only announced by `geoleaf:ws:send-queued-overflow`.

| Code                   | Description                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `CONNECTION_REFUSED`   | Invalid configuration (`ws://` in production, heartbeat longer than its interval), or backend unreachable: retried. |
| `AUTH_FAILED`          | Handshake refused (for example close code 1008).                                                                    |
| `AUTH_EXPIRED`         | The session or token expired while connected.                                                                       |
| `MAX_RETRIES_EXCEEDED` | All reconnection attempts were exhausted.                                                                           |
| `INVALID_TRANSPORT`    | Unknown transport key in `WsPluginConfig.transport`.                                                                |
| `SEND_QUEUE_OVERFLOW`  | Declared, never carried by an error: see `geoleaf:ws:send-queued-overflow`.                                         |

```js
document.addEventListener("geoleaf:ws:failed", (e) => {
    const { code, message, transport, attempt } = e.detail.error;

    switch (code) {
        case "AUTH_FAILED":
        case "AUTH_EXPIRED":
            // `refreshCallback` was asked already, or there is none: the user has to sign in again
            askToSignIn();
            break;
        case "MAX_RETRIES_EXCEEDED":
            // Notify the user
            GeoLeaf.Notifications?.show("Real-time connection lost.", "error");
            break;
        default:
            console.error(
                `[ws:${transport}] ${code}: ${message}`,
                attempt != null ? `(attempt ${attempt})` : ""
            );
    }
});
```
