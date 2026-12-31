---
title: "GeoLeaf-JS — FAQ"
description: "Common questions about GeoLeaf, from the npm package name and installation to configuration and troubleshooting, with short answers."
---

# GeoLeaf-JS — FAQ

**Package:** `@geoleaf/core`
**Applies to:** `@geoleaf/core` v4.x
**License:** MIT

---

## Installation

### What is the correct package name?

`@geoleaf/core` — available on the public npm registry.

```bash
npm install @geoleaf/core maplibre-gl
```

> The name `geoleaf` (without a scope) is **incorrect** and refers to a different,
> unrelated package.

### What is the CDN URL?

```html
<!-- MapLibre GL JS — peer dependency, load it BEFORE GeoLeaf -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.css" />
<script type="module">
    import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.mjs";
    globalThis.maplibregl = maplibregl;
</script>

<!-- GeoLeaf CSS -->
<link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf-main.min.css"
/>

<!-- GeoLeaf JS (ESM) -->
<script
    type="module"
    src="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf.esm.js"
></script>
```

**unpkg** variant — the same four tags, a different origin:

```html
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@6.22/dist/maplibre-gl.css" />
<script type="module">
    import * as maplibregl from "https://unpkg.com/maplibre-gl@6.22/dist/maplibre-gl.mjs";
    globalThis.maplibregl = maplibregl;
</script>
<link rel="stylesheet" href="https://unpkg.com/@geoleaf/core@4/dist/geoleaf-main.min.css" />
<script type="module" src="https://unpkg.com/@geoleaf/core@4/dist/geoleaf.esm.js"></script>
```

### What are the required peer dependencies?

```bash
npm install maplibre-gl
```

MapLibre GL JS (^6.22.0) is the only external dependency required — the range is the one
`packages/core/package.json` declares under `peerDependencies`.
Clustering is built in natively through supercluster (MapLibre clustering source) and vector
tiles are handled by MapLibre's own vector sources.

---

## Getting started

### How do I create a basic map?

**CDN/ESM:**

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.css" />
<script type="module">
    import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.mjs";
    globalThis.maplibregl = maplibregl;
</script>

<div id="map" style="height:500px"></div>
<script type="module">
    import { Core } from "https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf.esm.js";
    Core.init({
        mapId: "map",
        center: [48.8566, 2.3522], // [lat, lng] — GeoLeaf; MapLibre expects [lng, lat], conversion is internal
        zoom: 12,
    });
</script>
```

**ESM/npm:**

```ts
import * as maplibregl from "maplibre-gl";
import { Core } from "@geoleaf/core";

// GeoLeaf reads the engine from `globalThis.maplibregl`, which MapLibre 6 no longer sets
Object.assign(globalThis, { maplibregl });
Core.init({ mapId: "map", center: [48.8566, 2.3522], zoom: 12 });
```

### How do I load a JSON profile?

With `GeoLeaf.boot()`, from the configuration file that names the profile (`data.activeProfile`,
`data.profilesBasePath`):

```js
GeoLeaf.boot({ configUrl: "/geoleaf.config.json" });
```

Or, when the configuration is already in memory — no request is issued for it:

```js
GeoLeaf.boot({
    // The profile is read from `${profilesBasePath}/${activeProfile}/profile.json`
    config: { data: { activeProfile: "my-profile", profilesBasePath: "/profiles" } },
});
```

`Core.init()` does not load a profile: it creates a map and reads no configuration, and a
`configUrl` passed to it is ignored without a word.

---

## GeoJSON & layers

### How do I add GeoJSON layers?

In the profile: each layer is named in `config/core/layers.json` and described in its own file, with
its data and its style. Steps 8 to 11 of the [tutorial](QUICKSTART_TUTORIAL.md) write one from start
to finish.

While the application runs, use `GeoLeaf.Layers` — [API reference](API_REFERENCE.md#layers--feature-data).

The user switches the layers on and off in the panel **Layers**.

---

## POI

### How do I show POI markers?

**There is no POI module any more** (dissolved in v3). A POI is just a point layer: declare it in
your profile like any other layer, and let `taxonomy` (symbols + tints), `cluster` and
`feature-info` (popup / tooltip / side-panel) style and enrich it. Nothing to load, nothing to
init. Creating POIs interactively is the job of the `@geoleaf-plugins/editor` plugin
(`GeoLeaf.Editor.AddForm.openAddForm({ lat, lng })`).

---

## Themes

### How do I apply a UI theme (light/dark)?

```js
GeoLeaf.setTheme("dark"); // via top-level API
GeoLeaf.Core.setTheme("dark"); // via Core facade
```

---

## Interface

### How do I choose the tabs and the buttons?

With a menu file in the profile: it says which functions show, in which tab, in which order and under
which name. Without one, the default menu holds all that the profile turns on. Three examples to copy:
[Compose the menu](MENU_GUIDE.md).

### A button I expect does not show. Why?

A menu places functions, it turns none on. Three things to check:

1. the plugin of the function is delivered with the application;
2. the module is on in the profile — [Menu functions](MENU_FUNCTIONS.md) gives the key of each one;
3. the menu file names it: a function it leaves out does not show, and the console says so at start-up.

### Can I show the map without the interface around it?

Yes: `ui.showBars: false` in `config/core/ui.json`. The page then opens the panels itself, with
`GeoLeaf.UI.openPanel("layers")` — recipe 12 of the [cookbook](COOKBOOK.md).

### I come from version 3. What do I change?

Most profiles, nothing. [Moving to version 4](MIGRATION_V4.md) lists the keys, the CSS and the calls
that are gone.

---

## Capabilities

### How do I load secondary modules?

**You don't — and you can't.** `GeoLeaf._loadModule()` and `GeoLeaf._loadAllSecondaryModules()`
were removed in v3. Every in-core capability ships in the bundle and is available as soon as
it is parsed. If your code called them, delete the call.

To ship _less code_, compose your own entry — see
[COOKBOOK Recipe 8](COOKBOOK.md#recipe-8--shipping-less-than-the-whole-library). That is a
build-time choice, and it actually removes the code from the file; a runtime flag never could.

### Why is my module undefined after boot?

Three usual suspects, in order of likelihood:

1. **It is a plugin, not core.** `GeoLeaf.Table`, `GeoLeaf.Editor`, `GeoLeaf.Measure`… come from
   their own `<script type="module">`, loaded after `@geoleaf/core`.
2. **The capability is gated off** by your profile (`modules.<id>.enabled: false`).
3. **You read it too early.** Wait for `geoleaf:app:ready` before touching a facade.

---

## Plugins

### How do I install the offline cache plugin?

`@geoleaf-plugins/offline-ui` is MIT, published on npmjs.org:

```bash
npm install @geoleaf-plugins/offline-ui
```

### How do I check which plugins are loaded?

```js
GeoLeaf.plugins.isLoaded("offline-ui"); // → true/false
GeoLeaf.plugins.getLoadedPlugins(); // → ["core", "offline-ui"]
```

> **ESM import:** `import { PluginRegistry } from "@geoleaf/core"` for bundlers.

---

## Geocoding (address search)

::: warning

**Moved out to a plugin.** Address search (geocoding) is no longer part of `@geoleaf/core` — it
is now provided by the MIT plugin **`@geoleaf-plugins/geocoding`** (public on npmjs.org). The
configuration moves from the root key **`geocodingConfig`** to **`modules.geocoding.*`**
(declared in `config/plugins/geocoding.json` through `Files.modules.geocoding`) — a **breaking
migration, with no shim**. The `GeoLeaf.Geocoding` API, the `geoleaf:geocoding:result` event and
the search control are supplied by the plugin. See the plugin README
(`packages/plugins/geocoding/README.md`).

:::

---

## Troubleshooting

### "GeoLeaf is not defined"

Check that the GeoLeaf script uses `type="module"`, that its file **and `chunks/`** are served, and
that your own code runs after it, in a module too. The complete set of tags:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.css" />
<script type="module">
    import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.mjs";
    globalThis.maplibregl = maplibregl;
</script>
<link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf-main.min.css"
/>
<script type="module" src="geoleaf.esm.js"></script>
```

::: warning

Loading only the MapLibre stylesheet gives another error: `GeoLeaf` is defined, and no map is
created. GeoLeaf reads the engine from `globalThis.maplibregl`, which v6 does not set by itself; the
console names it, and `geoleaf:boot:failed` carries `reason: "engine"`.

:::

> GeoLeaf is ESM-only. The `type="module"` attribute is mandatory.

### "APIController missing"

This means a facade method was called before the boot sequence completed.
Wait for `geoleaf:app:ready`, or for the `ready` promise of the handle `GeoLeaf.mount()` returns.

### `GeoLeaf._loadModule is not a function`

It was removed in v3, along with the whole lazy-loading machinery. Delete the call —
whatever you were loading is already in the bundle. See
[COOKBOOK Recipe 8](COOKBOOK.md#recipe-8--shipping-less-than-the-whole-library) if what you
wanted was a _smaller_ bundle rather than a deferred one.

### Map container not found

Ensure the DOM element exists before calling `Core.init()`:

```js
document.addEventListener("DOMContentLoaded", () => {
  GeoLeaf.Core.init({ mapId: "map", ... });
});
```

---

## API conventions

### `GeoLeaf.GeoJSON` — is there a public API?

No. Layers are declared in the JSON profile — see [QUICKSTART_TUTORIAL.md](QUICKSTART_TUTORIAL.md) —
and read, written or created at runtime through `GeoLeaf.Layers`.

### `GeoLeaf.BaseLayers` vs `GeoLeaf.Baselayers`

Both work — `BaseLayers` is a backward-compatible alias for `Baselayers`.
Prefer `Baselayers` (lowercase 'l') in new code.
