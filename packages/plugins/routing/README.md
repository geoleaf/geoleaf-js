# @geoleaf-plugins/routing

Route computation plugin for [GeoLeaf JS](https://github.com/geoleaf/geoleaf-js). It asks an
external routing provider for an itinerary between two or more points, and normalises the answer
into a single model whatever the provider.

Routes are computed by the plugin's **itinerary panel**. Two ways open it: the function
`routing.panel` of the menu, beside the tabs, once `modules.routing.showButton` is on, and the
profile's "Route to here" action (see _Load it eagerly_ below). The interface shows the panel beside
the map, or in the sheet of a phone. `GeoLeaf.Routing` exposes the rest: the providers
(`registerProvider`, `getProvider`, `listProviders`), the composition of waypoints (`addWaypoint`,
`removeWaypoint`, `moveWaypoint`, `clearWaypoints`, `isRoutable`, `maxWaypoints`), the itinerary of
the panel (`getItinerary`, `setItinerary`), the reading of a computed route (`legSummaries`,
`routeFeatures`) and its display (`publishRoute`, `clearRoute`).

> **Note** — There is no `GeoLeaf.Routing.route()` yet: a route is computed by the panel, from the
> provider the profile configures. A route you compute elsewhere is displayed with `publishRoute()`.

---

## Installation

```bash
npm install @geoleaf-plugins/routing
```

> **Note** — Prerequisite: `@geoleaf/core` must be loaded before this plugin.

---

## Quick start

```js
import "@geoleaf-plugins/routing";

// After GeoLeaf.boot() — GeoLeaf.Routing is available on globalThis.GeoLeaf
const provider = GeoLeaf.Routing.getProvider(); // { id, attribution } of the configured engine
// The profile's feature-info action widget must declare this id to open the panel:
const actionId = GeoLeaf.Routing.actionId();
```

### Load it eagerly, not on demand

Import this plugin **before** `GeoLeaf.boot()`. It is deliberately the light half of the two
navigation packages, and lazy-loading it does not work the way it looks like it should: the
"Route to here" entry point is a profile-declared `action` widget whose visibility is gated on
`GeoLeaf.plugins.isLoaded()`. A lazily registered plugin only enters the registry once it has
loaded — so it would hide its own entry point, and nothing would ever trigger the load that
reveals it. No error is emitted; the button simply never appears.

---

## Attribution — read this before you ship

Valhalla, OSRM and BRouter route on **OpenStreetMap**. Its ODbL permits commercial use and requires
nothing to be shared back for a route drawn on a map — but it does require **attribution wherever
the derived work is shown**. IGN's data asks for its source and the **date of its last update**, which
the plugin reads in each answer. A map displaying a computed itinerary without crediting the data is out
of compliance, and the party out of compliance is **the one shipping the map**.

So the plugin does it for you, and you should know how, in case you build your own interface:

- Every provider declares an `attribution`. It is **required**, and `createProvider()` **refuses** a
  provider whose attribution is missing or blank — it will log which one and return `null` rather
  than compute a route it cannot credit.
- `RouteResult.attribution` carries the credit for that route. It travels with the data rather than
  being read from configuration, because a route computed by one engine can still be on screen after
  you have pointed the profile at another.
- `publishRoute()` mounts the credit in the map's bottom-right corner, under the basemap's; `clearRoute()` removes it. If you publish
  the geometry yourself instead of using these, **the credit is yours to display**.
- `getProvider()` answers `{ id, attribution }` for the configured engine, or `null`.

Registering your own engine? Declare its credit:

```js
GeoLeaf.Routing.registerProvider("my-engine", (endpoint, { query }) => ({
    id: "my-engine",
    attribution: "© My data source",
    async route(request) {
        /* … */
    },
}));
```

Its answer is read with the same care as the others': a stop, a manoeuvre or a vertex of the line that
is not a number, or lies off the Earth (a latitude over 90 degrees, a longitude over 360), makes the
whole answer `malformed`, and nothing is drawn.

⚠️ There is no default credit and there will not be one. Substituting
`"© OpenStreetMap contributors"` for an unknown engine would attribute data to a source that may not
have produced it — a false statement rather than a missing one.

## Configuration — `modules.routing`

| Key                   | Type                 | Default           | Meaning                                                                                                                                                                                                  |
| --------------------- | -------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`             | `boolean`            | `true`            | Turns the plugin on.                                                                                                                                                                                     |
| `showButton`          | `boolean`            | `false`           | Offers the function `routing.panel` to the menu.                                                                                                                                                         |
| `provider`            | `string`             | `"valhalla"`      | Which engine to query: `valhalla`, `osrm`, `ign`, `brouter` or a registered id. An id with no adapter yields `null` — **never a silent substitution**.                                                   |
| `endpoint`            | `string`             | `""`              | Base URL of the engine. Empty: no engine, nothing is computed. A value that does not start with `https://` is **refused**, never downgraded.                                                             |
| `timeoutMs`           | `number`             | `10000`           | How long before the request is **aborted**. `≤ 0` or non-finite falls back to the default.                                                                                                               |
| `clientId`            | `string`             | `"geoleaf.dev"`   | Name sent as `X-Client-Id` to `valhalla1.openstreetmap.de`, which asks the software calling it for one, and to no other server. Yours goes here. A name a header cannot carry falls back on the default. |
| `maxWaypoints`        | `number`             | `10`              | Cap on stops. Beyond it, adding is refused **with the limit named**.                                                                                                                                     |
| `profile`             | `string`             | `"car"`           | Travel mode: `car`, `foot`, `bike` or `hike` (see _Hiking_ below). An unknown token **falls back** to `car` rather than reaching the engine.                                                             |
| `modes`               | `string[]`           | `[]`              | Travel modes offered in the panel, in this order. Below two, no selector is shown. `profile` is the one selected at first; when it is not in the list, the first one is.                                 |
| `maxHikingDifficulty` | `number`             | `3`               | Hardest path accepted in `hike`, an integer from 0 to 6. Any other value falls back to `3`.                                                                                                              |
| `layerId`             | `string`             | `"routing-route"` | The profile layer the computed route is published into.                                                                                                                                                  |
| `labelField`          | `string \| string[]` | `"name"`          | The feature property (or ordered list of candidates) carrying a stop's display name.                                                                                                                     |

`showButton` defaults to `false`: the panel already opens from a feature's "Route to here" action,
and the button in the menu is yours to add.

🛑 **A LIST is accepted, and it is what a multi-layer profile needs.** The entry-point button is
declared PER LAYER in the profile, while this setting is global to the plugin — and layers rarely
agree on the name of their label. The first candidate that is present and non-empty wins; a plain
string still works and means a list of one. Guessing is still refused: taking "the first string
property" would name a destination after a status code.

⚠️ **`labelField` carries a constraint no schema expresses**: the property it names must ALSO be
listed in the `payloadFields` of the profile's `action` widget. With only one of the two, the event
arrives without the property and the destination has no name — a profile that is valid on both
sides and renders a silent panel.

```json
{
    "modules": {
        "routing": {
            "enabled": true,
            "showButton": false,
            "provider": "valhalla",
            "endpoint": "https://routing.example.org",
            "timeoutMs": 10000,
            "maxWaypoints": 10
        }
    }
}
```

### The four built-in engines

| `provider` | Covers                          | `endpoint` ends before | Travel modes                                                        | Guidance                           |
| ---------- | ------------------------------- | ---------------------- | ------------------------------------------------------------------- | ---------------------------------- |
| `valhalla` | what the instance holds         | `/route`               | all four; `hike` up to `maxHikingDifficulty`                        | turns and street names             |
| `osrm`     | what the instance holds         | `/route/v1`            | all four, if the instance serves them; `hike` is its `foot` profile | turns and street names             |
| `ign`      | France, overseas parts included | `/itineraire`          | `car`, `foot`, `hike` — **no `bike`**; `foot` and `hike` are alike  | turns and street names             |
| `brouter`  | the world                       | `/brouter`             | all four; `hike` up to `maxHikingDifficulty`                        | turns, **without any street name** |

**`ign`** is the public service of the French mapping agency, without a key:
`"endpoint": "https://data.geopf.fr/navigation"`.

- It is free, commercial use included, within 10 requests a second for one address on the internet; past
  that it blocks for five seconds.
- `bike` is refused in the panel, and nothing is sent: leave it out of `modes`.
- The service attaches a point of another country to the nearest French road and calls it a
  success. The plugin says « outside the area » as soon as a stop is more than 20 km from the road
  it was attached to. Closer to the border, the gap is drawn straight like any other.
- It does not say how hard a mountain path is: `maxHikingDifficulty` has no effect.

**`brouter`** is made for bikes and hikers: `"endpoint": "https://brouter.de"`, or your own server.

- 🛑 `brouter.de` is run by volunteers and publishes **no terms of use**: neither a permission nor a
  limit. It is often overloaded, and refuses then. Ask before a public map relies on it, or run your
  own. It keeps the address of the visitor and the coordinates for two weeks, then ten days in its
  backups.
- It has no profile for walking in town: `foot` uses the hiking one, kept off mountain paths.
- A route with stops comes back as one line. The plugin finds where it reaches each stop, and measures
  each leg on the line.

The code of these two engines is fetched at the first computation: a map that uses another engine
does not download it.

### There is no default engine

The plugin calls the engine you name, and none otherwise: without `endpoint`, nothing is computed and
the console says which key to set. Any instance of the engines above works — yours, or a service you
have an agreement with — and `registerProvider()` takes any other engine.

A public engine is someone's server, under its own terms. FOSSGIS runs a Valhalla instance on
donations at `https://valhalla1.openstreetmap.de`; its
[terms of use](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/)
decide, and ask in particular for:

- a visible credit of OpenStreetMap, with a link to <https://www.openstreetmap.org/fixthemap>: put it
  in the attribution of a layer or of the basemap, which accepts links;
- 10 requests a minute on average for the whole application, all its users together: a busy site is
  not allowed;
- no commercial service of which the routes are an essential part.

It is meant for a demonstration. An application in service names an engine of its own.

The plugin names the application to that server, in the `X-Client-Id` header it asks for:
`geoleaf.dev` unless `clientId` gives yours. The header makes the browser send a preflight, which
that server answers; no other server receives it.

### Hiking

`hike` asks the engine for mountain paths, up to `maxHikingDifficulty` on the
[SAC scale](https://wiki.openstreetmap.org/wiki/Key:sac_scale). `foot` keeps the engine's own
default, which avoids them: between La Flégère and Lac Blanc, 13.2 km of tracks instead of 3.1 km
of path. The difficulty reaches **Valhalla** and **BRouter**. OSRM and IGN do not grade their paths:
`hike` is their walking profile, and IGN's takes the mountain path.

### A route that stops short is completed with a straight line

In every travel mode, the engine goes as far as it can, and the plugin draws the rest straight:

- **a stop more than 50 m from the network** is joined from the last point computed;
- **two stops without any path between them** are joined directly, and the panel says so. With more
  than two stops, the legs are then asked one at a time, so that the ones with a path keep it.

A straight line counts in the distance and never in the duration. A failure of the engine — no
network, timeout, quota — stays a failure: nothing is drawn for it. During guidance, a recomputed
route never holds a whole straight leg: the route being followed is kept.

The plugin does not draw: it publishes the straight parts as separate lines carrying
`direct: true`, and **your layer's style makes them dashed**. Without this rule they look like a
road:

```json
{
    "style": { "color": "#1a73e8", "weight": 6 },
    "styleRules": [
        {
            "when": { "field": "properties.direct", "operator": "==", "value": true },
            "style": { "dashArray": "1 1" }
        }
    ]
}
```

⚠️ Leave `casing` out of that style: a casing does not follow the rules, and would stay solid under
the dashes.

---

## 🛑 An API key placed in a profile is publicly readable

A profile is **static JSON served to the browser**. Everything in it — including anything you put
in `endpoint` — reaches every visitor, and reaches them in a file they can open, save and share.
`https://routing.example.org/route?api_key=abc123` in a profile is not a configured secret: it is a
published one.

This is not a theoretical concern for this repository. Its own `deploy/` folder once shipped a
development token in a file that was `.gitignore`d and guarded against _execution_ on non-local
hosts — and a plain `curl` of the deployed URL still returned it in clear. Two safeguards, and an
angle between them: **a secret is read, it is not executed.**

⚠️ **A build-time environment variable is not an answer either.** Injected at build, it ends up in a
served file — the same exposure under another name.

**What to do instead, in order of preference:**

1. **Use an engine that needs no key.** Several public and self-hostable routing engines do not.
   `endpoint` exists precisely so you can point at your own.
2. **Put the key on a server you control**, and give `endpoint` the URL of a thin proxy that adds
   it. The browser then holds nothing.
3. **If the key must reach the browser, give it at runtime**, from what your own session obtained,
   and restrict it at the provider — by HTTP referrer, by origin, and by quota. A restricted key
   that leaks costs you a quota; an unrestricted one costs you a bill.

```js
// After the plugin has loaded. The address replaces `endpoint`; `query` goes on every request.
GeoLeaf.Routing.configure({
    endpoint: "https://routing.example.org",
    query: { api_key: keyFromYourSession },
});
```

`configure()` replaces the previous settings whole, and `null` clears them. It answers `false` and
applies nothing on an address that is not `https://` or carries credentials, on a parameter that is
not a string, and on `steps`, `overview` or `geometries`, which the OSRM adapter writes itself. With
`ign` or `brouter`, it refuses the parameters their adapter writes too, such as `profile`. It
also refuses a `query` given without an `endpoint`: a key goes to the address given with it and to
no other — never to the engine a profile names. A
refusal is logged with the name of the field, never its value. The settings survive an unmount of
the application and do not survive a reload.

⚠️ Restriction by referrer is a **mitigation, not a secret**: it makes the key useless from another
origin, it does not make it unreadable from yours. A key that reaches a browser can be read there,
so choose it so that being read is acceptable.

---

## Circuits — the three buttons of a line

A trail, a tour, a patrol route: a line of one of your layers. Three `action` widgets on that layer
make it usable, all gated on `routing`:

```json
{
    "attributes": {
        "fields": [
            {
                "field": "properties.name",
                "label": "Go",
                "widget": "action",
                "options": {
                    "actionId": "routing.destination",
                    "labelKey": "routing.action.destination",
                    "requiresPlugin": "routing",
                    "payloadFields": ["name"]
                },
                "display": { "surfaces": ["popup", "sidepanel"] }
            },
            {
                "field": "properties.name",
                "label": "Follow the trail",
                "widget": "action",
                "options": {
                    "actionId": "routing.circuit",
                    "labelKey": "routing.action.circuit",
                    "requiresPlugin": "routing",
                    "payloadFields": ["name"]
                },
                "display": { "surfaces": ["sidepanel"] }
            },
            {
                "field": "properties.name",
                "label": "GPX",
                "widget": "action",
                "options": {
                    "actionId": "routing.gpx",
                    "labelKey": "routing.action.gpx",
                    "requiresPlugin": "routing",
                    "payloadFields": ["name"]
                },
                "display": { "surfaces": ["sidepanel"] }
            }
        ]
    }
}
```

- **`routing.destination`** opens the itinerary panel. On a line, the destination is its
  **start**, named as such, not the point that was clicked. On a point, nothing changes.
- **`routing.circuit`** (`GeoLeaf.Routing.circuitActionId()`) starts
  [`@geoleaf-plugins/navigation`](https://www.npmjs.com/package/@geoleaf-plugins/navigation) ≥ 1.2.0
  along the line itself. No engine is asked, so it works out of coverage once the layer and the plugin
  are on the device. With `navigation` ≥ 2.1.0 and `elevation-profile` ≥ 2.1.0, the banner also shows the
  climb left and the altitude; they need the elevation on the device, or a network.

- **`routing.gpx`** (`GeoLeaf.Routing.gpxActionId()`, 3.2.0) saves the line as a GPX file, for a
  watch or another app: see [Export to GPX](#export-to-gpx).

`labelKey` shows the buttons in the language of the interface: the plugin carries the keys
in its six languages. It needs `@geoleaf/core` 3.31.0; an older core shows `label`.

⚠️ Write `"requiresPlugin": "routing"` on all three, never `"navigation"`: the core tests whether a
plugin is LOADED, and a guidance loaded on demand is not — the button would never appear. When
guidance cannot start, the press says so.

What it needs from your data:

- **The direction of a loop is the direction of its line.** Any other circuit is followed from the end
  the walker starts at; draw it from its trailhead all the same, as « Go there » aims at its first
  point and the altitude profile reads it in that order.
- **A line in several parts is sewn**, whatever their order and their direction, when their ends lie
  50 m apart or less. Each part is walked once, and the first part of the data gives the direction. A
  longer gap or a branch is refused with a message: guidance would cross what nobody traced. Where
  the line crosses itself, the data does not say which way comes first: the plugin chooses.
- **An `id` on the features is better, not required.** Without one, the line nearest to the click is
  taken, among those holding the properties the button sends: name the circuit in `payloadFields`, or
  two circuits sharing a path cannot be told apart. A layer that mixes lines and points without identifiers is refused.
- **A vector-tile layer does not work**: the map holds its drawing, not its features. « Go there »
  falls back on the clicked point, and the circuit is refused.

---

## Export to GPX

Since 3.2.0, the itinerary panel has an "Export as GPX" button as soon as a route is shown, and a circuit can have
one on its card (`routing.gpx`, above). Both write the same file:

- **the track**, with every vertex of the line and none added; a circuit in several pieces is written in as many
  segments, without a made-up line between them;
- **the stops** of an itinerary, as named waypoints;
- **the altitudes**, those of your data first, then those
  [`@geoleaf-plugins/elevation-profile`](https://www.npmjs.com/package/@geoleaf-plugins/elevation-profile) computes when it
  is loaded;
- **the credits** of the engine and of the altitudes, in the description of the document.

Without altitudes — no such plugin, no network, more than ten seconds of computing — the file is saved all the same, and a
message says so. On an iPhone or an iPad the file goes through the share sheet.

## Relationship to `@geoleaf-plugins/navigation`

Two packages, and the split is not arbitrary. Route computation is useful on its own — knowing the
distance and the path to a point does not require being guided along it. Turn-by-turn guidance, on
the other hand, is worthless without a route. **The dependency is asymmetric, so that is where the
boundary goes**, and a single package would make every consumer pay for a guidance runtime most of
them do not want.

`@geoleaf-plugins/navigation` depends on this package; the reverse is never true.

---

## License

MIT © 2026 Mattieu Pottier
