# `@geoleaf-plugins/isochrone`

MIT plugin for [GeoLeaf](https://geoleaf.dev). It shows the zones reachable from a point of the
map within a given time. The zones are computed by a **routing engine**, elsewhere: the plugin
asks the question, reads the answer and credits the data. It computes nothing itself.

It mounts `GeoLeaf.Isochrone` and registers itself with the core at load time.

## Installation

```sh
npm install @geoleaf-plugins/isochrone
```

Its peers are `@geoleaf/core` and `maplibre-gl` 6; the accepted ranges are in `package.json`. It has no runtime dependency.

Load it **after** `@geoleaf/core`. Loaded **before** `GeoLeaf.boot()`, the plugin declares its
own menu function, `isochrone.tool`; a host may instead register it for loading on demand, and
declare the function itself.

```html
<script type="module" src="./geoleaf.esm.js"></script>
<script type="module" src="./geoleaf-isochrone.plugin.js"></script>
```

## Configuration (`modules.isochrone.*`)

Every key below is read through `src/config.ts`, the plugin's single door onto the profile.
A key absent from the profile takes the default shown here.

| Key           | Type       | Default                                                                                    | Description                                                                                                                                                                                              |
| ------------- | ---------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`     | `boolean`  | `true`                                                                                     | `false`: `open()` answers `false` and builds nothing, and no button is shown.                                                                                                                            |
| `showButton`  | `boolean`  | `true`                                                                                     | Shows the button of the menu function `isochrone.tool`. A profile that has its own menu places it there.                                                                                                 |
| `provider`    | `string`   | `"valhalla"`                                                                               | Routing engine to ask: `valhalla`, `ign` or a registered id. An unknown name is refused, never replaced by another engine. Empty or not a string falls back on the default.                              |
| `endpoint`    | `string`   | `""`                                                                                       | Base URL of the engine. Empty: no engine, nothing is computed. Anything that is not `https://` is refused, and never replaced by the default.                                                            |
| `timeoutMs`   | `number`   | `10000`                                                                                    | Time the engine is given per request, in milliseconds. Zero or negative falls back on the default.                                                                                                       |
| `clientId`    | `string`   | `"geoleaf.dev"`                                                                            | Name sent as `X-Client-Id` to `valhalla1.openstreetmap.de`, which asks the software calling it for one, and to no other server. Yours goes here. A name a header cannot carry falls back on the default. |
| `mode`        | `string`   | `"car"`                                                                                    | Travel mode offered first — `car`, `foot` or `bike`. An unknown value falls back on `car`; a mode that is not among `modes`, on the first one that is.                                                   |
| `modes`       | `string[]` | `["car", "foot", "bike"]`                                                                  | Travel modes offered. An unknown name is discarded; an empty list falls back on the three.                                                                                                               |
| `durations`   | `number[]` | `[5, 10, 15]`                                                                              | Durations offered, in whole positive minutes, sorted ascending. Anything else is discarded; an empty list falls back on the default.                                                                     |
| `maxLayers`   | `number`   | `8`                                                                                        | Cap on the number of zones displayed. A whole number from 1 to 99.                                                                                                                                       |
| `zIndex`      | `number`   | `50`                                                                                       | Base rank of the zones among the profile's layers.                                                                                                                                                       |
| `palette`     | `string[]` | `["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9", "#e66767"]` | Colours given to the zones, written `#rrggbb`. Anything else is discarded; an empty list falls back on the default.                                                                                      |
| `fillOpacity` | `number`   | `0.25`                                                                                     | Initial opacity of a zone's fill, from 0 to 1.                                                                                                                                                           |

Every key falls back on its own: a value the plugin cannot use costs the profile that key, and no
other.

`mode`, `modes` and `durations` set what the tool offers; the other keys govern the zones
`compute()` draws.

A profile declares the block in its own file, named under `Files.modules.isochrone` in
`profile.json` — here, walking zones placed above layers ranked up to 70:

```jsonc
// config/plugins/isochrone.json
{
    "enabled": true,
    "mode": "foot",
    "durations": [5, 10, 15],
    "zIndex": 70,
}
```

The zones live strictly between `zIndex` and `zIndex + 1`: they are drawn above every layer of
the profile ranked `zIndex` or lower, and below every layer ranked higher.

> 🛑 **A profile is a served file.** No key of a routing engine is ever written in it, neither in
> `endpoint` nor anywhere else.

## Public API (`GeoLeaf.Isochrone`)

| Member                                    | Description                                                                                                                                                                                                                                                     |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getConfig()`                             | The merged and validated `modules.isochrone` configuration.                                                                                                                                                                                                     |
| `configure(overrides)`                    | Gives the engine's address and the query parameters every request must carry: `{ endpoint?, query? }` — a `query` requires `endpoint`. Replaces the previous settings whole; `null` clears them. Returns `false`, and applies nothing, when a value is refused. |
| `registerProvider(id, factory)`           | Registers a routing engine. The same id registered twice replaces the first.                                                                                                                                                                                    |
| `getProvider()`                           | The id of the engine the next computation would use and the credit its data owes, or `null` when none resolves.                                                                                                                                                 |
| `open()`                                  | Starts the tool: its options appear and the map waits for the point; the map tool that was running stops. Returns `false` when `enabled` is `false` or the page has no interface.                                                                               |
| `close()`                                 | Leaves the tool and the picking of a point. The zones stay on the map. Does nothing when the tool is not running.                                                                                                                                               |
| `compute({ origin, mode?, minutes? })`    | Computes the zones reachable from `origin` (`[lon, lat]`) and draws them on top of the stack; mode and durations default to the profile's. Resolves to `{ ok: true, ids }` — top first — or `{ ok: false, reason }`.                                            |
| `getLayers()`                             | A snapshot of the stack, top first: id, origin, mode, minutes, colour, opacity, visibility, credit.                                                                                                                                                             |
| `setLayerStyle(id, { color?, opacity? })` | Changes a zone's colour (`#rrggbb`) or the opacity of its fill (0 to 1). Returns `false` for an unknown id or a refused value.                                                                                                                                  |
| `setLayerVisible(id, visible)`            | Hides or shows a zone; a hidden zone keeps its place. Returns `false` for an unknown id.                                                                                                                                                                        |
| `moveLayer(id, toIndex)`                  | Moves a zone to a row of the stack, `0` being the top — on the map too, without asking the engine again. Returns `false` for an unknown id or a row outside the stack.                                                                                          |
| `removeLayer(id)`                         | Removes a zone. Returns `false` for an unknown id.                                                                                                                                                                                                              |
| `clear()`                                 | Removes every zone.                                                                                                                                                                                                                                             |

### The stack of zones

- **One zone per duration, the shortest on top.** The zones of one point are nested: a larger one
  drawn above would hide the others. A new batch goes on top of the stack, and moves no zone
  already there.
- **The zones live strictly between `zIndex` and `zIndex + 1`**, among the profile's own layers —
  which is why `maxLayers` stops at 99.
- **Each zone takes the first colour of the palette no zone wears**, and keeps it. Once all are
  worn, the one worn the fewest times.
- **A marker shows each point the zones start from**, and the credit of the engine's data shows on
  the map, for as long as a zone does.
- **Nothing is drawn unless every duration came back.** Refused before any request: `invalid`,
  `no-map`, `no-engine`, `busy`, `too-long` (a duration beyond what the engine accepts, carried as
  `limit`), `cap-reached` (beyond `maxLayers`, carried as `limit`). Then the engine's own reasons:
  `http` with its `status` and `code`, `timeout`, `network`, `malformed`, `unsupported-mode` (the
  engine does not calculate that travel mode, and nothing is sent); and `not-covered`, when the engine
  refuses the place or the longest zone reaches nowhere.
- **Unmounting the application removes the zones**; the settings given to `configure()` stay.

### The tool and its options

`open()` — or the button of `isochrone.tool` — starts a map tool. The interface draws its options
in the panel beside the map, or in the sheet of a phone:

- **the travel modes and the durations** of the profile;
- **Place the point**: a click on the map gives the origin. It is waited for as soon as the tool
  starts, and asked for again after each computation;
- **Enter a point**, when the core's `map-access` capability is in the bundle: the point is designated
  with the arrow keys, typed coordinates or a click, without a pointer;
- **My position**, which reads the core's GPS — `modules.geolocation` —, switching it on when it is
  off, and computes from the first fix. It is hidden when the profile turns the GPS off. A refusal, a
  device without GPS and a fix slower than 20 s all read "position unavailable". The plugin never
  calls `navigator.geolocation` itself;
- **Cancel**, in place of the three above, while a computation or a position is awaited;
- **the zones on the map**, listed under the options.

**The list has one row per zone** — colour, opacity, visibility, ▲ ▼, remove. Every action has a named
button: ▲ ▼ are the way to reorder, disabled at the ends; the focus follows the moved row and its new
place is announced. Dragging a row by its handle is a comfort for the mouse.

- **Escape** leaves the tool, as pressing its button again or starting another tool does. The zones
  stay, and a computation under way still draws its own.
- **While a point is being placed**, a click on the map opens no feature's sheet.
- **A failure is shown as a message of the application**, one per reason: among them, the server cannot be
  reached, and the server does not cover the place.

## The engine: its address, and its key

Two addresses can apply, in this order: the one given at runtime through `configure()`, then the
`endpoint` of the profile. **There is no default one**: without either, nothing is computed and the
console says which key to set. **An address that is refused is never replaced by the next one.**

An address is refused when it does not start with `https://`, cannot be read, or carries
credentials (`https://user:secret@host`).

**A profile is a served file: no key is ever written in it.** A key is given at runtime, by the
host that obtained it through its own means:

```js
GeoLeaf.Isochrone.configure({
    endpoint: "https://routing.example.org",
    query: { api_key: "the key your own session holds" },
});
```

`configure()` validates everything or applies nothing. It refuses a parameter that is not a
string and a parameter named `json`, which carries the question. It also refuses a `query` given
without an `endpoint`: a key goes to the address given with it and to no other — never to the
engine a profile names. A refusal is logged with the
name of the field, never with its value. The settings survive an unmount of the application;
they do not survive a reload.

> ⚠️ **A key given to a browser can be read by whoever holds the browser** — in its developer
> tools, and in the logs of the engine. The plugin keeps it out of its own traces, and can do no
> more. To hide a key, put a relay on your own origin and point `endpoint` at it.

### The built-in engines

| `provider` | Covers                          | `endpoint` ends before | Travel modes                  | Longest duration             |
| ---------- | ------------------------------- | ---------------------- | ----------------------------- | ---------------------------- |
| `valhalla` | what the instance holds         | `/isochrone`           | `car`, `foot`, `bike`         | 120 minutes, or the server's |
| `ign`      | France, overseas parts included | `/isochrone`           | `car`, `foot` — **no `bike`** | 120 minutes                  |

Any other engine goes through `registerProvider()`.

**`ign`** is the public service of the French mapping agency, without a key:
`"endpoint": "https://data.geopf.fr/navigation"`.

- `bike` is refused on screen, and nothing is sent: leave it out of `modes`.
- It is free, commercial use included, within 5 requests a second for one address on the internet; past
  that it blocks for five seconds. It answers one duration per request: three durations are three
  requests, one after the other.
- Outside its area it refuses the point, or answers a mesh of 200 m around it. Both read `not-covered`.
- Its data asks for its source and the **date of its last update**, which the plugin reads in each
  answer: « © IGN – BD TOPO®, 2026-12-31 ».
- Its code is fetched at the first computation: a map that uses another engine does not download it.

**`valhalla`** asks a [Valhalla](https://github.com/valhalla/valhalla) instance, at the
address `endpoint` gives.

A public engine is someone's server, under its own terms. FOSSGIS runs a Valhalla instance on
donations at `https://valhalla1.openstreetmap.de`; its
[terms of use](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/)
decide, and ask in particular for a visible credit of OpenStreetMap with a link to
<https://www.openstreetmap.org/fixthemap> (the attribution of a layer or of the basemap accepts
links), for 10 requests a minute on average for the whole application, all its users together, and
for no commercial service of which it is an essential part. It is meant for a demonstration: an
application in service names an engine of its own.

The plugin names the application to that server, in the `X-Client-Id` header it asks for:
`geoleaf.dev` unless `clientId` gives yours. The header makes the browser send a preflight, which
that server answers; no other server receives it.

It credits « © OpenStreetMap contributors »: the credit is owed by the **data** the engine
routes on, not by the engine. An instance fed with other data needs its own provider, with its
own credit.

Two answers of that public server are worth knowing — measured on 10 and 11 October 2026,
and the server may change them:

- **It stops at 60 minutes.** The built-in provider declares 120, the limit of a self-hosted
  instance, so that an instance of your own is not capped by the demonstration server. On that
  server, a duration from 61 to 120 minutes is therefore sent and comes back refused:
  `http`, status 400, code 151 — late, but named. A duration beyond 120 is refused before any
  request, as `too-long`. The default durations stay far below both.
- **A point far from any road is not refused.** The server answers it with a success: one zone
  per duration, a mesh less than 200 m wide around the point. The plugin draws nothing
  then, and answers `not-covered`: no road near the point, or a place the server does not cover. Another instance that does refuse such a point is
  read as any refusal: `http`, with its status and its code.

### Plugging another engine

```js
GeoLeaf.Isochrone.registerProvider("my-engine", (endpoint, options) => ({
    id: "my-engine",
    attribution: "© My data source",
    async isochrone(request) {
        /* … */
        return { ok: true, contours: [] };
    },
}));
```

A provider **must** declare the credit its data owes: one that declares none is refused, never
given a default credit. A zone may carry its own `attribution`, when the answer says more than the
provider's: the date of the data, for instance. A zone with a position that is not a number, or is
off the Earth, makes the whole answer `malformed`. `options` carries the query parameters given at runtime and the timeout
of the profile.

## License

MIT © 2026 Mattieu Pottier
