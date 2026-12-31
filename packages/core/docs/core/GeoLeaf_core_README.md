---
title: "GeoLeaf.Core — Core module documentation"
description: "GeoLeaf.Core: create the MapLibre GL JS map, reach it through IMapAdapter, set the light or dark theme and follow the start-up sequence."
---

# GeoLeaf.Core — Core module documentation

**Applies to**: @geoleaf/core v4.x (MapLibre GL JS ^6.22.0)
**Source (monorepo)**: `packages/core/src/kernel/map/`

---

The **GeoLeaf.Core** module is the kernel of the **GeoLeaf** library.

It handles:

- initialisation of the **MapLibre GL JS** map;
- keeping a single map instance behind an `IMapAdapter` (engine abstraction);
- managing and synchronising the **UI theme** (light / dark) with the other modules.

The other modules (Baselayers, UI, GeoJSON, Legend, and so on) **all** rely on the map created by `GeoLeaf.Core`.

> Architecture note: GeoLeaf.Core never exposes `maplibregl.Map` directly. It returns an `IMapAdapter` (implemented by `MaplibreAdapter`) that abstracts every map operation. This keeps the library independent of the rendering engine.

---

## 1. Functional role of the Core

GeoLeaf.Core has three main responsibilities:

1. Create and initialise a MapLibre GL JS map in a DOM container through `MaplibreAdapter`.
2. Expose the map instance to the other modules through `GeoLeaf.Core.getMap()` (returns an `IMapAdapter`).
3. Centralise the **current UI theme** (`"light"` / `"dark"`) and offer a simple API to read and change it.

> Important: GeoLeaf.Core does **not** handle:
>
> - base layers (basemaps);
> - POIs / GeoJSON / routes;
> - advanced UI controls.
>
> Those responsibilities belong to the other GeoLeaf modules.

---

## 2. Public API of GeoLeaf.Core

The `Core` object exports the following methods:

| Method                                                    | Role                                                             |
| --------------------------------------------------------- | ---------------------------------------------------------------- |
| `Core.init(options)`                                      | Initialises the MapLibre GL JS map                               |
| `Core.getMap(mapId?)`                                     | Returns the active `IMapAdapter` instance, or the one of `mapId` |
| `Core.hasMap(mapId)` / `Core.listMaps()`                  | Whether a map is registered; the ids of those that are           |
| `Core.isAttached(mapId)` / `Core.reattach(mapId, parent)` | Whether the map is still in the page; puts it back               |
| `Core.destroy(mapId)`                                     | Removes the map and its registration                             |
| `Core.getAdapter()`                                       | Alias of `getMap()` (internal use by modules)                    |
| `Core.setTheme(theme)`                                    | Changes the UI theme after initialisation                        |
| `Core.getTheme()`                                         | Returns the current UI theme                                     |

---

### 2.1 `GeoLeaf.Core.init(options)`

Main initialisation function.
It resolves the DOM container, creates a `MaplibreAdapter` and applies the UI theme (first map only).
The legend is not mounted here: it mounts on `geoleaf:app:ready`.
The engine is read from `globalThis.maplibregl` — an npm build must put it there
(`Object.assign(globalThis, { maplibregl })`), or the call returns `null`.

```js
const adapter = GeoLeaf.Core.init(options);
```

**Parameters:**

- `options.mapId` — **required** — `id` of the DOM element hosting the map.
- `options.center` — initial centre, as a `[lat, lng]` array.
- `options.zoom` — initial zoom level.
- `options.theme` — UI theme (`"light"` by default).
- `options.mapOptions` — additional engine options (see §3.5).

**Returns:**

- The `IMapAdapter` instance when initialisation succeeds.
- `null` on error (container not found, engine exception, and so on).

> In automatic boot mode (`GeoLeaf.boot()`), `Core.init()` is called internally by `app/boot-modules/core-map-lifecycle.ts` through `GeoLeaf.init()`. Calling it manually is not required.

#### Direct example (standalone mode)

```js
// Direct usage — bypasses the boot system
const adapter = GeoLeaf.Core.init({
    mapId: "geoleaf-map",
    center: [45.76, 4.84], // Lyon, FR — [lat, lng]
    zoom: 13,
    theme: "light",
});

if (!adapter) {
    console.error("[App] Map initialization failed — check mapId and DOM.");
}
```

---

### 2.2 `GeoLeaf.Core.getMap()`

Returns the `IMapAdapter` instance already initialised, or `null` when no map exists.

```js
const adapter = GeoLeaf.Core.getMap();

if (adapter) {
    // Navigate to a new position
    adapter.setView({ lat: 48.85, lng: 2.35 }, 14); // Paris
    console.log("Current zoom:", adapter.getZoom());
}
```

**Recommended usage:**

- inside the other GeoLeaf modules (POI, GeoJSON, Route, Legend, and so on);
- in external code that needs to drive the map without reinitialising it.

---

### 2.3 `GeoLeaf.Core.getAdapter()`

Strict alias of `getMap()`. Used internally by the modules to state explicitly that they consume the adapter.

```js
const adapter = GeoLeaf.Core.getAdapter();
```

---

### 2.4 `GeoLeaf.Core.setTheme(theme)`

Changes the UI theme after initialisation.

```js
GeoLeaf.Core.setTheme("dark");
```

**Parameter:**

- `theme`: `"light"` or `"dark"`.

**Behaviour:**

- When `GeoLeaf.UI` is present, the call is delegated to the canonical theme engine: CSS classes
  `gl-theme-light` / `gl-theme-dark` on `document.body` **and** on the `#geoleaf-map`
  container (full-screen support), persistence in `localStorage`
  (`geoleaf_theme`), synchronisation of the theme button `aria-pressed` state,
  and emission of the `geoleaf:ui-theme-changed` event.
- Otherwise (UI not loaded), the `gl-theme-*` classes are applied to `document.body`.

On an invalid value:

- GeoLeaf.Core logs a warning: `[GeoLeaf.Core] setTheme() ignored an invalid theme: {value}`.
- The current theme is left unchanged.

`GeoLeaf.Core.setTheme()`, `GeoLeaf.setTheme()` and `GeoLeaf.UI.applyTheme()`
therefore reach the same engine: they are interchangeable.

---

### 2.5 `GeoLeaf.Core.getTheme()`

Returns the current UI theme.

```js
const currentTheme = GeoLeaf.Core.getTheme(); // "light" | "dark"
```

It reads through the canonical theme engine when `GeoLeaf.UI` is present, so the
value also reflects changes made by the theme button, by `GeoLeaf.setTheme()` or
by the boot sequence. Without `GeoLeaf.UI`, the value is derived from the class
present on `document.body` (default `"light"`).

**Typical usage:** synchronising an external component with the visual state of GeoLeaf.

---

## 3. Core options in detail

### 3.1 `mapId` (required)

- **Type**: `string`
- **Required**: **yes**
- **Description**: `id` of the DOM element in which the map must be created.

HTML example:

```html
<div id="geoleaf-map"></div>
```

**Validation:**

- `mapId` must be a non-empty string.
- A DOM element carrying that `id` must exist when the call is made.

If either fails, `Core.init()` does **not** throw — it logs an error and returns `null`:

- `mapId` missing: `[GeoLeaf.Core] init() requires options.mapId`.
- DOM element not found: `[GeoLeaf.Core] init failed for "<mapId>": No DOM element found for mapId='<mapId>'.`
  — this failure is also passed to `GeoLeaf.Core.onError()` when one is registered (§7.2).

---

### 3.2 `center` (recommended)

- **Type**: `[number, number]` — `[latitude, longitude]` array
- **Convention**: latitude first (GeoLeaf order), longitude second.
- **Description**: initial centre of the map.

Example:

```js
center: [45.76, 4.84]; // Lyon, FR
```

In practice, during automatic boot the centre is computed from the `map.bounds` of the active profile. Specifying it manually is not required in that mode.

---

### 3.3 `zoom` (recommended)

- **Type**: `number`
- **Default value**: `CONSTANTS.DEFAULT_ZOOM` (defined in `src/utils/constants/constants.ts`)
- **Description**: initial zoom level of the map.

**Recommended ranges:**

- practical range: `2` to `18` for most base maps;
- some base maps go up to `19` or `20` depending on the provider.

---

### 3.4 `theme` (optional)

- **Type**: `"light"` | `"dark"`
- **Default value**: `"light"`
- **Description**: current UI theme. It applies to the interface (header, buttons, panels, legend) and **never** to the tiles.

```js
theme: "dark";
```

**Behaviour:**

- When `theme` is `"light"` or `"dark"`: the theme is stored and applied.
- When `theme` is absent: `"light"` is used.
- When `theme` holds an unknown value: a warning is logged and the current theme is left unchanged.

> Reminder: the tile choice (Street / Topo / Satellite) is handled by `GeoLeaf.Baselayers` and does not depend on the UI theme.

---

### 3.5 `mapOptions` (optional)

Additional options forwarded to the MapLibre GL JS engine through the adapter.

| Key                     | Type            | Description                                             |
| ----------------------- | --------------- | ------------------------------------------------------- |
| `minZoom`               | `number`        | Minimum allowed zoom                                    |
| `maxZoom`               | `number`        | Maximum allowed zoom                                    |
| `maxBounds`             | `GeoLeafBounds` | Restricts panning to a given area                       |
| `maxPitch`              | `number`        | Maximum tilt, in degrees                                |
| `preserveDrawingBuffer` | `boolean`       | Keeps the drawing readable, for a capture of the canvas |

`GeoLeafBounds` is an object `{ north, south, east, west }` (all in decimal degrees).

Example with a position constraint:

```js
GeoLeaf.Core.init({
    mapId: "geoleaf-map",
    center: [45.76, 4.84],
    zoom: 12,
    mapOptions: {
        minZoom: 8,
        maxZoom: 18,
        maxBounds: { north: 46.5, south: 45.0, east: 5.5, west: 4.0 },
    },
});
```

---

## 4. The IMapAdapter interface

`GeoLeaf.Core.getMap()` returns an `IMapAdapter` object, not a direct `maplibregl.Map` instance. That abstraction isolates the modules from the rendering engine.

### 4.1 Navigation and view

```js
const adapter = GeoLeaf.Core.getMap();

// Set view (center + zoom)
adapter.setView({ lat: 48.85, lng: 2.35 }, 14);

// Animate to position
adapter.flyTo({ lat: 45.76, lng: 4.84 }, 13);

// Pan without zoom change
adapter.panTo({ lat: 43.3, lng: 5.37 });

// Fit bounds
adapter.fitBounds(
    { north: 46.5, south: 45.0, east: 5.5, west: 4.0 },
    { padding: { x: 50, y: 50 }, animate: false }
);

// Read state
const center = adapter.getCenter(); // { lat, lng }
const zoom = adapter.getZoom(); // number
const bounds = adapter.getBounds(); // { north, south, east, west }
```

### 4.2 Events

```js
const adapter = GeoLeaf.Core.getMap();

const onMoveEnd = (e) => {
    console.log("Map moved, new center:", adapter.getCenter());
};

adapter.on("moveend", onMoveEnd);
adapter.once("load", () => console.log("Map loaded"));
adapter.off("moveend", onMoveEnd);
```

Events available through `IMapAdapter`:
`"click"`, `"dblclick"`, `"contextmenu"`, `"moveend"`, `"movestart"`, `"zoomend"`, `"zoomstart"`, `"load"`, `"idle"`, `"resize"`, `"rotate"`, `"pitch"`.

### 4.3 Coordinates — ordering convention

GeoLeaf always uses `{ lat, lng }` (latitude first).
MapLibre GL JS uses `[lng, lat]` (GeoJSON order, longitude first).
The conversion is handled internally by `MaplibreAdapter` — consumers never have to deal with it.

```js
// GeoLeaf convention throughout the public API
const center: GeoLeafLatLng = { lat: 45.764, lng: 4.835 };
```

---

## 5. Boot system

### 5.1 Overview

Since v2.0.0, GeoLeaf initialisation is fully orchestrated by the **boot system** located in `packages/core/src/app/`. That system handles sequential loading through a topologically sorted `ModuleRegistry`.

**Boot system files:**

| File                         | Role                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------- |
| `src/app/app-namespace.ts`   | Logging, path detection, plugin checks, notification helpers                 |
| `src/app/boot-install.ts`    | Registers the kernel modules, exposes `GeoLeaf.boot()` and `GeoLeaf.mount()` |
| `src/app/mount.ts`           | `GeoLeaf.mount()`: the application inside an element of a page               |
| `src/app/boot-core.ts`       | Loads the configuration and runs the boot sequence shared by every preset    |
| `src/app/module-registry.ts` | `ModuleRegistry` — module lifecycle management with topological sorting      |
| `src/app/init-features.ts`   | Fine-grained initialisation of the secondary modules                         |

### 5.2 Full startup sequence

```
1. Bundle loading
   <script type="module" src="geoleaf.esm.js">               → the core; it registers its kernel modules
   <script type="module" src="geoleaf-offline-ui.plugin.js"> → a plugin, before GeoLeaf.boot()

2. GeoLeaf.boot() call
   └─ Waits for the DOM when it is not ready

3. Configuration
   └─ Reads the selected profile (the `profile` option, else the choice stored in the browser)
   └─ Loads geoleaf.config.json
   └─ Registers the capabilities of the preset, each one gated by its key `modules.<id>.enabled`
   └─ Loads the resources of the active profile, then the language file
   └─ Runs `beforeBoot`

4. ModuleRegistry.init() — in the order of the dependencies
   └─ config, then core-map: reads the profile extent (map.bounds, or map.center + map.zoom) and calls
      GeoLeaf.init() → GeoLeaf.Core.init() → MaplibreAdapter
   └─ shared, then geojson
   └─ ui: the interface, the basemaps, the layers, the panels
   └─ theme-engine: the default theme of the profile
   └─ the capabilities

5. Reveal
   └─ Emits geoleaf:map:ready then geoleaf:app:ready
```

### 5.3 `GeoLeaf.boot()`

The single recommended entry point to start GeoLeaf.

```js
// Minimal usage — auto DOMContentLoaded guard
GeoLeaf.boot();

// With performance metrics callback
GeoLeaf.boot({
    onPerformanceMetrics: (metrics) => {
        console.log("Time to map ready:", metrics.timeToMapReadyMs, "ms");
        console.log("Time to app ready:", metrics.timeToAppReadyMs, "ms");
        console.log("Total startup:", metrics.startupTotalMs, "ms");
    },
});
```

`GeoLeaf.boot()` handles `DOMContentLoaded` on its own: calling it before or after the DOM is ready makes no difference.

**Full signature:**

```ts
GeoLeaf.boot(options?: {
    /** A configuration object handed over in memory — no request is issued for it. Wins over `configUrl`. */
    config?: Record<string, unknown>;
    /** An explicit URL to fetch the configuration from, used when `config` is absent. */
    configUrl?: string;
    /** The profile to boot. Wins over the stored choice and over `data.activeProfile`. */
    profile?: string;
    /** The engine: what `import * as maplibregl from "maplibre-gl"` gives. */
    maplibregl?: typeof import("maplibre-gl");
    /** Runs after the configuration and the profile load, before the map. Throwing aborts the boot. */
    beforeBoot?: (context: { config: Readonly<Record<string, unknown>> }) => Promise<void> | void;
    onPerformanceMetrics?: (metrics: {
        timeToMapReadyMs: number | null;
        timeToAppReadyMs: number | null;
        startupTotalMs: number | null;
        capturedAt: string;
    }) => void;
    /** Milliseconds without a reveal before the boot is reported as stalled. Default 45 000; `0` disables it. */
    watchdogMs?: number;
}): void
```

A boot that cannot complete is never silent: `geoleaf:boot:failed` is dispatched and, when the page
declares the `#gl-loader` veil, the veil turns into a failure screen offering « Reload » and a
diagnostic to copy or download. Subscribe before calling `boot()`, and call `preventDefault()` on
the event to draw your own interface instead — see [EVENTS_API.md](../EVENTS_API.md).

### 5.4 Lifecycle events

The boot system emits the following events on `document`:

| Event                    | Emitted when                                                                                                    | `detail` payload                                                       |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `geoleaf:profile:failed` | Resources the profile declares could not be obtained — cancelable                                               | `{ profileId, fatal, failures }`                                       |
| `geoleaf:boot:failed`    | The boot cannot complete — cancelable                                                                           | `{ reason, phase, message, status?, module?, provisional, timestamp }` |
| `geoleaf:boot:aborted`   | The host ended the boot (`beforeBoot` threw, or `Core.destroy()` removed the map mid-boot) — the veil is hidden | `{ reason }` — `"destroyed"` in the second case                        |
| `geoleaf:theme:applying` | A theme starts loading (layers still being added)                                                               | `{ themeId, themeName }`                                               |
| `geoleaf:theme:applied`  | A theme has finished loading (all layers visible)                                                               | `{ themeName, layerCount, failuresSaid }`                              |
| `geoleaf:profile:loaded` | The JSON profile has been loaded and parsed                                                                     | `{ profileId, data }`                                                  |
| `geoleaf:map:ready`      | Map visible, loader removed, fitBounds done                                                                     | —                                                                      |
| `geoleaf:app:ready`      | Application fully initialised                                                                                   | `{ version, timestamp }`                                               |
| `geoleaf:map:move`       | End of a map movement                                                                                           | `{ center, zoom }`                                                     |
| `geoleaf:map:zoom`       | End of a zoom change                                                                                            | `{ zoom, oldZoom, center }`                                            |

```js
// Listen for app ready
document.addEventListener("geoleaf:app:ready", (event) => {
    console.log("GeoLeaf v" + event.detail.version + " is ready.");
    const adapter = GeoLeaf.Core.getMap();
    // Use the adapter here...
});

// Listen for theme loaded
document.addEventListener("geoleaf:theme:applied", (event) => {
    console.log(event.detail.themeName + " loaded — layers:", event.detail.layerCount);
});
```

### 5.5 ModuleRegistry and initialisation sequence

The `ModuleRegistry` orchestrates module initialisation by resolving dependencies through a topological sort (Kahn's algorithm).

**Core modules registered by default:**

| Module ID      | Class               | Role                                     |
| -------------- | ------------------- | ---------------------------------------- |
| `core-map`     | `CoreMapModule`     | Creation of the MapLibre GL JS map       |
| `config`       | `ConfigModule`      | Loading and management of JSON profiles  |
| `shared`       | `SharedModule`      | State shared between modules             |
| `geojson`      | `GeoJSONModule`     | GeoJSON layers and styles                |
| `ui`           | `UIModule`          | Interface, controls, filters             |
| `theme-engine` | `ThemeEngineModule` | Applies the default theme of the profile |

::: info

Security and the API are not modules: they are facades installed at import time, so there is
nothing to sequence. A POI is a point layer, handled by `geojson`. The identifiers above are
declared in `app/boot-modules/*.module.ts`.

:::

**Capabilities (each one gated by the profile).** Three of them; the full list is in
`packages/core/src/presets/manifest.full.ts`:

| Profile condition                  | Registered module |
| ---------------------------------- | ----------------- |
| `modules.route.enabled !== false`  | `RouteModule`     |
| `modules.labels.enabled !== false` | `LabelsModule`    |
| `modules.legend.enabled !== false` | `LegendModule`    |

::: info

Text search is a field of the `filter` capability. It ignores accents and the order of the words.

:::

::: info

The data table is the plugin `@geoleaf-plugins/table`, configured under `modules.table`: see its README.

:::

::: info

The legend is configured under `modules.legend` (file `config/plugins/legend.json`): see the
[Legend README](../legend/GeoLeaf_Legend_README.md). The keys version 4 dropped are in
[Moving to version 4](../MIGRATION_V4.md).

:::

**Registering a third-party module:**

```js
// Third-party module self-registration (public API)
GeoLeaf.registry.register(new MyCustomModule());
```

### 5.6 Guard system (`checkPlugins`)

At startup, `src/app/app-namespace.ts` checks that what the profile configures is loaded: it logs a
warning when `modules.storage` is declared and `GeoLeaf.Storage` is absent.

The warning is advisory: the application still starts.

---

## 6. Integration with JSON configuration

### 6.1 Minimal JSON profile

`map` belongs to the `profile.json` of the profile:

```json
{
    "id": "my-profile",
    "Files": {
        "uiFile": "config/core/ui.json"
    },
    "map": {
        "bounds": [
            [45.5, 4.5],
            [46.0, 5.2]
        ],
        "initialMaxZoom": 13,
        "padding": [50, 50],
        "positionFixed": false
    }
}
```

The `ui` block is in a file of its own, the one `Files.uiFile` names:

```json
{
    "ui": {
        "theme": "light",
        "showLayerManager": true
    }
}
```

`geoleaf.config.json`, at the root of the profiles, holds what is common to all of them: `data`,
`logging`, `debug` and `modules`.

> **Important**: the profile must position the map — `map.bounds`, or `map.center` with `map.zoom`. With neither, the application refuses to start and logs an explicit error. There is no default world map.

### 6.2 Mapping between JSON fields and Core options

| JSON field                       | Equivalent Core option                    | Required             |
| -------------------------------- | ----------------------------------------- | -------------------- |
| `map.target` / `map.id`          | `options.mapId` (default `geoleaf-map`)   | no                   |
| `map.bounds`                     | centre computation + fitBounds            | or `center` + `zoom` |
| `map.initialMaxZoom`             | ceiling of the initial framing            | no                   |
| `map.minZoom`                    | `options.mapOptions.minZoom`              | no                   |
| `map.maxZoom`                    | `options.mapOptions.maxZoom`              | no                   |
| `map.boundsMargin` (default 0.3) | `maxBounds` padding                       | no                   |
| `map.positionFixed`              | `options.mapOptions.maxBounds` (computed) | no                   |
| `ui.theme`                       | `options.theme`                           | no                   |

### 6.3 Loading the active profile

In multi-profile mode, GeoLeaf loads the profile given by `GeoLeaf.boot({ profile })`; otherwise the one `sessionStorage` holds under `gl-selected-profile`, read once and removed; otherwise the one `localStorage` holds under `gl-profile`; otherwise `data.activeProfile`. Only alphanumeric identifiers (`/^[a-zA-Z0-9_-]{1,50}$/`) are accepted.

```js
// Select a profile before boot
sessionStorage.setItem("gl-selected-profile", "mon-profil");
GeoLeaf.boot();
```

---

## 7. Error handling and fallback behaviour

GeoLeaf.Core favours explicit behaviour (clear logs) over silent failure.

### 7.1 Summary of the main cases

| Situation                                                | Log emitted                                                                       | Return value      |
| -------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------- |
| `mapId` missing                                          | `[GeoLeaf.Core] init() requires options.mapId`                                    | `null`            |
| DOM element not found for `mapId`                        | `[GeoLeaf.Core] init failed for "<mapId>": No DOM element found for mapId='…'.`   | `null`            |
| No engine on `globalThis.maplibregl`                     | `[GeoLeaf.Core] init failed for "<mapId>": …` (the `ReferenceError`'s message)    | `null`            |
| `map.bounds` absent, without `map.center` and `map.zoom` | `[GeoLeaf] Active profile does not define valid map.bounds or map.center+zoom. …` | —                 |
| Unknown `theme` value                                    | `[GeoLeaf.Core] setTheme() ignored an invalid theme: {value}`                     | theme unchanged   |
| `Core.init()` already called for `mapId`                 | `[GeoLeaf.Core] Map "<mapId>" already initialized. Returning existing instance.`  | existing instance |
| MapLibre engine exception                                | `[GeoLeaf.Core] init failed for "<mapId>": {message}`                             | `null`            |

### 7.2 Optional error callback

```js
// Register an error callback before boot. `GeoLeaf.Core` is mounted as soon as the core
// is imported, so the callback is set on the facade itself.
GeoLeaf.Core.onError = function (err) {
    // Custom error handling (analytics, UI error banner, etc.)
    console.error("[App] Core error:", err.message);
};

GeoLeaf.boot();
```

### 7.3 Post-init best practice

```js
document.addEventListener("geoleaf:app:ready", () => {
    const adapter = GeoLeaf.Core.getMap();

    if (!adapter) {
        console.error("[App] Map not initialized — check configuration and DOM.");
        return;
    }

    // Adapter is ready — safe to use
    console.log("Map ready, zoom:", adapter.getZoom());
});
```

---

## 8. Quick summary of Core.init() options

| Option                 | Type                  | Required    | Default value            | Role                         |
| ---------------------- | --------------------- | ----------- | ------------------------ | ---------------------------- |
| `mapId`                | `string`              | yes         | —                        | ID of the map DOM container  |
| `center`               | `[number, number]`    | recommended | computed from `bounds`   | Initial centre `[lat, lng]`  |
| `zoom`                 | `number`              | recommended | `CONSTANTS.DEFAULT_ZOOM` | Initial zoom                 |
| `theme`                | `"light"` \| `"dark"` | no          | `"light"`                | UI theme (interface only)    |
| `mapOptions.minZoom`   | `number`              | no          | —                        | Minimum allowed zoom         |
| `mapOptions.maxZoom`   | `number`              | no          | —                        | Maximum allowed zoom         |
| `mapOptions.maxBounds` | `GeoLeafBounds`       | no          | —                        | Restricts panning to an area |

---

## 9. Usage best practices

1. **Always use `GeoLeaf.boot()`** in production:
    - it is the only entry point that loads the configuration, orchestrates the modules and emits `geoleaf:app:ready`.
    - calling `GeoLeaf.Core.init()` directly is reserved for tests and advanced integration.

2. **Listen for `geoleaf:app:ready`** rather than `DOMContentLoaded` before acting on the map:
    - by then every module is initialised and the map is visible.

3. **Use `GeoLeaf.Core.getMap()`** to retrieve the adapter in application code:
    - never store a direct reference to `maplibregl.Map` — the `IMapAdapter` abstraction is what keeps the code portable.

4. **Load the plugins before `GeoLeaf.boot()`**:
    - `geoleaf-offline-ui.plugin.js` extends the `GeoLeaf.*` namespace before startup; lazy plugins (`editor`, `table`, `print`, `measure`) do so on first use.

5. **Put each option in the file that carries it**:
    - `geoleaf.config.json` for what every profile shares, `profile.json` for the map, and the files
      its `Files` block names for the layers, the basemaps, the interface and the modules.

6. **Watch the `[GeoLeaf.Core]` logs during development**:
    - enable verbose logs with `?debug=true` in the URL.
    - they state precisely which option is missing or invalid.

7. **Popup security**: HTML content passed to `adapter.createPopup()` must be made safe by the caller beforehand: `GeoLeaf.Security.sanitizeHTML(element, html)` fills an element that `createPopup()` accepts, `GeoLeaf.Security.escapeHtml()` escapes a text. The adapter does not sanitise content.

---

## 10. See also

- **General architecture**: `packages/core/docs/ARCHITECTURE_GUIDE.md`
- **Plugin development**: `packages/core/docs/PLUGIN_DEVELOPMENT_GUIDE.md`
- **Initialisation flow**: `docs/specs/contrats/INITIALIZATION_FLOW.md`
- **IMapAdapter contract**: `packages/core/src/contracts/map-adapter.contract.ts`
- **MaplibreAdapter**: `packages/core/src/adapters/maplibre/maplibre-adapter.ts`
- **ModuleRegistry**: `packages/core/src/app/module-registry.ts`
- **Plugins**: each `@geoleaf-plugins/*` ships its documentation inside its npm package
