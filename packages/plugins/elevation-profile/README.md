# `@geoleaf-plugins/elevation-profile`

MIT plugin for [GeoLeaf](https://geoleaf.dev). A button on the card of a line shows its elevation
profile at the foot of the map: the curve coloured by slope, total climb and descent, a walking
time, and a cursor that a point follows on the map. When the line carries no altitude, they are read
in public elevation tiles — no routing engine, no elevation server, no key.

The computation is also there on its own, through `GeoLeaf.ElevationProfile.compute()`.

## Installation

```sh
npm install @geoleaf-plugins/elevation-profile
```

Load it **after** `@geoleaf/core` and **before** `GeoLeaf.boot()`: the button of a card shows only if
the plugin is already there. What the page loads is small; the computation and the panel are separate
files, fetched the first time someone asks for a profile. Serve every file of `dist/` side by side.

```html
<script type="module" src="./geoleaf.esm.js"></script>
<script type="module" src="./geoleaf-elevation-profile.plugin.js"></script>
```

The GeoLeaf application loads it already.

## The button

An `action` widget in the `attributes` of the layer, whose lines are `LineString` or
`MultiLineString`:

```json
{
    "attributes": {
        "fields": [
            {
                "field": "properties.name",
                "label": "Profile",
                "widget": "action",
                "options": {
                    "actionId": "elevation-profile.open",
                    "labelKey": "elevation-profile.action.open",
                    "requiresPlugin": "elevation-profile",
                    "payloadFields": ["name"]
                },
                "display": { "surfaces": ["popup", "sidepanel"] }
            }
        ]
    }
}
```

- `labelKey` shows the button in the language of the interface: the plugin carries the key in its six
  languages.
- `payloadFields` names the property that tells the line apart from another one on the same path, when
  the data has no `id`.
- A popup closes when the profile opens. The side panel stays open beside it on a computer; on a
  phone, where the two would hide the map, it is put away and comes back when the profile closes.
- The panel is a panel of the interface, which gives it its title, its height handle and its close
  button. Another panel at the foot of the map takes its place.
- The map moves to show the whole line above the panel, keeping its tilt and reading the altitudes of
  the line. It may adjust once the relief is drawn, then stays where the user puts it.
- **A line in several parts is joined end to end**, whatever their order and their direction, when no
  more than 50 m separates them. With a longer gap or a branch, there is no profile, and the panel
  says so.
- The cursor answers the mouse, a finger and the keyboard: arrows, Page Up, Page Down, Home, End.
- The point on the map needs `globalThis.maplibregl`, like the other plugins that place a marker;
  without it, the curve works alone.

## In the menu

The plugin declares one function, `elevation-profile.panel`: a panel at the foot of the map, in the
bottom row when the profile has no menu file. It is proposed only when the card of a layer carries the
button. Opened without a line, the panel says to open the card of a route first.

## Without a network

When a user prepares the map for offline use, the plugin keeps the altitudes of the circuits that were
just stored, and a notification says how many: « Elevation profiles kept: 12 », or « 10 of 12 ».
Nothing to configure: the layers concerned are those whose card carries the button above.

- Only altitudes and their credits are kept, in a database of the plugin's own. Clearing the offline
  cache removes them.
- A kept profile is used first, with or without a network: the same curve each time, and no request.
- **A circuit whose geometry, `sampling`, `dem` or `fallbackDem` changes is computed again**: the old
  altitudes are never shown for a new line.
- At most 200 profiles are kept, the oldest leaving first, and one preparation reads at most 400
  elevation tiles. Circuits left out are counted: « 10 of 12 ».
- Without a network, a circuit that was not prepared says that its profile is not available offline.
  On a device where nothing was ever prepared, a message says the profile cannot be loaded.
- A layer pulled from a server (`offline.source`) must be on the map when the user prepares it.
- It needs a secure page (`https://`, or `localhost`); elsewhere nothing is kept.

## Computing a profile

```ts
const outcome = await GeoLeaf.ElevationProfile.compute(feature.geometry.coordinates);
if (outcome.ok) {
    console.log(outcome.profile.ascent, outcome.profile.credits);
} else {
    console.warn(outcome.reason);
}
```

The line is the `coordinates` of a GeoJSON `LineString`. Here a line in several parts
(`MultiLineString`) is refused: pass its parts one by one.

### Where the altitudes come from

1. **The line itself.** An altitude on a vertex is taken as it is. A line whose altitudes are all `0`
   counts as having none: that is what many exports write by default.
2. **The altitudes kept for this very line** by an offline preparation, when there are any. They take
   the place of what follows.
3. **The elevation tiles declared** in `dem`; without them, **those of the active basemap**
   (`terrain`, then `hillshade`).
4. **The fallback**, `fallbackDem`, for the points the tiles above do not cover.

Only what is missing is asked for: a line that carries all its altitudes sends no request at all.

What leaves the browser is the address of the elevation tiles the line crosses — never the line, but
the host does learn the area.

### 🛑 The credits must be shown

The panel shows them. If you draw the profile yourself, it is up to you: `profile.credits` holds the credit of each elevation source read. Their licences require showing it
with the profile. Elevation declared in `dem` without an `attribution` is therefore **refused**, and
a basemap whose elevation has no `demAttribution` is skipped, with a warning in the console.

A credit comes from the profile and may hold HTML: clean it before inserting it in a page.

## Configuration (`modules.elevation-profile.*`)

Every key below is read through `src/config.ts`, the plugin's single door onto the profile.
A key absent from the profile takes the default shown here.

| Key            | Type              | Default                                                                                                                                                                     | Description                                                                                                                                     |
| -------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`      | `boolean`         | `true`                                                                                                                                                                      | Computes profiles. Switched off, every call answers `disabled`.                                                                                 |
| `dem`          | `object`          | `null`                                                                                                                                                                      | Elevation tiles to read: `{ url, encoding, maxZoom, attribution }`. `null`: those of the active basemap.                                        |
| `fallbackDem`  | `object \| false` | `{"url":"https://tiles.mapterhorn.com/{z}/{x}/{y}.webp","encoding":"terrarium","maxZoom":12,"attribution":"<a href='https://mapterhorn.com/attribution'>© Mapterhorn</a>"}` | Elevation tiles of last resort, same shape. `false`: none.                                                                                      |
| `slopeClasses` | `array`           | `[5, 10, 15, 20]`                                                                                                                                                           | Lower bound, in percent, of each slope class but the first. Four, ascending; anything else gives the default.                                   |
| `sampling`     | `object`          | `{"stepMetres":10,"maxPoints":2000}`                                                                                                                                        | How a line is cut: distance between two points (1 to 1000 m), and the most points it may give (10 000 at most). On a long line, the step grows. |

Elevation tiles:

| Member        | Description                                                                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`         | Address with `{z}`, `{x}` and `{y}`. **`https://` only**, or relative to a page served over `https://`; no credentials, no other placeholder. |
| `encoding`    | `terrarium` (default) or `mapbox`.                                                                                                            |
| `maxZoom`     | Deepest zoom the host serves. Default: `15`.                                                                                                  |
| `attribution` | Credit its licence requires. Mandatory.                                                                                                       |

```json
{
    "dem": {
        "url": "https://elevation.example.com/{z}/{x}/{y}.png",
        "encoding": "terrarium",
        "maxZoom": 14,
        "attribution": "© Example"
    },
    "fallbackDem": false
}
```

The host must allow cross-origin reads (CORS), and the page's Content-Security-Policy must list it in
`connect-src`.

## Public API (`GeoLeaf.ElevationProfile`)

| Member                               | Description                                                                                                                                                                        |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compute(line, { signal, reverse })` | Computes the profile of a line. Resolves with the profile or the reason there is none; never rejects. `signal` gives up; `reverse: true` reads the line from its end to its start. |

The profile:

| Field                          | Meaning                                                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------- |
| `positions`                    | The points, `[longitude, latitude]`, evenly spaced, both ends of the line included      |
| `distances`, `length`          | Distance from the start of each point, and of the line, in metres                       |
| `elevations`                   | Altitude of each point, in metres                                                       |
| `minElevation`, `maxElevation` | Lowest and highest of them                                                              |
| `slopes`                       | Slope at each point, in percent, over 60 m; positive uphill                             |
| `slopeClasses`                 | Class of each slope, `0` (gentlest) to `4`, up or down alike                            |
| `ascent`, `descent`            | Total climb and descent, in metres                                                      |
| `climbed`                      | Climb from the start to each point, in metres; its last value is `ascent` (2.1.0)       |
| `climbs`                       | Each climb: `from` and `to`, in metres from the start, and its `ascent` (2.1.0)         |
| `walkingSeconds`               | Walking time, pauses excluded, in seconds (DIN 33466: 4 km/h, 300 m/h up, 500 m/h down) |
| `credits`                      | Credits to show                                                                         |

The reasons:

| `reason`     | Meaning                                                                                 |
| ------------ | --------------------------------------------------------------------------------------- |
| `not-a-line` | Not two distinct `[longitude, latitude]` positions, or coordinates that are not degrees |
| `no-source`  | No altitude in the line, and no elevation to read                                       |
| `tile`       | The elevation tiles do not cover the line, or cannot be read                            |
| `too-long`   | The line would take more elevation tiles than allowed                                   |
| `refused`    | The elevation declared is refused, before any request; the console says which           |
| `network`    | The host did not answer, or cannot for now; also without a network                      |
| `timeout`    | The host was too slow                                                                   |
| `aborted`    | `signal` gave up                                                                        |
| `disabled`   | `enabled` is `false`                                                                    |

After `network` or `timeout` the fallback is **not** asked: the profile would change from one attempt
to the next, with another credit.

## Limits

- **Climb is an estimate.** It leaves out every rise under 10 m, which elevation models invent on flat
  ground. Two models agree on it within a few percent, not to the metre.
- **A model sees the ground, not the path**: a bridge, a tunnel or a ledge shows the relief under or
  over it.
- **Altitudes of two origins may not match.** A receiver and an elevation model do not always measure
  from the same zero. A line with altitudes on only some of its vertices can show a step where they end.
- A gap of up to 200 m in the elevation is bridged by a straight slope; a longer one answers `tile`.

## License

MIT © 2026 Mattieu Pottier
