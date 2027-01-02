# @geoleaf-plugins/realtime-layer

**Real-time** updates for a GeoJSON layer of [GeoLeaf JS](https://github.com/geoleaf/geoleaf-js) —
over HTTP polling, WebSocket or SSE, with pluggable decoding and eviction of stale features.

**MIT** licensed ([`LICENSE`](LICENSE)).

---

## Installation

```bash
npm install @geoleaf-plugins/realtime-layer
```

> **Note** — Prerequisite: `@geoleaf/core` must be loaded before this plugin.
>
> For `websocket` sources only:
> [`@geoleaf-plugins/websocket`](https://www.npmjs.com/package/@geoleaf-plugins/websocket) must be
> loaded **before** this one. It is an _optional_ dependency, declared as such in the plugin
> registry — `polling` and `sse` sources do not need it.

---

## What the plugin does on its own

The plugin **bootstraps from the profile**. On `geoleaf:app:ready` it scans the layers and starts a
stream for each one whose configuration carries `data.realtime.enabled: true`. A layer loaded later
— a theme change, the layer switch — starts when it loads, and a stream whose layer is gone stops.
In the common case there is nothing to call.

The public API exists for the two other cases: starting a layer declared `enabled: false` (opt-in),
and stopping a stream.

```json
{
    "id": "bus-positions",
    "data": {
        "realtime": {
            "enabled": true,
            "source": "polling",
            "url": "https://example.test/gtfs-rt/vehicles",
            "decoder": "gtfs-rt",
            "intervalMs": 15000,
            "idField": "vehicle_id",
            "updateMode": "upsert",
            "staleTimeoutMs": 90000,
            "staleAction": "remove"
        }
    }
}
```

---

## API — `GeoLeaf.RealtimeLayer`

```js
import "@geoleaf-plugins/realtime-layer";

// Opt-in: a layer declared `enabled: false` does not start at boot
GeoLeaf.RealtimeLayer.start("bus-positions");

// Current state of a layer
const status = GeoLeaf.RealtimeLayer.getStatus("bus-positions");

// Stop one stream, or all of them
GeoLeaf.RealtimeLayer.stop("bus-positions");
GeoLeaf.RealtimeLayer.stopAll();
```

| Member                               | Role                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------- |
| `start(layerId)`                     | Starts a layer's stream. Called automatically when the layer loads, if `enabled: true` |
| `stop(layerId)`                      | Stops a layer's stream                                                                 |
| `stopAll()`                          | Stops every active stream                                                              |
| `getStatus(layerId)`                 | Returns `{ active, source, lastUpdateAt, staleCount, isOut }`                          |
| `registerDecoder(name, decoder)`     | Registers a decoder — **before `GeoLeaf.boot()`**                                      |
| `registerStaleAction(name, handler)` | Registers a stale-feature action — **before `GeoLeaf.boot()`**                         |
| `version`                            | Plugin version                                                                         |

> **Log (1.0.15)** — the plugin writes through `GeoLeaf.Log`, not the console: its messages
> follow the host's log level (under `"error"`, its warnings are not shown), are redacted and
> enter `GeoLeaf.Log.getEntries()`. Without a host log they go to the console. Either way, a
> feed's address is reduced to its origin and path — no query, no fragment, no credentials.
>
> **Warning** — `active: true` does not mean data is arriving. A polling source whose endpoint is
> unreachable stays active with a frozen `lastUpdateAt`. Read the two fields together.
>
> **`registerDecoder` and `registerStaleAction` must be called before `GeoLeaf.boot()`**: the
> profile scan resolves decoder names at startup, and a name registered afterwards is never seen.

---

## Configuration — a layer's `data.realtime` block

Validated at boot. A layer whose block is invalid is **skipped with a message naming the layer**; it
does not bring down the rest of the profile.

| Key               | Type                                        | Default                                | Role                                                                                                                           |
| ----------------- | ------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `enabled`         | `boolean`                                   | —                                      | **Required.** Automatic start when the layer loads                                                                             |
| `source`          | `"polling" \| "websocket" \| "sse"`         | —                                      | **Required.** Transport                                                                                                        |
| `decoder`         | `string`                                    | —                                      | **Required.** Built in: `"json"`, `"gtfs-rt"`, plus registered ones                                                            |
| `updateMode`      | `"upsert" \| "replace" \| "merge"`          | `"upsert"`                             | How decoded features are applied to the layer                                                                                  |
| `idField`         | `string`                                    | —                                      | GeoJSON property used as the key — required for `upsert` and `merge`                                                           |
| `timeField`       | `string`                                    | —                                      | Property carrying the date of a reading (ISO 8601 or epoch ms): in `upsert` and `merge`, a strictly older reading is set aside |
| `staleTimeoutMs`  | `number`                                    | —                                      | Delay after which a feature that was not refreshed becomes stale                                                               |
| `staleAction`     | `string`                                    | `"remove"`                             | Built in: `"remove"`, `"dim"`, plus registered ones                                                                            |
| `maxFeatures`     | `number`                                    | `100000`                               | Most entities the layer holds. See [Limits](#limits)                                                                           |
| `maxMessageBytes` | `number`                                    | 32 MiB for `sse`, 50 MiB for `polling` | Largest answer or message read, in bytes, 50 MiB at most. Not used by `websocket`. See [Limits](#limits)                       |
| `url`             | `string`                                    | —                                      | **Required** for `polling` and `sse`                                                                                           |
| `intervalMs`      | `number`                                    | `30000`                                | Time between two rounds — `polling` only. One second at least; a value that is not a positive number leaves the default        |
| `fallbackUrl`     | `string`                                    | —                                      | Snapshot shown while `url` has never answered — `polling` only                                                                 |
| `channel`         | `string`                                    | —                                      | **Required** for `websocket` — passed to `GeoLeaf.Ws.subscribe()`, without a wildcard                                          |
| `mapping`         | `{ idField?, delayField?, targetLayerId? }` | —                                      | Hints for the GTFS-RT decoder                                                                                                  |

### `fallbackUrl` — what it does exactly

When `url` returns a non-2xx response, raises a network error or stays silent **before it ever answered**, the
plugin serves the `fallbackUrl` snapshot **once** and **keeps polling** `url` every `intervalMs`.
From the first answer on, an outage leaves the layer as it is: what was received is newer than the
snapshot, even after the feed was stopped and started again. A snapshot is not an answer —
`getStatus().lastUpdateAt` does not move for it. The snapshot is typically a static file served from
the same origin as the profile.

A feed that stops answering is said in a notification that stays until the feed answers again or the
reader closes it, at most once a minute per layer; a device without network is not blamed on the feed. A polling feed says it at its
first refused request. An `sse` or `websocket` feed reconnects by itself, and says it once an attempt
to reconnect has failed too, or once the attempts are over; a `websocket` one also when its first
attempt stays three seconds without an answer. Coming back says nothing.

### A polling feed is never answered by a copy

`url` is asked with `cache: "no-store"`: neither the browser nor the service worker of GeoLeaf keeps its answers or serves
an old one. Without a network, the layer keeps what it last received while the page is open, and the feed is said to be out
once the device is online again. The `fallbackUrl` snapshot is a file like the others, and may come from the cache.

One request is open at a time: a round that comes while the one before is waiting is skipped. A server that has not
answered in full **after 15 seconds**, or after `intervalMs` when it is longer and within a minute, counts as out.

### Limits

What a feed brings is bounded. Each limit is said in the log, once per start of the feed.

- **`maxFeatures`**: beyond it, entities the feed added leave the layer, those not updated for longest first. The data the
  layer came with never leave: when they fill the limit by themselves, what the feed adds is set aside. In `replace`, the
  first entities of the answer are kept.
- **`maxMessageBytes`**: a larger answer or message is set aside whole, and the feed is said to be out until the next one it can read. For
  a `websocket` feed the size is the application's to set: `maxMessageBytes` of `GeoLeaf.Ws.init()`, 32 MiB by default too.
- **Positions**: an entity whose position does not exist is set aside, whatever the decoder: a latitude over 90 degrees, a
  longitude over 360, a value that is not a finite number. A longitude between 180 and 360 is kept, for a line that
  crosses the antimeridian.
- **Channels** of a `websocket` feed: `+`, `#` and `$share/` are refused unless the application allows them, with
  `allowProfileWildcards: true` in `GeoLeaf.Ws.init()`. A refused channel leaves its layer out until a message comes, even when
  the connection comes back. Two layers, or a layer and your code, may read the same channel.

### Entities that leave the feed's window

A feed that answers « the last seven days » drops an entity by no longer sending it. `upsert` and
`merge` keep it: they only add and update. **`updateMode: "replace"`** takes the whole answer as the
layer, an empty one included, so what left the window leaves the map. The other way is
`staleTimeoutMs`, which takes off an entity the feed has not sent for that long.

### Show what went silent, instead of taking it off

`staleAction: "dim"` changes nothing on the map by itself: it writes `_stale: true` in the properties
of the entity, and takes it off at the next message about it. Say what it looks like with a rule in
the style of the layer, **before the others**, since the first rule that matches wins:

```json
{
    "styleRules": [
        {
            "when": { "field": "_stale", "operator": "==", "value": true },
            "label": "No news",
            "style": { "fillColor": "#9ca3af", "fillOpacity": 0.5 },
            "legend": { "label": "No news", "order": 9 }
        }
    ]
}
```

### `mapping.targetLayerId` — the layer that actually receives

A `realtime` block attached to one layer can feed **another** layer. Everything after decoding —
writing the features **and** the whole staleness cycle — applies to that target, never to the layer
carrying the configuration. Without `targetLayerId`, the two are the same.

---

## Extending the plugin

**Two registrable extension points** — a decoder and a stale-feature action. The entry point
re-exports the types that describe them: `IDecoder` and `DecodedUpdate`, `StaleActionHandler`, plus
`IRealtimeSource`.

> **Note** — `IRealtimeSource` is exported without a registration point. The three transports
> (`polling`, `websocket`, `sse`) are wired into the plugin factory; the type is there to implement
> one in a fork or a derived plugin, not to plug one in from a profile.

```js
import "@geoleaf-plugins/realtime-layer";

// Before GeoLeaf.boot()
// decode() returns an ARRAY of updates, one per feature.
GeoLeaf.RealtimeLayer.registerDecoder("my-format", {
    decode(raw) {
        return [
            { id: "v-42", properties: { delay: 120 } },
            { id: "v-43", geometry: { type: "Point", coordinates: [2.35, 48.85] } },
            { id: "v-44", action: "delete" },
        ];
    },
});

// (layerId, featureId, feature) => void — called ONCE per feature per staleness event,
// not repeatedly while it stays stale.
GeoLeaf.RealtimeLayer.registerStaleAction("report", (layerId, featureId, feature) => {
    console.warn(`[realtime] ${layerId}: ${featureId} is stale`, feature);
});
```

---

## Load order

1. `@geoleaf/core`
2. `@geoleaf-plugins/websocket` — **only** if a profile declares `source: "websocket"`
3. `@geoleaf-plugins/realtime-layer`
4. `GeoLeaf.boot()` — after every `registerDecoder` / `registerStaleAction`

---

© 2026 Mattieu Pottier — MIT
