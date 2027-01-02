---
title: "GeoLeaf-JS — API Reference"
description: "Public API of @geoleaf/core: named ESM exports, facades of the GeoLeaf namespace, extension contracts and the TypeScript types of a profile."
---

# GeoLeaf-JS — API Reference

**Package:** `@geoleaf/core`
**Applies to:** `@geoleaf/core` v4.x
**License:** MIT

> **Auto-generated HTML docs:** Run `npm run docs:api` in `packages/core` to generate the TypeDoc API reference at `packages/core/docs/api/`. This produces per-module HTML pages for all named exports including full method signatures, parameter types, and return types. Published at **[geoleaf.dev/docs/api/](https://www.geoleaf.dev/docs/api/)**.

---

## Table of contents

1. [ESM named exports](#esm-named-exports)
2. [Extension contracts (TypeScript)](#extension-contracts-typescript)
3. [Profile schemas and types](#profile-schemas-and-types)
4. [GeoLeafAPI — top-level API](#geoleafapi--top-level-api)
5. [The application lifecycle — `GeoLeaf.mount()` and `GeoLeaf.boot()`](#the-application-lifecycle--geoleafmount-and-geoleafboot)
6. [Core — map lifecycle](#core--map-lifecycle)
7. [Layers — feature data](#layers--feature-data)
8. [Taxonomy — the point symbol](#taxonomy--the-point-symbol)
9. [UI — interface controls](#ui--interface-controls)
10. [ThemeSelector — the theme of the map](#themeselector--the-theme-of-the-map)
11. [Filter — the filter panel (singular)](#filter--the-filter-panel-singular)
12. [Filters — removed in v3.1 (plural)](#filters--removed-in-v31-plural)
13. [Table — data table](#table--data-table)
14. [Legend — legend panel](#legend--legend-panel)
15. [LayerManager — GeoJSON layers](#layermanager--geojson-layers)
16. [Baselayers — base tiles](#baselayers--base-tiles)
17. [Helpers](#helpers)
18. [Validators](#validators)
19. [API sub-modules](#api-sub-modules)
20. [Log](#log)
21. [Errors — typed error classes](#errors--typed-error-classes)
22. [CONSTANTS](#constants)
23. [Utils](#utils)
24. [Config](#config)
25. [Geocoding — address search](#geocoding--address-search)
26. [Permalink — URL deep linking](#permalink--url-deep-linking)
27. [Notifications — toast notifications](#notifications--toast-notifications)
28. [Popup — popup action buttons](#popup--popup-action-buttons)
29. [PWA — install prompt](#pwa--install-prompt)
30. [Labels — layer labels](#labels--layer-labels)
31. [MapAccess — keyboard access to the map](#mapaccess--keyboard-access-to-the-map)
32. [Join — the report of an attribute join](#join--the-report-of-an-attribute-join)
33. [Composing a lighter bundle](#composing-a-lighter-bundle)
34. [Global namespace (window.GeoLeaf.\*)](#global-namespace-windowgeoleaf)
35. [TypeScript types](#typescript-types)

---

## ESM named exports

All symbols available via `import { … } from "@geoleaf/core"`:

```ts
// Kernel facades
import { Core } from "@geoleaf/core"; // Map lifecycle
import { GeoLeafAPI } from "@geoleaf/core"; // Unified top-level API
import { UI } from "@geoleaf/core"; // UI controls
import { LayerManager } from "@geoleaf/core"; // GeoJSON layer management
import { Baselayers } from "@geoleaf/core"; // Base tile layers
import { Helpers } from "@geoleaf/core"; // Utility helpers
import { Validators } from "@geoleaf/core"; // Input validators
import { Events } from "@geoleaf/core"; // DOM event bus

// API sub-modules
import { APIController } from "@geoleaf/core";
import { APIFactoryManager } from "@geoleaf/core";
import { APIInitializationManager } from "@geoleaf/core";
import { APIModuleManager } from "@geoleaf/core";
import { PluginRegistry } from "@geoleaf/core";
import { BootInfo } from "@geoleaf/core";
import { showBootInfo } from "@geoleaf/core";

// Utilities
import { Log } from "@geoleaf/core"; // Logging
import { Errors } from "@geoleaf/core"; // Typed error classes
import { CONSTANTS } from "@geoleaf/core"; // Constants
import { Utils } from "@geoleaf/core"; // Utility modules
import { applyCssText } from "@geoleaf/core"; // CSP-safe CSSOM style helper
import { ensureGeoLeaf } from "@geoleaf/core"; // The typed global namespace, created if absent
import { Config } from "@geoleaf/core"; // Config access

// Capability system
import { CapabilityRegistry } from "@geoleaf/core"; // Declare / gate a capability

// Capability facades (this entry bundles every in-core capability)
import { Legend } from "@geoleaf/core"; // Legend panel
import { Permalink } from "@geoleaf/core"; // URL deep linking
import { Share } from "@geoleaf/core"; // Share dialog
import { Notifications } from "@geoleaf/core"; // Toast notifications
import { PWA } from "@geoleaf/core"; // PWA install prompt

export default GeoLeaf; // default export: window.GeoLeaf (CDN/global passthrough)
```

> **Removed in v3.1** _(breaking)_: `Filters` — see [the section below](#filters--removed-in-v31-plural).

> **Removed in v3** _(breaking)_: `POI` (subsystem dissolved — see [Layers](#layers--feature-data)),
> `Route` (now the in-core `route` capability), `Table` and `Themes` (extracted / removed), and
> `Search` (dead engine purged, with the `flexsearch` dependency).

> **Many facades are global-only.** `GeoLeaf.Layers`, `GeoLeaf.Taxonomy`, `GeoLeaf.Filter`,
> `GeoLeaf.Cluster`, `GeoLeaf.FeatureInfo` and `GeoLeaf.Introspection` are mounted on
> `window.GeoLeaf` at boot but are **not** named ESM exports — `import { Layers } from "@geoleaf/core"`
> does not work.

> **`GeoJSON` is not a named ESM export — but `GeoLeaf.GeoJSON` does exist.** It is mounted on
> `window.GeoLeaf` as soon as the bundle is imported — before `GeoLeaf.boot()` — and typed in the
> ambient declarations the package ships (`dist/types/global.d.ts`). Use `GeoLeaf.Layers` for
> per-layer feature data (`LayerDataApi`), and `GeoLeaf.GeoJSON` for layer-level operations
> (`getLayerById`, `showLayer`, `setLayerStyle`…) and for the URL of its worker
> ([`setWorkerUrl`](#the-geojson-worker-url)).

---

## Extension contracts (TypeScript)

_Since v3.0.0._ The interfaces a plugin must implement are published. Before that release they were
reachable through **no channel at all**: a plugin implementing `ICoreModule` had to re-declare it,
and the declaration drifted from the core's.

They are re-exported from the entry point, which is the form to prefer:

```ts
import type { ICoreModule, IMapAdapter, GeoLeafEventMap } from "@geoleaf/core";
```

Each contract is also reachable one by one, when you want to depend on exactly one file:

```ts
import type { ILifecycleModule } from "@geoleaf/core/contracts/core-module.contract.js";
```

| Subpath                               | Types                                                                                                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `./contracts/core-module.contract.js` | `ICoreModule`, `ILifecycleModule`, `IUISlotModule`, `IModuleRegistry`, `IModuleUISlot`, `MenuFunctionDeclaration`, `MenuFunctionKind`, `MenuFunctionZone` |
| `./contracts/capability.contract.js`  | `ICapabilityDeclaration`, `ICapabilityRegistry`, `ICapabilitySchema`, `ICapabilityFieldSchema`, `ICapabilityConfigGate`                                   |
| `./contracts/config.contract.js`      | `IGeoLeafConfig`                                                                                                                                          |
| `./contracts/map-adapter.contract.js` | `IMapAdapter` and the geometry types it uses                                                                                                              |
| `./contracts/layer-data.contract.js`  | `LayerDataApi`, `LayerFeatureState`                                                                                                                       |
| `./contracts/event-bus.contract.js`   | `GeoLeafEventMap`, `GeoLeafRawEventMap`, `IEventBus`                                                                                                      |
| `./contracts/sync.contract.js`        | The offline write path (`GeoLeaf.Sync`)                                                                                                                   |
| `./contracts/preset.contract.js`      | The manifest an entry point gives to `installBoot()`                                                                                                      |

`PluginMetadata` (the metadata argument of `GeoLeaf.plugins.register`) and `UtilsNamespace` are
exported from the entry point only.

> **These modules are `type`-only.** They declare a `types` condition and emit no JavaScript:
> `import type` works, and a **value** import fails outright rather than resolving to nothing.

### `ICoreModule` is a union — implement `ILifecycleModule`

```ts
type ICoreModule = ILifecycleModule | IUISlotModule;
```

`GeoLeaf.registry.register()` has always accepted **two** shapes: a full lifecycle module, or a
bare UI slot `{ id, ui }` — which is what any plugin does when it adds a toolbar button without
running code at startup. TypeScript does not allow an `implements` clause on a union, so:

```ts
// Correct
class MyModule implements ILifecycleModule {
    id = "my-module";
    dependencies = [];
    init() {}
    destroy() {}
}

// Also valid — registered as a UI slot, no lifecycle
GeoLeaf.registry.register({ id: "my-toolbar-button", ui: myElement });

// Invalid — TypeScript error: a class cannot implement a union type
class MyModule implements ICoreModule {}
```

`ICoreModule` remains the name of `register()`'s parameter. **Nothing changed at runtime** — the
type moved to match the registry, not the other way round.

**Registering after `init()`** — what a bundle loaded on demand does. A lifecycle module is not
initialised for the application already running, which it joined by itself; since 3.14.2 its
`destroy()` is called when the application is unmounted, and it is initialised like the others
from the next boot on. A UI slot registered then is not drawn before the next mount — the
menu is composed once per boot — and a warning says so: a button that must exist before its
bundle loads is declared with `GeoLeaf.plugins.registerLazyForAction()`, before the boot.
Its descriptor takes `functions`, the same declarations a module gives in `ui.functions`, with
`legacyProfileKey` for the visibility key read when `profileKey` is absent from the configuration.

---

## Profile schemas and types

_Since v3.13.0._ The JSON Schemas that judge the files of a profile ship with the package — byte for
byte the schemas the repository validates its own profiles with — and so do TypeScript types
generated from them at build time.

| Subpath                        | Content                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| `./schemas/<name>.schema.json` | a JSON Schema (draft-07), one per profile file kind — eleven, `$id` `geoleaf/<name>` |
| `./schemas`                    | `type`-only: the eleven root types, one per schema                                   |

```ts
import type { GeoLeafProfile, GeoLeafLayerConfig, GeoLeafLayerStyle } from "@geoleaf/core/schemas";
```

Each root type is named after its schema's `title` (`GeoLeafProfile`, `GeoLeafRootConfig`,
`GeoLeafLayerConfig`, `GeoLeafLayerStyle`, `GeoLeafBasemaps`, `GeoLeafCoreFeatures`,
`GeoLeafLayersIndex`, `GeoLeafDataMapping`, `GeoLeafThemes`, `GeoLeafUIConfig`, `GeoLeafMenu`). A schema's
`definitions` are reachable by indexed access, not by name:
`NonNullable<GeoLeafLayerStyle["styleRules"]>[number]`.

> **The types are an upper bound of the schemas.** Every file a schema accepts type-checks; the
> reverse is not promised — conditional rules, presence rules, patterns and bounds are not
> expressed. The verdict belongs to the schemas: validate the files with them. One exception, named
> in the shipped `index.d.ts`: in `config/core/mapping.json`, a `_comment…` key types only as a
> string. A `modules.<id>` block is opaque — its keys belong to the capability or plugin `<id>`.

> **`./schemas` is `type`-only**, like `./contracts/*`: `import type` works, a **value** import
> fails. The schemas themselves are JSON data, served by `./schemas/<name>.schema.json`.

Which schema judges which file, and the validation recipe:
[JSON Schema documentation](schema/README.md).

---

## GeoLeafAPI — top-level API

The top-level GeoLeaf API. Available as `GeoLeaf` (CDN/global) or `GeoLeafAPI` (ESM).

### Methods

| Method         | Signature                                          | Description                                                                                  |
| -------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `init`         | `(options: object) => IMapAdapter \| null`         | Initialize GeoLeaf with a map container and options                                          |
| `loadConfig`   | `(input: string \| object) => Promise<unknown>`    | Load config from URL or inline object; resolves with it                                      |
| `setTheme`     | `(theme: string) => boolean`                       | Apply the light or dark theme; `false` on failure                                            |
| `createMap`    | `(id: string, options?: object) => object \| null` | Create a new managed map instance                                                            |
| `getMap`       | `(id: string) => object \| null`                   | Get a map instance by container id — same registry as `Core.getMap()` since v3.1.0           |
| `getAllMaps`   | `() => object[]`                                   | Get all active map instances — same registry as `Core.listMaps()` since v3.1.0               |
| `removeMap`    | —                                                  | **Removed, not deprecated** — the method does not exist. Use **`Core.destroy(id)`** instead. |
| `getModule`    | `(name: string) => object \| null`                 | Get a registered module by name                                                              |
| `hasModule`    | `(name: string) => boolean`                        | Check if a module is registered                                                              |
| `getNamespace` | `(name: string) => object \| null`                 | Get a top-level GeoLeaf namespace by name                                                    |
| `getHealth`    | `() => object \| null`                             | Get APIController health/metrics                                                             |
| `getMetrics`   | `() => object \| null`                             | Alias for `getHealth()`                                                                      |

### Properties

| Property     | Type     | Description                                             |
| ------------ | -------- | ------------------------------------------------------- |
| `version`    | `string` | Current GeoLeaf version (e.g. `"4.4.0"`)                |
| `CONSTANTS`  | `object` | Reference to `GeoLeaf.CONSTANTS`                        |
| `BaseLayers` | `object` | Alias for `GeoLeaf.Baselayers` (backward compatibility) |

---

## The application lifecycle — `GeoLeaf.mount()` and `GeoLeaf.boot()`

`GeoLeaf.boot(options)` starts the application of the page: configuration, profile, map, every
module. `GeoLeaf.mount(el, options)` (since **v3.13.0**) starts the same application in the map
container `el` — an element or its id — and returns a handle that takes it down again.

The element may come from another window (core ≥ 3.24.0): a page editor that builds its blocks in
its own document, often an iframe, then inserts them in the page, hands over an element that fails
`instanceof HTMLElement` here; it is mounted as it is, once INSERTED in the page. An element left
in another document is refused, with an error that says so: the application's shell — panels,
toolbar, fullscreen, keyboard and outside-click listeners — is looked up and listened to through
the page's `document`.

| Member               | Signature                        | Description                                                                                                                                                                                                                                                                                                                                |
| -------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ready`              | `Promise<void>`                  | Resolves on `geoleaf:app:ready`. Rejects with a `GeoLeafMountError` (`name`, `reason`, `phase`, and `status` — the HTTP status — when the server refused the configuration or `profile.json`; since 3.22.0) when the boot fails, is aborted, or the application is unmounted before it was ready. A provisional timeout leaves it pending. |
| `unmount()`          | `() => Promise<void>`            | Takes the WHOLE application down — modules, controls, panels, map, and the state they held. Idempotent. The next `mount()` or `boot()` gives the application back whole.                                                                                                                                                                   |
| `on(event, handler)` | `(event, handler) => () => void` | Subscribes to a GeoLeaf event — the page's bus, the types of `Events.on()`. Removed at `unmount()`. A subscription made before the boot hears its first event.                                                                                                                                                                             |
| `getMap()`           | `() => IMapAdapter \| null`      | The map of this application, or `null` before it is built and once it is unmounted.                                                                                                                                                                                                                                                        |

Both take the same options: `config` / `configUrl`, `profile`, `beforeBoot`,
`onPerformanceMetrics`, `watchdogMs`, and **`maplibregl`** — the engine. MapLibre 6 no longer sets
`globalThis.maplibregl`; the core puts the option there. Without it, the global is read as before;
with neither, the boot fails with `reason: "engine"`.

**`profile`** (core ≥ 3.18.0) decides which profile boots. Without it, a profile the user picked
with the profile switcher — stored in the browser, for the whole origin — wins over the
configuration's `data.activeProfile`. An application that passes its own configuration and must
not inherit that choice passes `profile`. A value other than letters, digits, `_` and `-` (at most 50) is refused with a console warning, and ignored.

**One application per page.** A `mount()` while an application is alive — mounted by `mount()` or
by `boot()` — unmounts it first, and the previous handle goes inert: a view that mounts before the
previous one unmounts, or React's StrictMode (mount, unmount, mount in one tick), needs no
ordering from the host. `boot()` while an application is mounted is refused, as it always was;
after `unmount()`, it boots again.

⚠️ **`Core.destroy()` is not an unmount.** It removes the map alone: the modules, their controls
and their state stay, and `Core.init()` then gives a bare map.

**Plugins across a remount** (core ≥ 3.14.2). `unmount()` tears down every plugin that registered
a lifecycle module with `GeoLeaf.registry`, whether its bundle was loaded before the boot or on
demand, and the next mount draws every toolbar button again — those of the plugins loaded since
the first boot included. `connector` 1.3.5, `editor` 1.5.7, `geocoding` 1.1.3, `measure` 1.0.9,
`position-share` 1.0.2, `print` 1.3.4 and `table` 1.1.3 leave the page with the application and
work again on the next map; `realtime-layer` stops with it — from its 1.0.6 when it was loaded
before the boot, from its 1.0.8 when it was loaded on demand too. `isochrone` 1.0.0 removes its
zones, their origin markers, its credit and its window, and its button opens a new window that
computes on the new map — measured loaded on demand, as its button loads it.

The plugins that draw no button of their own were measured the same way, each brought to its
built state, then unmounted and mounted again:

| Plugin        | What `unmount()` does                                                           | Since                  |
| ------------- | ------------------------------------------------------------------------------- | ---------------------- |
| `navigation`  | ends the guidance session — banner, position watch and screen wake lock         | `navigation` 1.0.3     |
| `offline-ui`  | closes the offline window and returns its listeners; the button opens a new one | `offline-ui` 1.7.0     |
| `routing`     | removes the itinerary pane; the next opening builds one pane, on the new map    | `@geoleaf/core` 3.15.0 |
| `cog`         | nothing is left; a handle of the previous map removes without error             | —                      |
| `file-import` | nothing is left                                                                 | —                      |
| `flatgeobuf`  | nothing is left — an auto-refreshing layer stops asking for its file            | —                      |
| `websocket`   | **nothing, on purpose** — see below                                             | —                      |

A layer added by a call (`COG.addLayer()`, `FileImport.importAsLayer()`,
`FlatGeobuf.loadBboxAsLayer()`) belongs to the application that was unmounted: the next mount
draws what the profile declares, and does not replay the call.

What `unmount()` leaves alone, because it is the host's and set once for the page:

- **`GeoLeaf.Connector.configure()`** — `window.fetch` keeps its token, and the next application
  is authenticated without configuring again.
- **`GeoLeaf.Ws.init()`** — the connection stays open across the unmount, and the next
  application finds it connected, subscriptions included. `GeoLeaf.Ws.destroy()` closes it.
- **`GeoLeaf.Isochrone.configure()`** — the engine's address and query parameters stay, and the
  next computation sends them.

A position shared by hand (`GeoLeaf.PositionShare.start()`) is stopped, and is not resumed by
the next mount; a guidance session is not resumed either. What the host set by
`GeoLeaf.PositionShare.configure()` — `autoStart: false` among them — stays.

```ts
import * as maplibregl from "maplibre-gl";

const mount = GeoLeaf?.mount;
if (mount) {
    const app = mount("map", { configUrl: "/geoleaf/geoleaf.config.json", maplibregl });
    const off = app.on("geoleaf:layer:toggle", (e) => console.log(e.detail.layerId));
    app.ready.then(
        () => console.log("ready", app.getMap()),
        (err) => console.warn(err.name, err.reason, err.message)
    );
    // When the view goes away:
    off();
    void app.unmount();
}
```

---

## Core — map lifecycle

> **Generated signatures:** `packages/core/docs/api/variables/Core.html` (run `npm run docs:api` in `packages/core`)

```ts
import { Core } from "@geoleaf/core";
// or: GeoLeaf.Core (CDN/global)
```

Since **v3.0.0**, `Core` manages a **keyed registry** of map adapters (`Map<mapId, IMapAdapter>`): N maps can coexist on one page, each with its own lifecycle. The former module-level singleton (≤ v2.1.x) is gone.

| Method       | Signature                                  | Description                                                                                                                                     |
| ------------ | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `init`       | `(options: object) => IMapAdapter \| null` | Initialise a map. **Requires `options.mapId`** (returns `null` + logs otherwise). Re-init of an existing `mapId` returns the existing instance. |
| `getMap`     | `(mapId?: string) => IMapAdapter \| null`  | With `mapId`, the targeted instance; **without arg, the first active instance** (backward compatible for single-map apps).                      |
| `getAdapter` | `(mapId?: string) => IMapAdapter \| null`  | Alias of `getMap`.                                                                                                                              |
| `destroy`    | `(mapId: string) => boolean`               | Destroy the instance (`map.remove()` + free the slot). `true` if found. The map alone: an application unmounts with `GeoLeaf.mount()`'s handle. |
| `hasMap`     | `(mapId: string) => boolean`               | Whether an instance is registered under `mapId`.                                                                                                |
| `listMaps`   | `() => string[]`                           | Ids of all active map instances.                                                                                                                |
| `isAttached` | `(mapId: string) => boolean`               | Registered **and** its container is still in the document. Stronger than `hasMap` — see below. `false` after `destroy()`, never throws.         |
| `reattach`   | `(mapId, parent: HTMLElement) => boolean`  | Move a live map into another parent, without destroying it. The **whole container** moves. ⚠️ The panels do not follow — see below.             |
| `setTheme`   | `(theme: string) => void`                  | Apply a theme to the map container.                                                                                                             |
| `getTheme`   | `() => string`                             | Get the current theme name.                                                                                                                     |

> **Note (v3.0.0 scope):** legend and theme remain **global** and bind to the **first** instance. Per-map legend/theme isolation is out of scope for this release.

**Init options:**

```ts
Core.init({
    mapId: "map", // DOM element id (REQUIRED) — unique per map
    center: [lat, lng], // Initial center [lat, lng]
    zoom: 12, // Initial zoom level
    theme: "light", // Theme name (default: "light") — applied to the first map only
    mapOptions: {}, // A closed list, not a pass-through: minZoom, maxZoom, maxPitch, maxBounds, preserveDrawingBuffer
});
```

**Multi-map example:**

```ts
const a = GeoLeaf.Core.init({ mapId: "map-1", center: [48.85, 2.35], zoom: 10 });
const b = GeoLeaf.Core.init({ mapId: "map-2", center: [45.76, 4.83], zoom: 11 });
GeoLeaf.Core.listMaps(); // ["map-1", "map-2"]
// On unmount:
GeoLeaf.Core.destroy("map-1");
```

**Moving a map instead of rebuilding it** — a full-screen toggle, a tab switch, a panel that re-mounts:

```ts
const Core = GeoLeaf?.Core;
if (Core && !Core.isAttached("main")) {
    Core.reattach("main", document.getElementById("fullscreen-slot")!);
}
```

- `hasMap()` says the **registry** holds an entry; `isAttached()` says that entry is still wired into the page. They diverge where it matters: a host that removes the map's subtree without calling `destroy()` leaves a registered map that renders nowhere, and `hasMap()` still returns `true`.
- `reattach()` re-parents the **whole container**, never its children one by one. MapLibre memorises the element it was constructed with, so moving the children would leave `map.getContainer()` pointing at the old node. It calls the adapter's optional `resize()` afterwards, so the WebGL canvas picks up the new container size.

> ⚠️ **The interface does not follow the map.** It is laid around the element of class `gl-main`, in its parent, not inside the map's container: `reattach()` leaves it where it is. To move both, move that parent.

---

## Layers — feature data

```js
GeoLeaf.Layers.getFeatures("hebergements");
```

> **Global only — not an ESM named export.** `Layers` is mounted on `window.GeoLeaf` at boot.
> `import { Layers } from "@geoleaf/core"` does **not** work.

`GeoLeaf.Layers` is the single read/write surface for the feature data of any layer, whatever its
geometry. **It is what replaced `GeoLeaf.POI`**, dissolved in v3: a "POI" is now simply a point
feature of a normal layer, styled by the [`taxonomy`](#taxonomy--the-point-symbol) and `cluster`
capabilities and rendered on click by `feature-info`. Interactive POI _creation_ lives in the
`@geoleaf-plugins/editor` plugin (`GeoLeaf.Editor.AddForm`). The former
`@geoleaf-plugins/addpoi` merged into it in v3 and `GeoLeaf.AddPOI` was removed without an alias.

A layer id is the one declared in the profile (`config/core/layers.json`).

**Read**

| Method            | Signature                          | Description                                                 |
| ----------------- | ---------------------------------- | ----------------------------------------------------------- |
| `getFeatures`     | `(layerId) => Feature[]`           | All features of a layer — `[]` when the layer is unknown.   |
| `getFeatureById`  | `(layerId, id) => Feature \| null` | One feature by stable id (`feature.id` or `properties.id`). |
| `getFeatureCount` | `(layerId) => number`              | Number of features currently held.                          |
| `listLayerIds`    | `() => string[]`                   | Ids of every layer known to the store.                      |
| `hasLayer`        | `(layerId) => boolean`             | `true` when a layer with this id exists.                    |

**Find and focus** — since 3.10.0

| Method                | Signature                                                    | Description                                                                                                                                     |
| --------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `search`              | `(query, { limit?, layerIds? }?) => FeatureMatch[]`          | Features found by reference in the layers declaring `searchable`, best first — **with no network**. Default limit 10.                           |
| `searchAll` _(4.3.0)_ | `(query, { limit?, layerIds? }?) => Promise<FeatureMatch[]>` | The same in every theme of the profile, those never opened included. A match that is not on the map shown carries `themeId` and `detail`.       |
| `reveal` _(4.3.0)_    | `(match) => Promise<boolean>`                                | Shows what a search found: frames it, opens its theme when it is on another one, selects it.                                                    |
| `focus`               | `(layerId, id, { zoom? }?) => boolean`                       | Frames the feature — flies to a point (zoom 17 by default), fits a line or a polygon — and selects it. `false` when the layer does not hold it. |

```js
const [hit] = GeoLeaf.Layers.search("PT-4472");
if (hit?.featureId) GeoLeaf.Layers.focus(hit.layerId, hit.featureId);

// Wherever it is: the theme that shows it is opened.
const [elsewhere] = await GeoLeaf.Layers.searchAll("gare de Rennes");
if (elsewhere) await GeoLeaf.Layers.reveal(elsewhere);
```

A layer is searched only when its configuration declares `searchable: { fields: [...] }` — on each
feature's id and on those properties. Accents, case and word order are ignored, with the text
filter's own rule; an exact id comes first, then an exact value, then an id or value starting with
the query, then every word found somewhere, then the same without the words of the layer's label
(« gare de Rennes » finds « Rennes » in « Gares de voyageurs »). A `FeatureMatch` carries `label`, `lat`, `lng` and, for a
line or a polygon, `bounds` — the shape of an address-search result, so a search box or a route can
take either — plus `layerId`, `layerLabel` and `featureId`.

> **`search` reads what the map holds, and only that.** A layer read from the device store is held, so
> the search works off-network for what was prepared. A layer never loaded (`active: false`, not
> yet switched on) holds nothing, and a vector-tile layer keeps no feature: neither is found.

> **`searchAll` adds the objects of the other themes**, from the index the build writes beside
> `profile.json` (`search-index.json`, declared by `searchIndexFile`) and the page requests at the first
> search. These results take half of the limit at most. Without an index, without a network, or past two seconds, it
> answers as `search` does. `searchable.otherMaps: false` leaves a layer out of the index.

> **One selection per map.** `focus` clears the previously focused feature, on whatever layer,
> before selecting the next. Selection is a feature-state addressed by `properties.id`: a feature
> without one is framed, not selected, and a whole-collection write to its layer (`setData`, a
> filter re-feed) clears it. The `selected` state is painted on a point's circle stroke and on a
> line's or a polygon outline's stroke — `setFeatureState(layerId, id, { selected: true })` shows it
> too.

**Read — visibility**

| Method                | Signature                                                      | Description                                                                                                             |
| --------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `isVisible`           | `(layerId) => boolean`                                         | **Physical**: the layer is painted right now. A zoom range can force this `false` while the layer is still switched on. |
| `isEnabled`           | `(layerId) => boolean`                                         | **Intent**: the layer is switched on, whatever the map is painting. This is what a visibility toggle must reflect.      |
| `isUserOverridden`    | `(layerId) => boolean`                                         | **Authorship**: a user action set this state, rather than a theme, a zoom threshold or the initial load.                |
| `getVisibilitySource` | `(layerId) => "user" \| "theme" \| "zoom" \| "system" \| null` | **Which** authority set it. `null` for an unknown layer.                                                                |

> **Four accessors answering four different questions, and picking the wrong one is the
> mistake this split exists to prevent.** Ask `isVisible` for "what is on screen" — populating a
> list of layers the user can currently see, for instance. Ask `isEnabled` to drive a toggle: it
> does not flip on its own when the viewer zooms out of the layer's range, so a control bound to
> it stays where the user put it. Ask `isUserOverridden` before letting an automatic rule move a
> layer: it says whether a human already decided, which the other two cannot. Ask
> `getVisibilitySource` when "not the user" is not precise enough — it is the only one that
> tells a theme from a zoom threshold.

> **`getVisibilitySource` is the PULL route, and the push one already exists.** Every change
> emits `geoleaf:layer:toggle` carrying the same `source`, so a consumer subscribed from the
> start can keep its own table. What no subscription gives is the source of the state as it
> stands _now_, to code that mounted afterwards — a panel rebuilt on navigation, a host
> re-attaching to a live map. ⚠️ The recorded source lags a **refused** write: a change blocked
> because a higher-ranking source holds the layer leaves the previous source in place. Read it
> as "who decided what is displayed", not "who asked last".

**Read — style**

| Method     | Signature                            | Description                                                                        |
| ---------- | ------------------------------------ | ---------------------------------------------------------------------------------- |
| `getStyle` | `(layerId) => { id, label } \| null` | Which style the layer wears. `null` when none is applied, or the layer is unknown. |

Both fields are `string | null` and always present. `label` is `null` when the applied style
carries no display name.

> **A projection, and the narrowness is the point.** The runtime entry holds a `currentStyle`
> whose shape depends on which writer spoke last: applying a style assigns the flattened paint
> handed to the adapter, which carries no `id` and no `label`, while the style selector restores
> the full style document over it. Reading that field directly gives you one or the other with
> no way to tell — a defect already shipped once, where the labels toggle greyed out for good.
> `getStyle` returns the two fields that survive both writers.
>
> ⚠️ **The paint is deliberately not exposed.** `style` and `styleRules` are precisely the part
> whose shape is unstable, and published subpaths are added, never removed — engraving them here
> would make that instability permanent.

**Write — visibility**

| Method          | Signature                               | Description                                                           |
| --------------- | --------------------------------------- | --------------------------------------------------------------------- |
| `setVisibility` | `(layerId, visible, source) => boolean` | Switches a layer **and names who is asking**. `true` when it changed. |

`source` is one of `"user"`, `"theme"`, `"zoom"`, `"system"`, and it is **required**.

> **Most callers want `GeoLeaf.GeoJSON.showLayer` / `hideLayer` / `toggleLayer`, not this.** The
> trio carries the user's own actions and records them as `"user"`; it is the right route for a
> click. `setVisibility` exists for the one thing the trio cannot express — attributing a change
> to something else: restoring a saved state as `"system"`, applying your own rule as `"theme"`.
> The distinction is not cosmetic: a layer switched on as `"user"` is marked as overridden, and
> automatic rules will then leave it alone. Restoring a session as `"user"` would silently pin
> every layer it touched.

⚠️ The physical state is recomputed against the current zoom before the call returns, so a layer
outside its zoom range records its intent without being painted — the same two-step the trio
performs. A `false` return means the layer is unknown, or a higher-priority source already holds
it.

```js
// Restoring a saved session — the map must not read this as the user's own doing.
for (const [layerId, visible] of Object.entries(savedLayerState)) {
    GeoLeaf.Layers.setVisibility(layerId, visible, "system");
}
```

**Write — base dataset**

| Method    | Signature                              | Description                                                            |
| --------- | -------------------------------------- | ---------------------------------------------------------------------- |
| `create`  | `(def) => Promise<CreatedLayer\|null>` | Creates a layer the active profile does not declare. See below.        |
| `setData` | `(layerId, features) => void`          | Replaces the base features, re-renders the source, emits.              |
| `clear`   | `(layerId) => void`                    | Empties a layer (same as `setData(layerId, [])`).                      |
| `restyle` | `(layerId) => Promise<boolean>`        | Computes the layer's graduated or proportional style again. See below. |

**Computing a style again**

A graduated style (`classes`) and proportional symbols (`proportional`) are computed when the
style is applied — at the layer's load, at a style switch, by a theme — and then stay as they are
while the map is read: writing new features does not move the classes or the circles' scale.
A caller that wrote features with values the style reads asks for the computation again with
`restyle` (since 3.27.0). The style is resolved from its document as declared, on the features
the layer holds now, applied like a style switch, and the legend follows. It resolves to `false`,
touching nothing, for an unknown layer, a style that computes nothing, or a call overtaken by a
later one.

```js
GeoLeaf.Layers.setData("departements", withCounts);
await GeoLeaf.Layers.restyle("departements"); // → true: classes computed on the new counts
```

**Creating a layer at runtime**

`create` takes the **same layer definition a profile declares** — `id`, an optional `label`, and
a source (`url`, `dataFile`, or a `data` block) — and loads it through the same path, so the
result is indistinguishable from a profile-declared layer once mounted. A relative `dataFile`
resolves against the active profile.

It is a create, not an upsert: an id that already names a layer **throws** rather than being
silently overwritten. Use `setData` to rewrite the features of a layer that exists.

**When you hold the data yourself — `inlineData`**

A source does not have to be a URL. `inlineData` carries the payload itself, in the shape a
fetched `url` would have returned, and replaces `url`/`dataFile` entirely — for a layer whose
features the host fetches on its own (a bounding-box query against its own backend, say). It goes
through the same mapping, conversion and rendering, and the layer lands in the layer manager like
any other, so it can be toggled.

> **A payload is runtime-only: a profile declares `inlineData` only empty.** Every other key of
> a layer definition is shared between profiles and runtime; this one is not, because a profile is
> a static document and features inlined there would be data frozen into configuration — which is
> what `dataFile` exists to avoid. A profile's layer file may declare a layer **born empty**,
> `"inlineData": { "type": "FeatureCollection", "features": [] }`: the layer exists from boot,
> without any request, and the host writes its features with `setData`. The limit is enforced, not
> just advised: the layer schema admits that empty collection and refuses any other value. Since
> 3.20.3.

**Kept out of the layer manager — `showInLayerManager: false`**

A definition carrying `showInLayerManager: false` gets no row in the layer manager. The layer is
loaded and rendered exactly as without the key, and stays drivable through
`GeoLeaf.GeoJSON.showLayer` / `hideLayer`: only the toggle is gone — for a layer the user is not
meant to switch, such as a snapping support or a computation layer. A profile's layer file accepts
the same key. Since 3.9.0.

**The `geometry` of a definition — and the spellings only `create` reads**

`geometry`, or its alias `geometryType`, takes the profile vocabulary: `point`, `multipoint`,
`line`, `polyline`, `multiline`, `polygon`, `multipolygon`, `fill-extrusion`. `create` does not
validate a definition against the layer schema, so it also reads what a profile may not write —
those kinds in any letter case, `linestring` and `multilinestring`, and the GeoJSON type names as
they are written (`Point`, `LineString`, `MultiPolygon`…).

`mixed` is for a **vector-tile** layer whose source-layer holds points, lines and polygons at
once: the layer then draws all three, each sub-layer confined to its own geometry. Since 3.15.0
a profile may declare it too, on a layer that names its tiles (`data.vectorTiles.tilesUrl`), and
on no other.

On a GeoJSON layer the data decides which sub-layers are built: a declared kind never narrows
them, and a word that names no geometry — `mixed` included — adds none. On a vector-tile layer,
where there is no data to scan, such a word draws nothing, and a warning says so.

A definition whose `data` block carries `raster` creates an **image layer** (3.27.0, full preset):
XYZ tiles, WMS, WMTS, or an image placed by its four corners, drawn at its `zIndex` among the data
layers, with its row and opacity slider in the layer manager. It holds no feature. An `image`
source takes an `http`, `https` or `data` address, or a `geoleaf-<name>://` one that a plugin
registered with the engine — how the `cog` plugin hands over a decoded GeoTIFF without widening
the page's Content-Security-Policy. A source that does not resolve — any other scheme included —
and a build without the raster-layer capability (core preset) make `create` reject, with an error
that says which.

```js
await GeoLeaf.Layers.create({
    id: "orthophoto-chantier",
    label: "Orthophoto du chantier",
    zIndex: 40,
    data: {
        raster: {
            kind: "image",
            url: "https://example.org/ortho.png",
            coordinates: [
                [2.29, 48.86],
                [2.31, 48.86],
                [2.31, 48.85],
                [2.29, 48.85],
            ],
            opacity: 0.8,
        },
    },
});
```

⚠️ Without any of the four — `url`, `dataFile`, a `data` block or `inlineData` — the definition
has no source, and `create` resolves to `null` rather than throwing. Check the result: a `null`
here means the source did not resolve, which is a property of the data, not a caller error.

```js
// A layer the host fills itself — no URL for GeoLeaf to fetch.
document.addEventListener("geoleaf:app:ready", async () => {
    const collection = await myBackend.fetchWithinBounds(GeoLeaf.Core.getMap().getBounds());
    const layer = await GeoLeaf.Layers.create({
        id: "features-in-view",
        label: "Features in view",
        geometry: "point",
        inlineData: collection,
    });
    if (!layer) console.warn("layer not created — no resolvable source");
});
```

```js
document.addEventListener("geoleaf:app:ready", async () => {
    await GeoLeaf.Layers.create({
        id: "interventions-du-jour",
        label: "Interventions du jour",
        url: "/data/interventions-2026-09-04.geojson",
        geometry: "point",
    });
});
```

**Write — unit mutations**

| Method            | Signature                             | Description                                                                                                                             |
| ----------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `addFeature`      | `(layerId, feature) => void`          | Appends one feature.                                                                                                                    |
| `removeFeature`   | `(layerId, id) => boolean`            | Removes one feature by id; `true` when one was removed.                                                                                 |
| `updateFeatureId` | `(layerId, oldId, newId) => void`     | Re-keys a feature (temp id → server id), on `id` **and** `properties.id`.                                                               |
| `patchFeature`    | `(layerId, id, patch, opts?) => void` | Merges `patch` into `properties` (**baked** — survives source rebuilds). Silent by default; pass `{ rerender: true }` to re-render now. |

**Filtered display** — without mutating the base dataset

| Method               | Signature                                   | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setVisibleSubset`   | `(layerId, predicate) => void`              | Displays only matching features. The subset is re-derived from the full base on each apply (GPU `setFilter` id-match, JS predicate fallback). Every geometry is filtered alike, lines included; a vector-tile layer keeps no feature in memory and is left as it is.                                                                                                                                                                                                                                                                   |
| `clearVisibleSubset` | `(layerId) => void`                         | Shows again what the subset hid — and lifts the panel's filter with it, which writes the same place. Features hidden by `hideFeatures` stay hidden.                                                                                                                                                                                                                                                                                                                                                                                    |
| `getVisibleSubset`   | `(layerId) => Feature[] \| null`            | The features the last filter pass kept (panel filter or `setVisibleSubset`), so a table or a list shows what the map shows. `null`: the layer shows everything it holds, is unknown, or was written since the last pass. `[]`: the filter keeps nothing. Since 3.33.0.                                                                                                                                                                                                                                                                 |
| `readDeclared`       | `(layerId, options?) => Promise<Feature[]>` | The features of a layer the profile declares, loaded or not, without showing it. Reads a GeoJSON collection (data file, `data.dataUrl`, inline) with its `data.mapping` applied; the attribute join is not. Rejects with a `LayerNotReadableError` whose `reason` is `undeclared`, `plugin`, `ogcApi`, `vectorTiles`, `raster`, `offline` or `unavailable` (no reader registered yet). Bounded: 50 MB, 30 s (`options.timeoutMs` shortens it), `options.signal` aborts. The answer is kept five minutes for the layer's first display. |
| `hideFeatures`       | `(layerId, ids \| null) => void`            | Hides the listed features — matched on `properties.id` as a string, and on a vector-tile layer on the tile's own feature id too — without touching the store or the layer's filter (the panel's, or a visible subset, which share it): the layer shows what passes that filter and is not hidden. On a clustered layer, a hidden point still counts in its cluster's bubble. `null` or `[]` shows them again. For a feature being edited, whose copy is drawn elsewhere. Since 3.12.0.                                                 |

**Reactive paint & merge**

| Method            | Signature                      | Description                                                                                                                                                                                             |
| ----------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setFeatureState` | `(layerId, id, state) => void` | **Ephemeral** GPU-side state (sync badge, hover, selection). Requires `promoteId` on the source, and is **cleared by any source rebuild** (`setData`) — use `patchFeature` for state that must persist. |
| `mergeFeatures`   | `(layerId, features) => void`  | Upserts features, de-duplicated by id (offline replay).                                                                                                                                                 |

Every mutation of the store through these methods — `setData`, `clear`, `addFeature`, `removeFeature` (when it removed something), `updateFeatureId`, `mergeFeatures`, and `patchFeature` with `{ rerender: true }` — is announced once by `geoleaf:layer:updated` (`{ layerId }`, since 3.12.0). A silent `patchFeature` is not — it changes what is held without redrawing it —, nor are a visible subset and `hideFeatures`, which change what is drawn, not what is held. Since 3.15.0 a writer of a whole collection outside `GeoLeaf.Layers` is announced too, once per write: a real-time layer's ticks, an OGC layer's auto-refresh, a direct `GeoLeaf.GeoJSON.updateLayerData` — the open table and the active filter follow them.

**Example — add a point after boot**

```js
// `Layers` needs the layer to exist: defer to app:ready.
document.addEventListener("geoleaf:app:ready", () => {
    GeoLeaf.Layers.addFeature("hebergements", {
        type: "Feature",
        geometry: { type: "Point", coordinates: [2.3522, 48.8566] },
        properties: { id: "paris", title: "Paris", categoryId: "hotel" },
    });
});
```

**Migrating from `GeoLeaf.POI`**

| Removed (v2)                                                    | Use instead                                                                                    |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `POI.getAllPois()` / `getPoiById()` / `getDisplayedPoisCount()` | `Layers.getFeatures` / `getFeatureById` / `getFeatureCount`                                    |
| `POI.displayPois()` / `reload()`                                | `Layers.setData`                                                                               |
| `POI.addPoi()` / `add()`                                        | `Layers.addFeature`                                                                            |
| `POI.setFilteredDisplay()`                                      | `Layers.setVisibleSubset`                                                                      |
| `POI.updatePoiId()`                                             | `Layers.updateFeatureId`                                                                       |
| `POI.updatePoiSyncStatus()`                                     | `Layers.patchFeature` (persisted) **+** `setFeatureState` (live badge)                         |
| `POI.loadAndMergeStoredPois()`                                  | `Layers.mergeFeatures`                                                                         |
| `POI.getLayer()`                                                | **Removed** — it always returned `null`.                                                       |
| `POI.resolveCategoryDisplay()`                                  | `Taxonomy.resolvePoiIcon`                                                                      |
| `POI.init()` / `showPoiDetails()` / `openSidePanel()`           | **Removed** — rendering is configured per layer under `layers.<id>.capabilities.feature-info`. |

---

## Taxonomy — the point symbol

```js
GeoLeaf.Taxonomy.getLayerCategories("hebergements");
```

> **Global only — not an ESM named export.** `import { Taxonomy } from "@geoleaf/core"` does **not**
> work.

Since v3, the `taxonomy` capability owns **the symbol of the point, and nothing else**: the icon,
its colour, the marker disc (fill / stroke) and the colour of the category / sub-category pill
badges. The **colour of the geometry** (polygon fill, line stroke, and the business colour of
points) and the **size of the point** belong to the layer's `styleRules`.

Configured under `modules.taxonomy` (`config/plugins/taxonomy.json`). **Opt-out**: active unless
`modules.taxonomy.enabled: false` — and the gate is **total**: disabled, every reader below returns
empty, and map icons, disc, pills, legend icons and category filter options all switch off.

A layer receives a taxonomy only if it is **bound** to one: `modules.taxonomy.layers.<id>.use`.

| Method               | Signature                                                          | Description                                                                                                  |
| -------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `isEnabled`          | `() => boolean`                                                    | Whether the capability is active.                                                                            |
| `getIcons`           | `() => TaxonomyIconsConfig \| null`                                | The `modules.taxonomy.icons` block (`spriteUrl`, `symbolPrefix`, `defaultIcon`, `showOnMap`, `iconSize`).    |
| `getCategories`      | `(ref: string) => Record<string, TaxonomyCategory>`                | Categories of a **named** taxonomy (e.g. `"poi-cat"`).                                                       |
| `getLayerCategories` | `(layerId: string) => Record<string, TaxonomyCategory>`            | Categories bound to a **layer** — resolves `layers.<id>.use` for you. `{}` if unbound, unknown, or disabled. |
| `getBindings`        | `() => TaxonomyBinding[]`                                          | Every taxonomy in use, with the layers it serves and the columns it reads there.                             |
| `getFieldMappings`   | `(ref: string) => TaxonomyFieldMappings`                           | Declarative `field → value → categoryId` mapping (raw attributes, e.g. OSM `fclass`).                        |
| `resolvePoiIcon`     | `(feature) => ResolvedIcon`                                        | Resolves a feature's map icon.                                                                               |
| `getIconVariants`    | `() => TaxonomyIconVariant[]`                                      | The tinted icon variants to register as MapLibre images.                                                     |
| `resolveMarkerPaint` | `(layerId, existingPaint) => Record<string, unknown> \| null`      | Composes the disc paint; `null` when taxonomy overrides nothing.                                             |
| `resolveTitleIcon`   | `(layerId, feature, surface) => string \| null`                    | Icon next to the title in a `popup` / `tooltip` / `sidepanel`.                                               |
| `resolveBadgeStyle`  | `(layerId, feature, surface, field) => ResolvedBadgeStyle \| null` | Pill badge colours (needs `render.<surface>.colorBadges`).                                                   |
| `ensureSprite`       | `() => void`                                                       | Ensures the SVG sprite is fetched and injected.                                                              |

::: warning
**`resolvePoiIcon` and `resolveTitleIcon` are not interchangeable.** `resolvePoiIcon` returns a
**tinted MapLibre atlas id** (a raster image registered on the map); `resolveTitleIcon` returns a
**raw DOM id**, for `<use href="#…">` in an info surface. Swapping them renders nothing.
:::

**Prefer `getLayerCategories(layerId)` over `getCategories(ref)` whenever you start from a layer.**
`getCategories` expects the _name_ of a taxonomy, which only the `layers` binding table knows.
Reading that binding yourself means re-implementing the resolution — which is exactly what cost the
AddPOI form its category lists, empty on every profile and without a single message (fixed in
v3.0.0).

---

## UI — interface controls

```ts
import { UI } from "@geoleaf/core";
// or: GeoLeaf.UI (CDN/global)
```

UI manages controls, panels, content builder, and notification system.

### Panels

`GeoLeaf.UI.openPanel(id)` opens a panel — `"layers"`, `"legend"`, `"filters"`, or the id of a panel a
plugin declares — and answers `false` when there is none. It never toggles. `closePanel(id?)` closes
one, or all; `getOpenPanel()` names the open one. The interface decides where a panel stands: a side
pane, the bottom pane, or a sheet on a phone.

```js
if (GeoLeaf?.UI?.openPanel?.("layers")) console.info(GeoLeaf.UI.getOpenPanel?.());
```

### Tools of the map

`GeoLeaf.UI.registerMapTool(tool)` declares a tool under the identifier of its menu function: the
interface starts it from its button and draws its options in the panel beside the map, or in the sheet
of a phone. An option is a button, a title (`heading`), a text or an `element` of yours. One tool runs
at a time, and opening a panel in its place stops it:
`openMapTool(id)` stops the running one first, `closeMapTool(id?)` stops it, and `getOpenMapTool()`
names it. A tool whose `hasUnsavedInput()` returns `true` is not stopped without the user's agreement.

```js
GeoLeaf?.UI?.registerMapTool?.({
    id: "my-plugin.tool",
    start: (zone) => zone.show([{ text: "Click the map" }]),
    stop: () => console.info("stopped"),
});
```

### `setMenu(menu?)` — trying a menu

Draws another menu than the profile's, without saving anything; called with nothing, it gives the
profile's back. It returns `false` when the interface is not on the page. See
[Compose the menu](MENU_GUIDE.md).

### `listFunctions()` and `revealFunction(id)` — pointing at a button

Since 4.3.0, `GeoLeaf.UI.listFunctions()` gives what the interface draws, in the order of the screen:
`{ id, label, kind, place, tab? }`. `place` is `"main"`, `"tab"`, `"bottom"`, `"settings"`, or `"shell"`
for a button of the interface itself. Nothing moves.

`GeoLeaf.UI.getOpenPanels()` gives every panel shown, when several are open together; `getOpenPanel()` names one.

`GeoLeaf.UI.revealFunction(id)` brings one of them on screen: it opens the tab, the "More" list, the
settings or the bottom pane it is in. The promise gives its element and `release()`, which puts back what
was opened, or `null` when it cannot be shown. A list opened this way stays open while the focus is
elsewhere. Ask again rather than keep the element: a menu drawn again may replace it.

```js
const shown = await GeoLeaf?.UI?.revealFunction?.("core.layers");
shown?.element.focus();
shown?.release();
```

### `setPaneSize(size)` — the height of the sheet

On a phone, contents stand in a sheet. `GeoLeaf.UI.setPaneSize("peek" | "half" | "full")` sets its
height: its title alone, half the screen, or the whole of it. The promise it returns gives `false`
when no sheet is open, always the case on a wide screen.

```js
GeoLeaf?.UI?.setPaneSize?.("peek");
```

---

## ThemeSelector — the theme of the map

```ts
// GeoLeaf.ThemeSelector (global namespace)
await GeoLeaf.ThemeSelector.setTheme("nature");
await GeoLeaf.ThemeSelector.setTheme("nature", { keepView: true });
```

| Method            | Signature                                                                               | Description                                                                                                                                                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setTheme`        | `(themeId: string, options?: { keepView?: boolean; quiet?: boolean }) => Promise<void>` | Applies a theme; rejects when the selector is not initialised or the theme is unknown. A theme that declares a `view` frames the map on it; `keepView` leaves the camera where it is; `quiet` shows no message once it is applied |
| `getCurrentTheme` | `() => string \| null`                                                                  | The active theme id, or `null` before a theme is applied                                                                                                                                                                          |

A theme's `view` is declared in the profile (`themes[].view` — see the
[profile reference](PROFILE_JSON_REFERENCE.md)).

---

## Filter — the filter panel (singular)

```js
GeoLeaf.Filter.getActiveFilter();
```

::: warning
**`Filter` (singular) and `Filters` (plural) are two different things.** `Filter` is the in-core
filter **capability** — the panel your users actually interact with. `Filters` is a small legacy
helper namespace (see below). If you are looking for text, category or proximity filtering, it is
**`Filter`**.
:::

> **Global only — not an ESM named export.**

Configured under `modules.filter` (`config/plugins/filter.json`), **opt-out** (active unless
`modules.filter.enabled: false`). Field kinds: `taxonomy` / `tag` / `range` / `text` / `boolean` /
`proximity`.

| Method             | Signature                                 | Description                                                                                          |
| ------------------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `isEnabled`        | `() => boolean`                           | Whether the capability is active.                                                                    |
| `getConfig`        | `() => object`                            | The resolved `modules.filter` block.                                                                 |
| `getActiveFilter`  | `() => object`                            | The active filter state — **serialisable** (used by permalink).                                      |
| `applyFilter`      | `(state) => void`                         | Writes a state onto the panel's controls, then applies it.                                           |
| `applyNow`         | `() => void`                              | Applies the current panel state immediately.                                                         |
| `reset`            | `() => void`                              | Clears all filters.                                                                                  |
| `hasActiveFilters` | `() => boolean`                           | Whether any filter is currently narrowing the display.                                               |
| `proximity`        | `{ setRadius, toggle, pickWithKeyboard }` | Geographic proximity sub-controls; `pickWithKeyboard()` places the centre with the keyboard pointer. |

**The state `getActiveFilter()` returns** is `{ fields: [...] }`: one entry per constrained field,
`{ id, kind }` plus the payload of its kind (`text`, `values`, `range`, `bool`, `proximity`). A
`taxonomy` field carries:

- `values` — the checked categories, then the checked sub-categories, flat. The map is filtered on
  this list.
- `subValues` — only when at least one sub-category is checked: one `{ value, category }` per
  checked sub-category, in panel order, `category` being the category it is listed under. A
  sub-category id is unique only within its category, so the pair says which one was checked.
  Every `value` is also in `values` and nothing is deduplicated: the checked categories are
  `values` minus `subValues[].value`, counted with multiplicity.

```js
const { fields } = GeoLeaf.Filter.getActiveFilter();
// "NATURE" checked, which checks its two sub-categories:
// { id: "categories", kind: "taxonomy",
//   values: ["NATURE", "PARC", "LAC"],
//   subValues: [
//     { value: "PARC", category: "NATURE" },
//     { value: "LAC", category: "NATURE" },
//   ] }
```

`applyFilter(state)` takes the same shape back. It sets the panel's controls to `state` — a panel
field left out of it is cleared — and filters the map on `state` alone; the search around a point is not
touched. With `subValues`, a sub-category id listed under several categories is checked only under
those named; without it — a state saved by an earlier version, or a link written before 3.15.0 —
the panel is restored from `values` alone, as before.

A `range` field carries `range: { min?, max? }` — only the bounds the user moved. Its panel
control is one slider, the lower bound, unless the field declares `bounds: "both"` (since 3.15.0):
two sliders that cannot cross. `applyFilter()` may hand an upper bound to a field that offers one
slider: the map is filtered on it, and the slider shows the lower bound alone.

---

## Filters — removed in v3.1 (plural)

> **BREAKING (v3.1.0)** — the `Filters` namespace is **gone**, both as a named ESM export
> (`import { Filters } from "@geoleaf/core"`) and as a global (`GeoLeaf.Filters`).
>
> It held exactly one function, `filterRouteList(baseRoutes, filterState)`, and that function
> had no caller anywhere. What made it worth removing rather than keeping was not its size but
> its **name**: one letter from `GeoLeaf.Filter`, a different object with eight members and a
> permalink serialisation contract. The typed one was not on the ESM root entry; the untyped
> one was.
>
> **Migration.** There is no drop-in replacement, and none is needed:
>
> - for filtering the map, use the **`Filter`** capability above (`getActiveFilter()`,
>   `applyFilter(state)`) — unchanged;
> - for filtering a plain array in your own code, use `Array.prototype.filter`. That is all
>   `filterRouteList` ever did.
>
> Earlier removals from this namespace (v3.0.0, no consumer): `filterPoiList` and the six
> statistics helpers `getUniqueCategories`, `getUniqueSubCategories`, `getUniqueTags`,
> `countByCategory`, `countBySubCategory`, `getRatingStats`.

---

## Table — data table

::: info
The data table has been extracted from the core into the MIT plugin `@geoleaf-plugins/table`. See the plugin README for installation, configuration (`modules.table.*`), and migration.
:::

---

## Legend — legend panel

```ts
import { Legend } from "@geoleaf/core";
// or: GeoLeaf.Legend (CDN/global) — mounted at boot if `modules.legend` is enabled
```

Legend is lazy-loaded.

> **Note:** `GeoLeaf.Legend` and `GeoLeaf.LayerManager` are **independent modules** with separate implementations. `Legend` manages visual legend panels generated from layer style data. `LayerManager` manages GeoJSON layer loading and visibility controls.

| Method               | Signature                                                         | Description                                                                                                                                                                                                                                                                             |
| -------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init`               | `(mapInstance: any, options?: object) => boolean`                 | Initialise the module with a map instance                                                                                                                                                                                                                                               |
| `loadLayerLegend`    | `(layerId: string, styleId: string, layerConfig: object) => void` | Load and display the legend of a layer                                                                                                                                                                                                                                                  |
| `setLayerVisibility` | `(layerId: string, visible: boolean) => void`                     | Show / hide a layer from the legend                                                                                                                                                                                                                                                     |
| `setLayerMuted`      | `(layerId: string, isMuted: boolean) => void`                     | Keep a layer's block out of the legend while the layer draws nothing, its switch untouched                                                                                                                                                                                              |
| `getAllLayers`       | `() => Map<string, object>`                                       | Return every layer known to the legend                                                                                                                                                                                                                                                  |
| `hideLegend`         | `() => void`                                                      | Hide the legend panel                                                                                                                                                                                                                                                                   |
| `removeLegend`       | `() => void`                                                      | Remove the legend panel from the DOM                                                                                                                                                                                                                                                    |
| `isLegendVisible`    | `() => boolean`                                                   | Return the current visibility of the panel                                                                                                                                                                                                                                              |
| `toggleAccordion`    | `(layerId: string) => void`                                       | **Does not drive the accordion.** Notification hook the renderer calls **after** it has toggled the accordion itself; its body is empty. Calling it neither opens nor closes anything. Drive the accordion by clicking, or by toggling `gl-legend__accordion--collapsed` on the element |

---

## LayerManager — GeoJSON layers

```ts
import { LayerManager } from "@geoleaf/core";
// or: GeoLeaf.LayerManager (CDN/global) — posted at import
```

LayerManager manages GeoJSON layers loaded from profiles. It is the primary way
to work with GeoJSON data in GeoLeaf.

> **Note:** `GeoLeaf.GeoJSON` is public too — global-only, not a named ESM export: layer-level
> operations (`getLayerById`, `showLayer`, `setLayerStyle`…) and the URL of its worker, below.

### The GeoJSON worker URL

```js
GeoLeaf.GeoJSON.setWorkerUrl("/assets/geoleaf/geojson-worker.js?v=3f9a2c");
```

GeoJSON files are fetched and parsed off the main thread, in a Web Worker built from
`geojson-worker.js`. Its default URL is looked up once, when the bundle loads, in the page's
`<script src>` tags: the **last** one whose URL names a `geoleaf…js` file gives the directory,
without its query string; when none does, `geojson-worker.js` resolves against the **page**.

- **A `<script type="module">` whose `src` is `geoleaf.esm.js`** — the bundle's own directory, unless
  another such tag, from another directory, comes after it in the page (a plugin's
  `geoleaf-*.plugin.js`).
- **An inline `<script type="module">` that imports the bundle** — the form of every HTML recipe
  in [usage-cdn.md](usage-cdn.md) — adds no such tag: the default resolves against the page,
  unless the page loads a plugin by `<script src>` (`geoleaf-*.plugin.js`), whose directory is
  then used.
- **A bundler build** — the result depends on the scripts the bundler emits.

`setWorkerUrl` is how a host whose default does not reach the worker points at it at all — and
how a host that serves its files under a content token (`?v=…`) with a long cache lifetime keeps
a new release from running against a cached worker from the previous one.

| Call                 | Effect                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `setWorkerUrl(url)`  | The next worker is built from `url`, resolved by the browser against the page — same-origin |
| `setWorkerUrl(null)` | Back to the default                                                                         |
| any other value      | `TypeError`                                                                                 |

Call it once the bundle has loaded and before `GeoLeaf.boot()` to cover the first worker. A URL
set later applies to the next worker built: a running worker keeps its script until it is torn
down — after an idle delay, by `dispose()`, or by an error.

When a worker fails — its script did not load (a `404`), or it crashed — the loads in flight
none of whose chunks had arrived are replayed on the main thread; a load that had received chunks
is rejected. A script that did not load is logged as a worker error naming the
URL that worker was built from. Later loads go to the main thread for the rest of the session
only if the URL that failed is still the current one: a URL set after that worker was built is
tried at the next load, and any valid call to `setWorkerUrl` — a URL or `null` — clears an
earlier failure. _Since v3.7.0._

### Restyling and removing a layer

```js
const doc = { style: { fillColor: "#3388ff", fillOpacity: 0.4 }, styleRules: [] };
GeoLeaf.GeoJSON.setLayerStyle("parcels", { ...doc.style, styleRules: doc.styleRules });
GeoLeaf.GeoJSON.removeLayer("parcels");
```

`setLayerStyle` restyles a layer in place, without reloading its data. It takes a **flat** style —
the paint keys at the root, with the document's `styleRules` alongside — not a style document: a
whole document passed as is leaves its paint keys under `style`, where nothing reads them. It does
not resolve a `classes` block; the profile's style selector and themes compute its rules before
restyling, and a caller holding a graduated style must do the same. It returns `false` when the
layer is unknown (a warning is logged) or no map adapter can apply the style.

`removeLayer` hides the layer when it is visible, destroys its engine sources and sub-layers, and drops it from the
layer store. An unknown id logs a warning and does nothing. _Typed since v3.26.0._

---

## Baselayers — base tiles

```ts
import { Baselayers } from "@geoleaf/core";
// or: GeoLeaf.Baselayers (CDN/global)
```

Baselayers manages raster tile layers and vector tile layers (via MapLibre GL). Its members —
`setBaseLayer`, `refreshBasemap` and the others — are described in
[the Baselayers guide](baselayers/GeoLeaf_Baselayers_README.md).

---

## Helpers

```ts
import { Helpers } from "@geoleaf/core";
// or: GeoLeaf.Helpers (CDN/global)
```

---

## Validators

```ts
import { Validators } from "@geoleaf/core";
// or: GeoLeaf.Validators (CDN/global)
```

---

## API sub-modules

```ts
import {
    APIController,
    APIFactoryManager,
    APIInitializationManager,
    APIModuleManager,
    PluginRegistry,
    BootInfo,
    showBootInfo,
} from "@geoleaf/core";
```

### PluginRegistry

```ts
GeoLeaf.plugins.isLoaded("offline-ui"); // → boolean
GeoLeaf.plugins.getLoadedPlugins(); // → string[]
GeoLeaf.plugins.canActivate("editor"); // → boolean
GeoLeaf.plugins.register("name", metadata); // called by plugins
GeoLeaf.plugins.registerLazy("name", fn); // called by bundle-entry
GeoLeaf.plugins.registerLazyForAction("print", "print", ui); // before boot: a button for a plugin not loaded yet
```

### showBootInfo / BootInfo

```ts
import { showBootInfo, type BootInfoNamespace } from "@geoleaf/core";

// The namespace is the FIRST parameter and is NOT optional. Called without it, the function
// returns immediately (`if (!GeoLeaf) return;`): it does not warn, it does nothing.
// The cast is required: the global may be undefined, and its type has no index signature.
const ns = GeoLeaf as BootInfoNamespace;

showBootInfo(ns); // show the boot toast
showBootInfo(ns, { force: true, duration: 8000 }); // override `debug.showBootInfo`
```

::: warning
The type of the first parameter is exported: `BootInfoNamespace`. In practice this function is
called by the core boot sequence; a manual call is rarely useful.
:::

---

## Log

```ts
import { Log } from "@geoleaf/core";
// or: GeoLeaf.Log (CDN/global)

Log.info("message");
Log.warn("message");
Log.error("message", error);
```

A line is redacted **when it is written**, for the console as for the record
(`Log.getEntries()`): the user part of an address, a parameter or a path segment whose name says
secret, a `Cookie` or `Set-Cookie` value, `Bearer` and `Basic` credentials, JSON Web Tokens, JSON
members named like a secret, and e-mail addresses become `[redacted]`. A plain object or an array
that carries one of these, at any depth, reaches the console as a redacted copy; one that carries
none is handed over as it is. It is a net, not a proof — and it has one stated limit: a `Map`, a
class instance, a DOM node or an object holding a cycle reaches the console as it is, so a secret
held in it shows there. The record formats every value into text first, and redacts that text.

---

## Errors — typed error classes

```ts
import { Errors } from "@geoleaf/core";
// or: GeoLeaf.Errors (CDN/global)
```

Typed error classes (see [errors/GeoLeaf_Errors_README.md](errors/GeoLeaf_Errors_README.md)).

---

## CONSTANTS

```ts
import { CONSTANTS } from "@geoleaf/core";
// or: GeoLeaf.CONSTANTS (CDN/global)

CONSTANTS.DEFAULT_CENTER; // Default map center
CONSTANTS.DEFAULT_ZOOM; // Default zoom level
CONSTANTS.MAX_ZOOM_ON_FIT; // Zoom ceiling applied by fitBounds
// … see constants/GeoLeaf_Constants_README.md for full list
```

::: warning
**`CONSTANTS` carries no `VERSION`.** The object is `Object.freeze`d over keys covering map, POI,
route, GeoJSON and fullscreen. The library version is `GeoLeaf.version`.
:::

---

## Utils

```ts
import { Utils } from "@geoleaf/core";
// or: GeoLeaf.Utils (CDN/global)
```

Utility sub-modules registered on `GeoLeaf.Utils`:

| Sub-module                   | Description                                             |
| ---------------------------- | ------------------------------------------------------- |
| `DOMSecurity`                | Safe DOM manipulation                                   |
| `ErrorLogger`                | Error logging utilities                                 |
| `EventListenerManager`       | Managed event listeners                                 |
| `FetchHelper`                | Fetch with timeout, retries and a per-domain rate limit |
| `PerformanceProfiler`        | Timing/perf profiling                                   |
| `TimerManager`               | Managed timers/debounce                                 |
| `ObjectUtils` / `ScaleUtils` | Object & scale helpers                                  |

`DOMSecurity` is also mounted as `GeoLeaf.DOMSecurity`. Its icon factories build a node, never parse
a string: `getIcon(name, size?)` for a built-in one, `createSVGIcon(width, height, pathData, options?)`
for a single path, and `createShapesIcon(width, height, shapes, options?)` (core 3.33.0) for a list of
`[tag, attributes]` shapes, each with its own fill or stroke. Only drawing primitives and their
geometry and paint attributes are written; anything else in the list is skipped.

`Utils.dateFromNow(value, step?, now?)` (core 4.0.0) reads a date written from the present, such as
`now-P7D` or `now+PT6H`, on the start of its step in UTC. Any other date comes back as it is, and one that
starts with `now` without being readable gives `null`. `now` is the present by default.

::: warning
**`PerformanceProfiler.analyzeMemoryLeaks()` will normally answer `unavailable`, and that is the
honest answer.** Its only source of heap figures is `performance.memory`, which Chrome quantises
and then caches for the lifetime of the page (and which no other browser exposes at all), so the
samples it judges are usually identical to the byte. Rather than return a reassuring `normal`
computed from an input that never moved, the method reports `{ status: "unavailable", reason }` and
explains itself in `recommendation`. **Do not read `unavailable` as "no leak"** — it means the
browser gave nothing to judge. Timing marks, measures and the rest of `generateReport()` are
unaffected.
:::

---

## Config

```ts
import { Config } from "@geoleaf/core";
// or: GeoLeaf.Config (CDN/global)

Config.get("map"); // Get a config section
Config.get("ui"); // Get UI config
Config.set("key", value); // Set a config value
```

⚠️ **A value set before `boot()` is not final.** The boot loads the application configuration,
merged over it key by key, then the active profile. A modular profile **replaces** each
top-level section it carries (`ui` among them). `layers`, `themes` and `mapping` stay on the
profile, and the `modules` bag is merged module by module. To override a value
that the profile declares, set it in the `beforeBoot` hook, which runs after both loads and
before any module reads the configuration:

```ts
GeoLeaf.boot({
    beforeBoot: () => {
        GeoLeaf.Config?.set("ui.language", "en"); // the profile says "fr"
    },
});
```

### Per-module configuration (`modules.*`)

Plugin configuration is declared under a `modules.<id>` block in the profile (e.g. `modules.offline`, `modules.print`). It is the only form read: the former root keys (`storage`, `poiAddConfig`, `printConfig`, `measureConfig`, `editorConfig`) are ignored, without a warning.

```ts
// Reads modules.<id>.<key>, or returns the default value given
Config.getModuleConfig("offline", "cache.enableProfileCache", true);
// Dot-notation equivalent
Config.get("modules.offline.cache.enableProfileCache");
```

---

## Geocoding — address search

::: warning
**Extracted into a plugin.** Address search (geocoding) is no longer part of `@geoleaf/core` — it is provided by the MIT plugin **`@geoleaf-plugins/geocoding`** (public on npmjs.org). Configuration moves from the root key **`geocodingConfig`** to **`modules.geocoding.*`** (declared in `config/plugins/geocoding.json` through `Files.modules.geocoding`) — a **breaking** migration, with no shim. The `GeoLeaf.Geocoding` API, the `geoleaf:geocoding:result` event and the search control are provided by the plugin. See the plugin README (`packages/plugins/geocoding/README.md`).
:::

---

## Permalink — URL deep linking

```ts
import { Permalink } from "@geoleaf/core";
// or: GeoLeaf.Permalink (CDN/global)
```

Synchronises map state (center, zoom, active layers, filters) to the URL hash or query string.
On by default; the profile configures it under `modules.permalink` — for instance
`{ "modules": { "permalink": { "mode": "hash" } } }`, or `"enabled": false` to switch it off.

| Method             | Signature                                    | Description                                           |
| ------------------ | -------------------------------------------- | ----------------------------------------------------- |
| `init`             | `(config: PermalinkConfig) => void`          | Initialise with the `modules.permalink` config block  |
| `readAndStore`     | `() => void`                                 | Parse current URL and cache the state                 |
| `applyStoredState` | `(map: IMapAdapter) => void`                 | Restore the cached state to the map adapter           |
| `startSync`        | `(map: IMapAdapter) => void`                 | Begin continuous URL synchronisation on map move/zoom |
| `getState`         | `() => PermalinkState \| null`               | Return the last cached state (read-only)              |
| `buildUrl`         | `(state?: PermalinkState \| null) => string` | Serialise a state to a URL fragment/query string      |

```ts
// Typical lifecycle (handled automatically by the boot sequence):
Permalink.init(config.modules.permalink);
Permalink.readAndStore(); // before map creation
Permalink.applyStoredState(map); // after map + modules are ready
Permalink.startSync(map); // begin sync
```

**The filter in a link — one parameter per field** (since 3.15.0). Each constrained field of the
filter panel is written under its own parameter, named by the field's id in
`modules.filter.fields`:

| Field kind | Parameter and value                                                                    |
| ---------- | -------------------------------------------------------------------------------------- |
| `text`     | `gl_f.<id>=<query>`                                                                    |
| `tag`      | `gl_f.<id>=a,b,c`                                                                      |
| `range`    | `gl_f.<id>=<min>..<max>` — an open bound is left empty: `100..`, `..500`               |
| `taxonomy` | `gl_f.<id>=a,b,c`, and its checked sub-categories under `gl_f.<id>.sub=category/sub,…` |

`boolean` and `proximity` fields are not carried. In `getState()` these parameters are
`fieldFilters`, a map of field id to the value as written.

A link written before 3.15.0 ranged the filter by kind — `gl_filter`, `gl_cats`, `gl_tags`,
`gl_rating` — so two fields of the same kind shared one slot, and a range kept its lower bound.
**Those links are still restored**, as they were; the application no longer writes them, and a
link restored from them is rewritten per field at the next change. A link carrying both is read
per field. Beyond 200 characters a link switches to the compact form (`gl=…`), as before.

> **Security:** `lat`, `lng`, `zoom` are validated via `validateNumber()` / `validateCoordinates()`. Layer IDs are string-filtered (max 100 entries). Filter text is truncated to 200 chars. Per-field entries are capped in number and length, a range must read as a finite interval, and an entry is applied only to a field whose kind the `fields` whitelist lets through.

---

## Notifications — toast notifications

```ts
import { Notifications } from "@geoleaf/core";
// or: GeoLeaf.Notifications (CDN/global) — or shortcut: GeoLeaf.notify(msg, type)
```

Displays non-blocking toast messages. Queued automatically when the DOM is not yet ready.

`Toast` below is `HTMLElement | null | undefined` — the toast element, `null` when the queue rejected the notification, `undefined` when the renderer is not initialised.

| Method      | Signature                          | Description                                                    |
| ----------- | ---------------------------------- | -------------------------------------------------------------- |
| `notify`    | `(msg, typeOrOpts?, ms?) => Toast` | Display a toast (generic)                                      |
| `show`      | `(msg, typeOrOpts?, ms?) => Toast` | Alias of `notify`                                              |
| `success`   | `(msg, msOrOpts?) => Toast`        | Green success toast                                            |
| `error`     | `(msg, msOrOpts?) => Toast`        | Red error toast, stays until closed unless a duration is given |
| `warning`   | `(msg, msOrOpts?) => Toast`        | Yellow warning toast                                           |
| `info`      | `(msg, msOrOpts?) => Toast`        | Blue informational toast                                       |
| `dismiss`   | `(toastEl: HTMLElement) => void`   | Dismiss a specific toast                                       |
| `clearAll`  | `() => void`                       | Remove all toasts and clear the queue                          |
| `getStatus` | `() => NotifyStatus`               | Return current system state (activeToasts, queued)             |

The second argument is **either** a duration in milliseconds **or** an options object — never both. The third argument only applies to `notify` / `show`, and only when the second one is a type string.

```ts
Notifications.success("Data loaded");
Notifications.error("Loading failed", { persistent: true, dismissible: true });
Notifications.notify("Info", "info", 8000); // positional: type + duration (ms)
Notifications.notify("Info", { type: "info", duration: 8000 }); // or an options object

// Keep the handle to dismiss a persistent toast yourself
const toast = Notifications.info("Import in progress…", { persistent: true });
if (toast) Notifications.dismiss(toast);
```

---

## Popup — popup action buttons

Action buttons (field renderer `type: "action"` in `popup.fields[]`, rendered by the in-core `feature-info` capability on the popup **and** the side panel) dispatch the `geoleaf:popup:action` DOM event on click. Listen via `GeoLeaf.Events.on("geoleaf:popup:action", …)` (see `EVENTS_API.md`). There is no handler-registry facade — the core stays backend-agnostic and `actionId` semantics are entirely the host's.

Since 14/08/2026 the payload is **no longer JSON-only**: alongside the data fields it carries `button` (the clicked node), `setBusy(busy)` and `close()`. `JSON.stringify(e.detail)` therefore throws — copy the fields you need. And `properties` is **empty unless the button declares `payloadFields`**; both points are detailed in `EVENTS_API.md`.

```ts
// Example — open a host form when a popup action button is clicked
GeoLeaf.Events.on("geoleaf:popup:action", async (e) => {
    const { actionId, layerId, featureId, properties } = e.detail;
    if (actionId !== "host:open-form") return;
    await fetch("/api/poi/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: featureId, layerId }),
    });
});
```

> **Security:** `actionId` is validated (token `^[A-Za-z0-9:_-]{1,64}$`) at render and dispatch; labels are HTML-escaped. Buttons render as `<button type="button" data-action-id>` (no inline `onclick`).

---

## PWA — install prompt

```ts
import { PWA } from "@geoleaf/core";
// or: GeoLeaf.PWA (CDN/global)
```

Manages the Progressive Web App install banner (iOS) and install prompt (Chrome/Android) —
activated automatically by the boot sequence when `modules.pwa.installPrompt.enabled: true` in
the profile —
and the application's updates: whether a new version waits, and the gesture that applies it.

| Method            | Signature                     | Description                                                                          |
| ----------------- | ----------------------------- | ------------------------------------------------------------------------------------ |
| `init`            | `(config: PWAConfig) => void` | Initialise PWA features (called by boot — opt-in only)                               |
| `isInstallable`   | `() => boolean`               | `true` when the app can still be installed on this device — see below                |
| `promptInstall`   | `() => void`                  | Opens the install prompt of the browser, or the instructions on iOS                  |
| `isUpdateWaiting` | `() => boolean`               | `true` when a newer version is installed and this page has not been reloaded onto it |
| `applyUpdate`     | `() => boolean`               | Applies the waiting version — **the page reloads**. `false` when nothing was waiting |

### `isInstallable()`

Use it to render **your own** install button instead of the built-in banner:

```ts
if (GeoLeaf.PWA.isInstallable()) {
    myInstallButton.hidden = false;
}
```

It mirrors the platform split of the banner:

- **iOS Safari** — `true` when running on iOS and not already installed. iOS never fires
  `beforeinstallprompt`, so this is the only signal available there.
- **Android / Chrome / Edge** — `true` once the browser has offered a deferred install prompt.

::: warning
On Android this answers **"a prompt is available"**, not "this browser could install the app". The
deferred prompt is only captured when `installPrompt.enabled` is `true` — with the banner disabled,
it returns `false` even on an installable Chrome. iOS is unaffected.
:::

### `isUpdateWaiting()` and `applyUpdate()`

A new version of the application does not take over a page that is in use: its service worker
installs, then **waits**, and `geoleaf:sw:update-waiting` is emitted on `document`. It takes
over when `applyUpdate()` is called, or once every tab of the application has been closed.

```ts
const offerReload = () => {
    myReloadButton.hidden = false;
};
// Emitted once per waiting version — possibly before this listener exists — and once more
// when an applied update took the page too late to reload it.
document.addEventListener("geoleaf:sw:update-waiting", offerReload);
if (GeoLeaf.PWA.isUpdateWaiting()) offerReload();

myReloadButton.addEventListener("click", () => GeoLeaf.PWA.applyUpdate());
```

- `isUpdateWaiting()` is `false` at a first install, when `modules.pwa.enabled` is not `true`,
  and until the service worker has been registered — at idle, up to three seconds after the
  boot. It stays `true` in a tab whose update was applied from **another** tab: the worker
  changed under that page, which still runs the previous version's code.
- `applyUpdate()` returns `true` when an update is being applied: the new worker takes over,
  then the page reloads — once, and not instantly: the browser waits for the previous worker to
  finish the requests it is serving. Call it from a user gesture — what the page holds in memory
  is lost. It returns `false`, and does nothing, when nothing was waiting.
- A call made within three seconds of the announcement is held back until then (core 3.20.5):
  passed on while the page still boots, the browser may leave the new worker waiting for
  minutes. If the new worker takes the page more than ten seconds after the gesture was passed
  on, the page is **not** reloaded under its user: `geoleaf:sw:update-waiting` is emitted again,
  `isUpdateWaiting()` stays `true`, and the next `applyUpdate()` reloads at once. A button
  disabled after the first gesture should be enabled again on that event.
- `@geoleaf-plugins/offline-ui` asks the question for you, with a « Reload » banner. Without
  that plugin, nothing asks: the new version waits until the tabs are closed.
- `geoleaf:sw:updated` says something else — a worker **activated** — and also fires at a first
  install.

See [PWA — When a new version is deployed](./pwa.md#when-a-new-version-is-deployed).

```ts
// Opt-in, in the profile:
// { "modules": { "pwa": { "installPrompt": { "enabled": true } } } }

// Manual check (advanced):
GeoLeaf.PWA.init({ installPrompt: { enabled: true } });
```

> **Note:** PWA features are opt-in. Without `installPrompt.enabled: true`, `GeoLeaf.PWA.init()`
> is a no-op.
>
> ⚠️ The capability's own boot gate (`modules.pwa.enabled`) is **not** a no-op when closed: it
> unregisters GeoLeaf's service worker, so that a returning visitor really gets "no SW". It
> unregisters **only** `sw-core.js` — a service worker your own application registered is never
> touched, at boot or at teardown.

---

## Labels — layer labels

```js
GeoLeaf.Labels.syncLayerControl("hebergements");
```

`GeoLeaf.Labels` drives the text labels a layer paints, and the 🏷️ control that the layer
manager shows for it. Gated by `modules.labels`.

| Method             | Signature              | Description                                                                               |
| ------------------ | ---------------------- | ----------------------------------------------------------------------------------------- |
| `isEnabled`        | `() => boolean`        | `true` unless `modules.labels.enabled` is `false`.                                        |
| `getConfig`        | `() => object`         | The resolved `modules.labels` block, merged over the defaults.                            |
| `areLabelsEnabled` | `(layerId) => boolean` | `true` when this layer is currently showing its labels.                                   |
| `toggleLabels`     | `(layerId) => boolean` | Flips the labels of one layer; returns the new state (`false` if the style forbids them). |
| `refreshLabels`    | `(layerId) => void`    | Re-renders the labels themselves after their source or style changed.                     |
| `syncLayerControl` | `(layerId) => void`    | Repaints the layer row's 🏷️ **control** so it agrees with the layer. See below.           |

**When to call `syncLayerControl`**

The rest of this facade drives the label _state_; `syncLayerControl` drives the _control_ that
displays it. The two part company whenever a host changes a layer's visibility or style through
its own path rather than through this facade: the state is right, and the button still shows what
was true before. Calling it puts the button back in agreement with the layer. It is idempotent,
synchronous, and a no-op on a layer with no row on screen.

`refreshLabels` is not a substitute — it re-renders the labels on the map, never the toggle.

## MapAccess — keyboard access to the map

```js
const origin = await GeoLeaf.MapAccess?.pickPoint({ prompt: "Starting point" });
if (origin) startFrom(origin.lng, origin.lat);
```

`GeoLeaf.MapAccess` gives a keyboard or screen-reader user what a pointer user gets by looking at
the map and clicking it. Active by default; gated by `modules.map-access` (turning it off removes
keyboard access to the map).

| Method              | Signature                                                                      | Description                                                                                     |
| ------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `isEnabled`         | `() => boolean`                                                                | `true` unless `modules.map-access.enabled` is `false`.                                          |
| `getConfig`         | `() => object`                                                                 | The resolved `modules.map-access` block (`enabled`, `maxListed`, `panStepPx`).                  |
| `openFeature`       | `(layerId, featureId, { returnFocusTo? }) => boolean`                          | Opens an entity's info surface as a click would; the focus returns to `returnFocusTo` on close. |
| `openList`          | `() => boolean`                                                                | Opens the list of the entities drawn in the view — what the function of the menu does.          |
| `closeList`         | `() => void`                                                                   | Closes that list.                                                                               |
| `pickPoint`         | `({ prompt?, returnFocusTo? }) => Promise<{lng, lat} \| null>`                 | Asks for one point: crosshair, arrows, `+`/`-`, typed coordinates or an address, Enter, Escape. |
| `pickExtent`        | `({ prompt?, returnFocusTo? }) => Promise<bounds \| null>`                     | Asks for an extent: "the current view" first, or two corners.                                   |
| `startPointSession` | `({ onPoint, onUndo?, onFinish?, onCancel?, … }) => Promise<{ points, stop }>` | Asks for a run of points; Backspace undoes the last one.                                        |

**One pointer for every tool.** The three `pick*` members open the same keyboard pointer, so a
keyboard user learns one set of keys for printing, editing, measuring or any host tool. A click on
the map still designates the clicked point; layer clicks and hover popups stand aside while it runs.
Without a map, `pickPoint` and `pickExtent` resolve `null`.

**Typed positions are `latitude, longitude`** — the order every consumer tool prints. The same
reader is published as `@geoleaf/core/capabilities/map-access/coordinate-parser.js`
(`parseCoordinates(text)` → `{ ok: true, lngLat }` or `{ ok: false, reason }`).

## Join — the report of an attribute join

```js
GeoLeaf.Events.on("geoleaf:join:report", (e) => {
    if (e.detail.status !== "complete") console.warn(e.detail.featuresWithoutRow);
});
const report = GeoLeaf.Join?.getReport("unemployment");
```

A layer whose definition carries a `join` block receives, on each feature, the fields of the
matching row of a table without geometry — the block is documented in the integrator guide. Each
join produces a report: emitted as `geoleaf:join:report`, logged (warn level unless `complete`),
and kept per layer. The join itself runs in a capability loaded the first time a layer declares a
`join`; the facade is mounted by the full bundle, with no gate.

| Method      | Signature                                                     | Description                                                                                                                                                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getReport` | `(layerId) => JoinReport \| null`                             | A copy of the layer's last report; `null` when the layer has not been joined (yet).                                                                                                                                                                                                                            |
| `classify`  | `(values, { method, count }) => Promise<ClassBreaks \| null>` | Class bounds of a list of values, as a style's `classes` block computes them: `quantile`, `jenks` (natural breaks) or `equal`, 2 to 9 classes. `null` when no value is a number; rejects a `RangeError` on an unknown method or a count out of range. Loads the graduated-styles chunk, never the join engine. |

`JoinReport.status` is `complete`, `partial`, `empty` (no feature joined — usually keys of another
form or vintage) or `table-unavailable`, with a `cause`: `url`, `network`, `http-status`, `format`,
`missing-columns` or `limit`. The counts cover both sides — features without a row, rows without
a feature, duplicate keys refused, cells that could not be converted —, with up to 20 sample keys
per list; the counts themselves are exact. When the layer's `join` declares a correspondence table
(`recode`), the report carries a `recode` block: `status` (`applied`, or `unavailable` with a
`cause` — the join then went on without rewriting any key), `rowsRead`, `recoded`, `notInTable`,
`refused` (splits, chains and cycles of the table, never applied) and `sharedRows` (features that
received a row several distinct original codes reached — the former parts of a merged
territory).

A style may declare `classes` (field, method, count, colors) instead of `styleRules`: the bounds
are computed on the layer's loaded features, then drawn and shown in the legend as ordinary rules,
with a "no data" class first in the drawing and last in the legend. `ClassBreaks.breaks` holds
one bound more than there are classes; `merged` is `true` when the values had fewer distinct
numbers than the classes asked for — one class per value then.

```js
const result = await GeoLeaf.Join?.classify([1, 2, 3, 10, 11, 12], { method: "jenks", count: 2 });
result?.breaks; // → [1, 3, 12]
```

## Composing a lighter bundle

> **REMOVED in v3** — `GeoLeaf._loadModule()` and `GeoLeaf._loadAllSecondaryModules()` no
> longer exist, and nothing replaces them. The `lite` build is gone too. Delete the calls.

Every in-core capability ships in `geoleaf.esm.js`. A config flag (`modules.<id>.enabled`) turns
one _off_; only a build-time choice takes its code _out of the file_. To do that, compose your own
entry from the capability installers you need — see
[COOKBOOK Recipe 8](COOKBOOK.md#recipe-8--shipping-less-than-the-whole-library) and the tested
recipe in `examples/minimal/entry.ts`.

---

## Global namespace (window.GeoLeaf.\*)

After loading `dist/geoleaf.esm.js` via CDN (`<script type="module">`), properties are available on
`window.GeoLeaf` in **two waves**.

**1. Kernel facades — posted at import, before `GeoLeaf.boot()`**

A script or plugin loaded before `boot()` can already call them. _(This restored a behaviour that an
internal v2.x refactor had silently removed: the surface available at import went back from 64 to
**88** keys in v3.)_

| Property                                 | Description                                                                                                                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GeoLeaf.boot()` · `GeoLeaf.mount()`     | Start the application — `mount()` returns the handle that unmounts it: see [The application lifecycle](#the-application-lifecycle--geoleafmount-and-geoleafboot)             |
| `GeoLeaf.Core`                           | Map lifecycle                                                                                                                                                                |
| `GeoLeaf.Layers`                         | Feature data — see [Layers](#layers--feature-data)                                                                                                                           |
| `GeoLeaf.UI`                             | UI controls                                                                                                                                                                  |
| `GeoLeaf.LayerManager`                   | Layer management                                                                                                                                                             |
| `GeoLeaf.Baselayers`                     | Base tile layers                                                                                                                                                             |
| `GeoLeaf.Helpers` · `GeoLeaf.Validators` | Helpers, input validators                                                                                                                                                    |
| `GeoLeaf.Events`                         | DOM event bus (`on()` returns its unsubscribe)                                                                                                                               |
| `GeoLeaf.Storage`                        | Offline storage and the write queue — inert until `modules.offline` loads the engine: see [Offline write cycle](OFFLINE_WRITE_CYCLE.md)                                      |
| `GeoLeaf.Sync`                           | Seams of the offline write path: replay handler, steps before a drain, session reader, and the origins the page writes to — see [Sync](#sync--where-captures-may-be-written) |
| `GeoLeaf.I18n`                           | `registerLang` / `registerDict` / `loadLang` / `getLabel` / `getActiveLang` / `t`                                                                                            |
| `GeoLeaf.Utils` · `GeoLeaf.CONSTANTS`    | Utilities, constants                                                                                                                                                         |
| `GeoLeaf.Log` · `GeoLeaf.Errors`         | Logging, typed error classes                                                                                                                                                 |
| `GeoLeaf.Security`                       | XSS protection                                                                                                                                                               |
| `GeoLeaf.Config`                         | Config access                                                                                                                                                                |
| `GeoLeaf.Introspection`                  | Capability schemas, and their activation verdict                                                                                                                             |
| `GeoLeaf.plugins`                        | Plugin registry                                                                                                                                                              |
| `GeoLeaf.notify()`                       | Notification primitive (buffered)                                                                                                                                            |
| `GeoLeaf._version`                       | Version string                                                                                                                                                               |

**2. Capability facades — mounted at boot, gated by configuration**

Each is posted by its capability's installer and **only if its gate is open** (`modules.<id>.enabled`).
Most are opt-out (active unless set to `false`); check the individual section.

| Property                | Gate                      | Description                                                          |
| ----------------------- | ------------------------- | -------------------------------------------------------------------- |
| `GeoLeaf.Taxonomy`      | `modules.taxonomy`        | [The point symbol](#taxonomy--the-point-symbol)                      |
| `GeoLeaf.Filter`        | `modules.filter`          | [Filter panel](#filter--the-filter-panel-singular)                   |
| `GeoLeaf.Cluster`       | `modules.cluster`         | Point clustering (read-only)                                         |
| `GeoLeaf.FeatureInfo`   | `modules.feature-info`    | Popup, tooltip and side panel of a feature                           |
| `GeoLeaf.Legend`        | `modules.legend`          | Legend panel                                                         |
| `GeoLeaf.Permalink`     | `modules.permalink`       | URL deep linking                                                     |
| `GeoLeaf.Share`         | `modules.permalink.share` | Share dialog                                                         |
| `GeoLeaf.Notifications` | `modules.toast-renderer`  | Rich toast surface                                                   |
| `GeoLeaf.PWA`           | `modules.pwa`             | PWA install prompt                                                   |
| `GeoLeaf.Labels`        | `modules.labels`          | [Layer labels](#labels--layer-labels)                                |
| `GeoLeaf.MapAccess`     | `modules.map-access`      | [Keyboard access to the map](#mapaccess--keyboard-access-to-the-map) |
| `GeoLeaf.Join`          | — (none)                  | [Join reports](#join--the-report-of-an-attribute-join)               |

**3. Plugin namespaces — after their script has loaded**

`GeoLeaf.Editor`, `GeoLeaf.Table`, `GeoLeaf.Geocoding`, `GeoLeaf.Measure`,
`GeoLeaf.Print`… — load the plugin script **after** `geoleaf.esm.js` and
**before** `GeoLeaf.boot()`.

> `GeoLeaf._loadModule` / `GeoLeaf._loadAllSecondaryModules` were **removed in v3** — see
> [Composing a lighter bundle](#composing-a-lighter-bundle).

> **TypeDoc (generated):** Run `npm run docs:api` in `packages/core` to generate
> complete API documentation from TSDoc comments into `docs/api/`.

---

## Sync — where captures may be written

`GeoLeaf.Sync` holds the seams of the offline write path. One of them is the host's alone:

| Member                      | Signature                                      | Description                                                                     |
| --------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------- |
| `Sync.setWriteOrigins`      | `(origins: readonly string[] \| null) => void` | Lists the origins this page may send its captures to; `null` removes the list   |
| `Sync.isWriteOriginAllowed` | `(address: string) => boolean`                 | Whether the page may send something to this address, by that list (core 3.33.0) |

A layer's write address (`write.endpoint`) comes from the profile, and a profile is data — it may
be a third party's. The host knows which servers its page writes to, and says it in code; a profile
cannot set or widen the list.

- **No list** (the default): every origin a profile names is written to, and the first write that
  leaves the page's own origin is said once in the log, per origin.
- **A list, even empty**: a layer whose write address is on an origin outside it is not writable —
  its captures are kept on the device and set aside, never sent. The page's own origin is always
  accepted.
- **What a plugin sends follows the same list** (core 3.33.0), when the origin is outside it: the
  photo the editor uploads to a field's `uploadEndpoint` is kept on the device, a direct write to
  its `api.baseUrl` is refused, the print does not call its `serverEndpoint`, and the position
  sharing sends nothing to its `endpoint`. A plugin of your own asks `isWriteOriginAllowed(address)` first.
- The list is replaced as a whole. Each entry is reduced to its origin; an entry that is not an
  absolute `http(s)` address is dropped with a warning.

```js
GeoLeaf.Sync.setWriteOrigins(["https://api.example.org"]);
```

Whatever the list, a `write.endpoint` that carries a query (`?`) or a fragment (`#`) is refused:
see [Offline write cycle](OFFLINE_WRITE_CYCLE.md).

---

## Storage — what erases what

`GeoLeaf.Storage` is inert until `modules.offline` loads the engine — `forgetDevice()`, below,
is the one member that works without it. Its write queue is the
[offline write cycle](OFFLINE_WRITE_CYCLE.md); what a device keeps, and how a session ends, is §8
of [SECURITY](SECURITY.md). Three of its methods **erase** one thing each:

| Method                                             | Erases                                                                                                                                                                                                                                                        | Leaves alone                                                   | Resolves with                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------- |
| `Storage.clearAll()`                               | Every profile prepared for offline use — its cached files, and the cached basemap tiles — plus the engine's `preferences` and `metadata` stores. Emits `geoleaf:storage:cleared`                                                                              | Entities, edits waiting to be sent, photos, archived conflicts | Nothing. Rejects if the database transaction fails        |
| `Storage.clearConflicts(layerId?)`                 | The active profile's archived conflicts, of one layer or of every layer when `layerId` is omitted — every profile's with `{ allProfiles: true }`. Nothing else ever purges that store                                                                         | Everything else                                                | `true` once purged, `false` when the engine is not loaded |
| `Storage.discardQuarantined(id, confirmedLocalId)` | ONE entry set aside, or one held for another person's session (`heldForOwner`), on explicit confirmation: `confirmedLocalId` must be that entry's `localId`, read from `Storage.DB.listPendingEdits()`. Its local record then returns to the server's version | Every other entry                                              | `{ ok }`, with the motive of a refusal                    |

An edit otherwise leaves the device only when the server accepts it. Nothing is evicted to make
room.

### Before a capture — `Storage.getWriteAddressRefusal()`

`(layerId: string) => "unreadable" | "query" | "fragment" | "origin" | null` (core 3.33.0) — why the
address a layer declares for its writes is refused. A capture on such a layer is kept, then set
aside: asked when the layer is chosen, the answer lets a form say it before anything is entered.
`null` when the address is sound, and also when there is nothing to judge: no write address,
`write.enabled` not `true`, a layer the profile does not know, or the engine not loaded.

### Forgetting the device — `Storage.forgetDevice()`

For a device handed to someone else. Unlike the three methods above, it works **without the
offline engine**, and it erases across everything GeoLeaf keeps (since 3.32.0):

| Member                       | Signature                                                                | Description                                                                     |
| ---------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `Storage.forgetDevice`       | `(options?: { discardUnsent?: boolean }) => Promise<ForgetDeviceReport>` | Erases what GeoLeaf keeps on this device; refuses while captures or photos wait |
| `Storage.registerForgetStep` | `(id: string, step: (() => unknown) \| null) => void`                    | A plugin's own part of the erasure; `null` removes the step                     |

- **Erased**, in this order: what each plugin registered a step for; every store of the offline
  database (entities, write queue, conflicts, local images, metadata, preferences); the service
  worker's caches of tiles, profile resources, images and run-time responses; the core's own
  `localStorage` and `sessionStorage` keys (theme, profile, palette, language, dismissed install
  prompts); the log's record.
- **Kept**: the cache of the application's own files — those its build listed, nothing else — and
  the worker's registration, so the page still opens off-network; whatever the host page stored itself; the data of a plugin that registered no
  step.
- 🛑 **It refuses while captures or photos wait.** A queued capture no server has exists nowhere
  else, nor does a photo whose upload failed after its capture left: by default nothing is erased
  and the report says `forgotten: false`, with their counts in `unsent` and `unsentImages` (`null`
  when they cannot be read). `{ discardUnsent: true }` erases them too. ⚠️ A photo taken on a field
  that declares no upload endpoint is never uploaded: it counts as unsent, always. A photo that no
  entity, no queued capture and no interrupted entry holds any more does not count, and is erased.
- The report is `{ forgotten, unsent, unsentImages, erased, failed }`: `erased` names the parts
  done (`plugin:<id>`, `database`, `caches`, `preferences`, `log`), `failed` the parts that threw,
  each with its `reason`. A part that fails does not stop the others, and the call never throws.
- A plugin that kept something in an earlier page and is not loaded in this one is loaded for its
  step — its step was recorded, or its database (`geoleaf-<plugin id>`) is on the device. One that
  cannot be loaded, or that registers no step, is in `failed`.
- The database is emptied, not deleted: the page keeps working. Views already drawn still show
  what they loaded — reload before handing the device over.

```js
const report = await GeoLeaf.Storage.forgetDevice();
if (!report.forgotten) {
    const count = (n) => n ?? "unknown";
    console.warn(
        `${count(report.unsent)} capture(s), ${count(report.unsentImages)} photo(s) not sent yet — nothing erased`
    );
}
```

Plugins that register a step: `connector` (ends the session it holds, and erases those kept for
other APIs), `studio` (erases its draft and its files), `position-share` (stops
the emitter, erases its identifier), `measure` (erases the saved measures), `editor` (erases the
drafts of open forms), `elevation-profile` (erases the elevations it keeps on the device) and
`guided-tour` (erases the answer to its question and the chapters seen). A
plugin of your own registers its step at its evaluation — and lets it throw when the erasure fails,
or the report would say it is done:

```js
GeoLeaf.Storage.registerForgetStep("my-plugin", () => {
    localStorage.removeItem("my-plugin.draft");
});
```

## TypeScript types

`@geoleaf/core` ships TypeScript declarations. The canonical types entry point is:

```ts
// tsconfig.json path (built declarations)
"types": ["@geoleaf/core"]
// Resolves to: node_modules/@geoleaf/core/dist/types/bundle-esm-entry.d.ts
```

::: tip
**The package exports the types of its contracts.** See [Extension contracts](#extension-contracts-typescript)
for the list and the per-contract subpaths. If you previously re-declared these interfaces in your
own project, delete those declarations — that duplication is exactly what publishing the contracts
was meant to end.
:::

The generated declarations ship in **`dist/types/bundle-esm-entry.d.ts`** (resolved by
`package.json#types`). Types that remain internal — `LayerConfig`, `ThemeConfig` and the rest of
the source's type surface — are **not** part of the public API: do not import them by path, it is
not a supported entry point. The rule is simple: **if it is not re-exported from `@geoleaf/core`,
from a `./contracts/*` subpath or from `./schemas`, it is not public.**

Since 3.15.0 the default export is typed: `import GeoLeaf from "@geoleaf/core"` hands over the
namespace under its ambient type, where it was `unknown` — the import compiled and its first
dereference did not. The members of that type are optional, as they are on the global `GeoLeaf`:
a façade exists once its module is mounted. `ensureGeoLeaf()` is exported too, for a module that
mounts a member on the namespace:

```ts
import GeoLeaf, { ensureGeoLeaf } from "@geoleaf/core";

GeoLeaf.Events?.on("geoleaf:map:ready", () => console.info("map ready"));
const loaded = ensureGeoLeaf().plugins?.isLoaded?.("table") ?? false;
```

A plugin's namespace — `GeoLeaf.Table`, `GeoLeaf.Editor`… — is declared by the core and typed by
the plugin: its declarations add one member to the `GeoLeafPluginApis` interface, and the
namespace takes that type for whoever installs the plugin. A namespace no installed plugin
registered stays `unknown`: reachable, not callable.

The ambient `GeoLeaf` namespace types each façade member by member. Since 3.15.0
`GeoLeaf.Storage` carries no index signature: every member is named, and a name the façade does
not carry is a compile error instead of an `unknown`. Since 3.33.0 the same holds for every other
façade: a misspelled member is reported at compile time.

`GeoLeaf.Storage.DB` names the engine's relays, among them `listPendingEdits`, the layer cache
(`getLayer`, `cacheLayer`, `removeLayer`, `getLayersByProfile`), `getStorageStats`, and the image
store (`storeImageLocally`, `getLocalImage`, `getPendingImages`, `updateImageUploadStatus`,
`bindLocalImage`, `cleanUploadedImages`). Each is typed from the engine itself, so an argument
it does not take is a compile error: `updateImageUploadStatus(id, status)` takes an object,
`{ uploaded, url? }`, and `cacheLayer(id, data, profileId)` takes `null` for a layer that belongs
to no profile.

_(There is no hand-written `index.d.ts` anywhere — the declarations are generated at build time:
`dist/types/` from the source, `dist/schemas/` from the profile JSON Schemas. Those two generated
trees are the only contract.)_
