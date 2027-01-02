---
title: "GeoLeaf-JS — Architecture Guide"
description: "How GeoLeaf is built: boot sequence, map adapter over MapLibre GL JS, in-core capabilities, interface and menu, plugin registry."
---

# GeoLeaf-JS — Architecture Guide

**Package:** `@geoleaf/core`

**Applies to:** `@geoleaf/core` v4.x
**Target:** Browser (ESM), TypeScript strict

---

## Table of contents

1. [Overview](#overview)
2. [Boot sequence B1→B11](#boot-sequence-b1b11)
3. [Bundle formats](#bundle-formats)
4. [Map adapter — IMapAdapter](#map-adapter--imapadapter)
5. [The interface and its menu](#the-interface-and-its-menu)
6. [Built-in vs optional modules](#built-in-vs-optional-modules)
7. [Composing a smaller bundle](#composing-a-smaller-bundle)
8. [Public facades (GeoLeaf.\*)](#public-facades-geoleaf)
9. [Shim layer — removed](#shim-layer--removed)
10. [Plugin Registry pattern](#plugin-registry-pattern)
11. [Security module](#security-module)
12. [Shared state](#shared-state)
13. [The no-plugin-in-core rule](#the-no-plugin-in-core-rule)

---

## Overview

GeoLeaf-JS is a **TypeScript library for interactive mapping** built on **MapLibre GL JS ^6.22.0**. It is organised as a **monorepo** (npm workspaces + Turborepo):

| Packages             | Role                                                | Licence |
| -------------------- | --------------------------------------------------- | ------- |
| `@geoleaf/core`      | The map, the interface and the in-core capabilities | MIT     |
| `@geoleaf-plugins/*` | One feature each, added to the application          | MIT     |

The core package exposes:

- An **ESM CDN bundle** (`geoleaf.esm.js`, which assigns `window.GeoLeaf.*`) for CDN and browser use
- An **ESM bundle** with named exports for bundlers (Vite, webpack, and others)
- **Stable `exports` subpaths** (`@geoleaf/core/kernel`, `@geoleaf/core/capabilities/<id>/install.js`, …) for composing a custom entry that embeds only the required capabilities — everything else is **tree-shaken**. See `COOKBOOK.md`, _Recipe 8_

---

## Boot sequence B1→B11

The boot sequence is orchestrated by `src/globals/globals.ts`, which imports the domain sub-modules in a strict order. **That order is critical — never change it without understanding every downstream dependency.**

```
bundle-esm-entry.ts
    │
    └── globals.ts  (orchestrator — imports in order)
            │
            ├── B1+B2  globals.core.ts
            │     ├── B1: Log, Errors, CONSTANTS, Security
            │     └── B2: Utils (DOMSecurity, ErrorLogger,
            │               EventListenerManager, FetchHelper,
            │               PerformanceProfiler, TimerManager,
            │               ObjectUtils, ScaleUtils)
            │
            ├── B3+B4  globals.config.ts
            │     ├── B3: Helpers, Validators
            │     └── B4: Config, its loader, data converter
            │
            ├── B5     globals.geojson.ts
            │     └── B5: GeoJSON (INTERNAL)
            │
            ├── B6+B7+B9  globals.ui.ts
            │     └── LayerManager, the theme engine, UI
            │
            ├── B8     globals.storage.ts
            │     └── B8: Storage facade and offline detector (kernel)
            │
            └── B11    globals.api.ts  ← MUST COME LAST
                  └── B11: the kernel facades, PluginRegistry and BootInfo

        The capabilities (legend, filter, labels, permalink…) are not in this list: each one
        mounts its own namespace from its installer, when the preset names it.

        There is no B10 step: globals.poi.ts disappeared when the POI subsystem was
        dissolved. A POI is a plain GeoJSON point layer, mounted by globals.geojson.ts
        then styled and rendered by the capabilities configured on the layer.


    app/app-namespace.ts  (boot-time helpers)
    app/boot.ts           (main boot — runs after globals)
    app/boot-install.ts   (module registry, GeoLeaf.boot() and GeoLeaf.mount())
```

### ModuleRegistry

Alongside the globals, `app/boot-install.ts` instantiates a **ModuleRegistry** that drives module lifecycles through a dependency graph:

```
app/boot-install.ts
    │
    └── new ModuleRegistry()
            ├── register(new CoreMapModule())              deps: ['config']
            ├── register(new ConfigModule())               deps: []
            ├── register(new SharedModule(capabilities))   deps: ['config']
            ├── register(new GeoJSONModule())              deps: ['config', 'core-map']
            ├── register(new UIModule())                   deps: ['config', 'core-map', 'shared', 'geojson']
            └── register(new ThemeEngineModule())          deps: ['geojson', 'ui']

    presets/apply-preset.ts
    │
    └── register(gatedModule(capability, gate))   for each capability of the manifest
            the gate is READ INSIDE init(), not at register time: a disabled
            capability is registered and stays inert
```

::: info
There are six kernel modules. `SecurityModule`, `APIModule` and `SearchModule` are not among them and have no class in the codebase. Optional capabilities are not registered here but by the preset.
:::

The topological sort (Kahn BFS) guarantees the initialisation order while honouring the dependencies each module declares through `ICoreModule.dependencies`.

### Critical rules

- `globals.api.ts` (B11) **must come last** — it reads the facades registered by B1–B10.
- `globals.core.ts` (B1+B2) **must come first** — every module depends on `Log` and `Errors`.
- `globals.storage.ts` (B8) mounts the `GeoLeaf.Storage` facade. The engine behind it is the in-core `offline` capability, started when `modules.offline.enabled` and `modules.pwa.enabled` are both true; the `offline-ui` plugin only adds its interface.
- **Never** change the load order without reading every consuming file.

---

## Bundle formats

### ESM CDN (`bundle-esm-entry.ts` → `geoleaf.esm.js`)

Produces `dist/geoleaf.esm.js` (flat CDN bundle). Assigns `window.GeoLeaf.*` on load, through the side effects of `globals.ts`.

**Usage (CDN / browser):**

```html
<script
    type="module"
    src="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf.esm.js"
></script>
<!-- window.GeoLeaf is now available -->
```

### ESM (`bundle-esm-entry.ts`)

Produces `dist/geoleaf.esm.js` and its static chunks. Exports the named symbols importable by TypeScript/ESM consumers (the kernel surface of `kernel-exports.ts`, plus the facades of the embedded capabilities). Triggers the same boot side effect. The chunks are a **build-time** split (`manualChunks`), all reached through static imports: they are not deferred loads.

**Usage (bundler / npm):**

```ts
import { Core, UI, LayerManager } from "@geoleaf/core";
```

---

## Map adapter — IMapAdapter

GeoLeaf abstracts the mapping engine entirely behind the `IMapAdapter` interface (defined in `src/contracts/map-adapter.contract.ts`). No domain module may import directly from `maplibre-gl`.

### Geographic types

| Type            | Definition                           | Use               |
| --------------- | ------------------------------------ | ----------------- |
| `GeoLeafLatLng` | `{ lat, lng }` (WGS 84)              | Single coordinate |
| `GeoLeafBounds` | `{ north, south, east, west }`       | Geographic extent |
| `GeoLeafPoint`  | `{ x, y }` (pixels, top-left origin) | Screen projection |

**Ordering convention:** GeoLeaf uses `{ lat, lng }`; MapLibre GL uses `[lng, lat]` (GeoJSON order). The conversion lives exclusively in the adapter.

### IMapAdapter interface surface

A member marked `?` is optional: an adapter may not carry it, and a caller writes
`adapter.member?.(…)`. The contract file is the reference — it says, member by member, what is
kept, what is refused and why.

```typescript
interface IMapAdapter {
    // Initialisation
    init(options: MapInitOptions): void;
    isReady(): boolean;
    destroy(): void;

    // View / navigation
    setView(
        center: GeoLeafLatLng,
        zoom: number,
        angle?: { bearing?: number; pitch?: number }
    ): void;
    getCenter(): GeoLeafLatLng;
    getZoom(): number;
    setZoom(zoom: number): void;
    panTo(center: GeoLeafLatLng): void;
    flyTo(center: GeoLeafLatLng, zoom?: number): void;
    fitBounds(
        bounds: GeoLeafBounds,
        options?: { padding?: GeoLeafPoint; animate?: boolean; maxZoom?: number }
    ): void;
    getBounds(): GeoLeafBounds;

    // Events (normalised set)
    on(event: MapEvent, handler: (e: unknown) => void): void;
    off(event: MapEvent, handler: (e: unknown) => void): void;
    once(event: MapEvent, handler: (e: unknown) => void): void;

    // GeoJSON layers
    addGeoJSONLayer(id: string, data: unknown, options?: GeoLeafLayerOptions): void;
    getLayerLabel?(id: string): string | null;
    removeLayer(id: string): void;
    hasLayer(id: string): boolean;
    showLayer(id: string): void;
    hideLayer(id: string): void;
    updateLayerData(id: string, data: unknown): void;
    applyDataDiff?(id: string, diff: LayerDataDiff): boolean;
    setFeatureState?(id: string, featureId: string | number, state: Record<string, unknown>): void;
    setLayerStyle(id: string, style: GeoLeafStyleOptions): void;
    setLayerFilter(id: string, filter: unknown, owner?: string): void;
    followLayerFilter?(id: string, subLayerId: string): void;
    setLayerZoomRange(id: string, minZoom: number | null, maxZoom: number | null): void;
    setLayerZIndex?(id: string, zIndex: number): boolean;
    setLayerMuted?(layerId: string, isMuted: boolean, owner: string): void;

    // Raster layers
    addRasterLayer?(layerId: string, spec: RasterLayerSpec): string[];
    setRasterOpacity?(layerId: string, opacity: number): boolean;

    // Markers
    createMarker(id: string, position: GeoLeafLatLng, options?: GeoLeafMarkerOptions): void;
    removeMarker(id: string): void;
    updateMarkerPosition(id: string, position: GeoLeafLatLng): void;
    setMarkerRotation?(id: string, degrees: number): void;
    getMarkerHandle?(id: string): GeoLeafMarkerHandle | null;

    // Popups (opaque handles)
    createPopup(content: string | HTMLElement, options?: GeoLeafPopupOptions): unknown;
    openPopup(popup: unknown, position?: GeoLeafLatLng): void;
    closePopup(popup?: unknown): void;

    // Controls
    addControl(control: unknown, position: GeoLeafControlPosition): GeoLeafControl;
    removeControl(control: GeoLeafControl): void;

    // Utilities
    latLngToPoint(latlng: GeoLeafLatLng): GeoLeafPoint;
    pointToLatLng(point: GeoLeafPoint): GeoLeafLatLng;
    getContainer(): HTMLElement;
    getCanvas?(): HTMLCanvasElement;
    resize?(): void;
    getNativeMap?(): unknown;

    // Exclusive mode (a tool owns clicks and cursor)
    enterExclusiveMode?(cursor?: string): void;
    exitExclusiveMode?(): void;
    isExclusiveMode?(): boolean;

    // Basemap switch
    buildStyleChangeTransform?(options?: { attribution?: string }): unknown;
    declareOwnedStyleIds?(owner: string, ids: DeclaredStyleIds | null): void;
    reregisterStyleImages?(): void;

    // Vector tiles
    addVectorTileLayer?(layerId: string, spec: VectorTileLayerSpec): string[];
    updateVectorTileLayerStyle?(
        layerId: string,
        subLayerIds: string[],
        style: VectorTileStyleInput
    ): void;

    // Keyboard access to the map
    queryRenderedEntities?(layerIds?: readonly string[]): GeoLeafRenderedEntity[];
    getClusterExpansionZoom?(layerId: string, clusterId: number): Promise<number>;
    getBearing?(): number;
    getPitch?(): number;
    resetNorthPitch?(): void;
    panBy?(dx: number, dy: number): void;
}
```

The concrete implementation is `MaplibreAdapter`, in `src/adapters/maplibre/`.

---

## The interface and its menu

The interface is laid around the element of class `gl-main`: a header with tabs, a ribbon, a pane on
each side, a bottom pane and a status bar. On a narrow frame, the tabs go to the foot and the panels
open in one sheet. Its code is in `src/kernel/ui/shell/`.

No module draws in it. Three steps separate a feature from its button:

1. **A module declares its functions**, in `ui.functions` (`src/contracts/core-module.contract.ts`): an
   id, a name, an icon, a kind — `panel`, `bottom`, `tool`, `action`, `field` — and the key of the
   profile that turns it on. A setting is a function with a `control`.
2. **The menu places them.** `src/kernel/ui/menu/` reads the profile's menu file, or uses the default
   menu, and keeps the functions that are declared, on, and delivered with the application.
3. **The interface shows them**, and shows the panel or starts the tool when one is chosen.

| A module brings | It calls                       | The interface gives it                                            |
| --------------- | ------------------------------ | ----------------------------------------------------------------- |
| A panel         | `GeoLeaf.UI.registerPanelPane` | The left pane or the sheet of a phone; the bottom pane            |
| A map tool      | `GeoLeaf.UI.registerMapTool`   | The options in the left pane; one tool at a time; Escape stops it |

A plugin module written for version 3, with `mobileIcon` or `desktopTabButton`, still gets its button:
its slot is turned into one function, in the zone `explore`.

For a profile: [Compose the menu](MENU_GUIDE.md). For a page: [GeoLeaf.UI](ui/GeoLeaf_UI_README.md).

---

## Built-in vs optional modules

### Built-in modules (always present)

Loaded in the ESM bundle (`geoleaf.esm.js`). No additional network import is required.

| Module (`window.GeoLeaf.*`) | Source (`src/`)                                         | Description                                     |
| --------------------------- | ------------------------------------------------------- | ----------------------------------------------- |
| `Log`                       | `utils/log/`                                            | Internal logging system                         |
| `Errors`                    | `utils/errors/`                                         | Typed error classes                             |
| `CONSTANTS`                 | `utils/constants/`                                      | Global constants                                |
| `Security`                  | `kernel/security/`                                      | XSS and DOM sanitisation                        |
| `Utils`                     | `utils/general/`                                        | Utilities (fetch, events, timers, performance…) |
| `Config`                    | `kernel/config/`                                        | Profile loading, normalisation                  |
| `Core`                      | `api/geoleaf.core.ts`, `kernel/map/`                    | Map creation and access                         |
| `Baselayers`                | `api/geoleaf.baselayers.ts`, `kernel/basemaps/`         | Raster and vector basemaps                      |
| `LayerManager`              | `api/geoleaf.layer-manager.ts`, `kernel/layer-manager/` | The layer panel                                 |
| `UI`                        | `api/geoleaf.ui.ts`, `kernel/ui/`                       | Interface: panels, tools, menu, light and dark  |
| `Helpers`                   | `api/geoleaf.helpers.ts`                                | Public helpers                                  |
| `Validators`                | `api/geoleaf.validators.ts`                             | Data validation                                 |
| `plugins`                   | `kernel/api/plugin-registry.ts`                         | `GeoLeaf.plugins.*` — PluginRegistry            |
| `bootInfo`                  | `kernel/api/boot-info.ts`                               | Summary of the start-up                         |

### In-core capabilities

A **capability** is an optional core feature, shipped inside the bundle and switched on by
configuration (`modules.<id>.enabled`). It is **not** loaded on demand: it is present as soon as
the bundle is. Capabilities live under `src/capabilities/<id>/`, each behind a single
`install.ts`.

---

## Composing a smaller bundle

::: danger
**BREAKING (v3) — lazy loading has been removed.** `GeoLeaf._loadModule()` and
`GeoLeaf._loadAllSecondaryModules()` **no longer exist**, and nothing replaces them: delete the
call. What they used to fetch is already there.
:::

Lazy loading answered a **build-time** question at runtime. It no longer kept its promise either:
the last chunks it served were re-export shells over code already present in the eager closure —
Rollup emitted them **empty**, and the browser downloaded them on every boot regardless.

A configuration flag can **disable** a capability; it cannot remove its code from the file the
browser has already downloaded. That choice is made **at build time**:

```ts
// my-entry.ts
import "@geoleaf/core/globals"; // populates window.GeoLeaf.* — also pulls in the kernel stylesheet
import "@geoleaf/core/helpers";
import { installBoot } from "@geoleaf/core/boot";
import { LEGEND_INSTALLER } from "@geoleaf/core/capabilities/legend/install.js";
import { CLUSTER_INSTALLER } from "@geoleaf/core/capabilities/cluster/install.js";

installBoot({ id: "mon-app", capabilities: [LEGEND_INSTALLER, CLUSTER_INSTALLER] });

export * from "@geoleaf/core/kernel";
export { Legend } from "@geoleaf/core/facades/legend.js";
```

::: warning
**BREAKING (v3)** — these subpaths are **new**. Paths of the form `@geoleaf/core/src/…` **never
worked**: `src/` is not listed in the package `files`, so it is never published, and `exports`
does not expose it.
:::

Whatever is not listed is **tree-shaken** — not deferred, **absent**. And **the CSS follows the
code**: each capability imports its stylesheet from its own `install.ts`, so the CSS is a node of
the module graph. Leave `filter` out and you get neither its JS nor its CSS.
The cascade is pinned by `@layer gl.reset, gl.tokens, gl.kernel, gl.capabilities, gl.overrides` —
it no longer depends on concatenation order, and `gl.overrides` is reserved for integrators (a
rule placed there wins without `!important`).

**How this is verified.** Two entries are built and measured on **every build**:

| Entry                        | What it proves                                                                                                                                         | Command                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| `examples/minimal/entry.ts`  | the **source graph** tree-shakes                                                                                                                       | `npm run size:example`  |
| `examples/consumer/entry.ts` | the **published package** does too — it imports through the subpaths above, therefore through `exports` → `dist/esm/`, exactly like a consumer bundler | `npm run size:consumer` |

Both read the **sourcemaps** of the real eager closure (JS **and** CSS). The second exists because
the first cannot see beyond the repository: only the published package exercises the `exports`
map a consumer actually resolves.

---

## Public facades (GeoLeaf.\*)

The public API is exposed through the facade files of `src/api/`. Each facade re-exports from the domain module implementation — **no business logic in the facades**.

### Global namespace (`window.GeoLeaf.*`)

After boot, `window.GeoLeaf` contains:

| Property                               | Type   | Description                                             |
| -------------------------------------- | ------ | ------------------------------------------------------- |
| `GeoLeaf.Core`                         | Object | Map init, light and dark, lifecycle                     |
| ~~`GeoLeaf.POI`~~                      | —      | **No longer exists** — subsystem dissolved              |
| `GeoLeaf.UI`                           | Object | Interface: panels, map tools, menu, light and dark      |
| `GeoLeaf.Legend`                       | Object | Legend panel                                            |
| `GeoLeaf.Layers`                       | Object | Data, style and visibility of the layers                |
| `GeoLeaf.Filter`                       | Object | Filters of the application                              |
| `GeoLeaf.FeatureInfo`                  | Object | Tooltip, popup and card of a feature                    |
| `GeoLeaf.Capabilities`                 | Object | The capabilities of this build, and whether they are on |
| `GeoLeaf.Introspection`                | Object | What the application can say about itself               |
| `GeoLeaf.LayerManager`                 | Object | GeoJSON layer management                                |
| `GeoLeaf.Baselayers`                   | Object | Basemaps (raster + MapLibre vector)                     |
| `GeoLeaf.Helpers`                      | Object | Utility helpers                                         |
| `GeoLeaf.Validators`                   | Object | Input validators                                        |
| `GeoLeaf.Labels`                       | Object | Label system                                            |
| `GeoLeaf.Notifications`                | Object | Toast notification system                               |
| `GeoLeaf.Permalink`                    | Object | URL permalink                                           |
| `GeoLeaf.Events`                       | Object | Event bus                                               |
| ~~`GeoLeaf.Search`~~                   | —      | **No longer exists** — engine purged with `flexsearch`  |
| `GeoLeaf.PWA`                          | Object | Progressive Web App (install prompt)                    |
| `GeoLeaf.Config`                       | Object | Configuration access (get/set)                          |
| `GeoLeaf.Utils`                        | Object | Same shape as the ESM `Utils` export                    |
| `GeoLeaf.CONSTANTS`                    | Object | Application constants                                   |
| `GeoLeaf.Log`                          | Object | Logging system                                          |
| `GeoLeaf.Errors`                       | Object | Typed error classes                                     |
| `GeoLeaf.Security`                     | Object | XSS helpers                                             |
| `GeoLeaf.Storage`                      | Object | Offline storage facade (engine: `offline` capability)   |
| `GeoLeaf.plugins`                      | Object | Plugin query/registration (PluginRegistry)              |
| `GeoLeaf.registry`                     | Object | Public ModuleRegistry (third-party self-registration)   |
| ~~`GeoLeaf._loadModule`~~              | —      | **No longer exists** — see the note below               |
| ~~`GeoLeaf._loadAllSecondaryModules`~~ | —      | **No longer exists** — see the note below               |
| `GeoLeaf._version`                     | string | Current version (for example `"4.4.1"`)                 |

::: info
The struck-through members above no longer exist. `getModule("POI")` returns `null` — not
`undefined` — so that the question has an answer.
:::

::: info
`GeoLeaf.GeoJSON` reads the loaded layers. To change the data, the style or the visibility of a layer, use `GeoLeaf.Layers`:
`Layers.setData` replaces the data of a layer.
:::

### Named ESM exports

From `bundle-esm-entry.ts` — list **measured from the source**:

```ts
// Kernel facades — through ./kernel-exports.js
export { Core, GeoLeafAPI, UI, LayerManager, Baselayers, Helpers, Validators, Events };
export { APIController, APIFactoryManager, APIInitializationManager, APIModuleManager };
export { PluginRegistry, BootInfo, showBootInfo };
export { Log, Errors, CONSTANTS, Utils, Config, applyCssText, ensureGeoLeaf };
export { CapabilityRegistry };

// Capability facades — embedded by this entry
export { Legend, Permalink, Share, Notifications, PWA };

export default GeoLeaf; // window.GeoLeaf (CDN/global passthrough)
```

---

## Shim layer — removed

There is no backward-compatibility layer. The top-level re-export directories
(`src/baselayers/`, `src/poi/`, `src/ui/`, `src/validators/`, …) and the `src/modules/` they
redirected to **no longer exist**: the implementation lives directly under `src/kernel/`,
`src/capabilities/`, `src/api/` and `src/utils/`.

::: warning
An import aimed at one of those paths does not resolve — it is not deprecated, it is **dead**.
The up-to-date tree is generated: `docs/reference/ARBORESCENCE_QUALIFIEE.md`.
:::

---

## Plugin Registry pattern

GeoLeaf uses an explicit registration pattern, so that the core knows no plugin by name.

### Registration (plugin side)

A plugin registers itself when its file loads:

```ts
import { PluginRegistry } from "@geoleaf/core";

PluginRegistry.register("my-plugin", {
    version: "1.0.0",
    label: "My plugin",
});
```

### Querying (consumer side)

```js
GeoLeaf.plugins.isLoaded("offline-ui"); // → true/false
GeoLeaf.plugins.getLoadedPlugins(); // → ["core", "offline-ui"]
GeoLeaf.plugins.canActivate("table"); // → true when its dependencies are there
GeoLeaf.plugins.getInfo("offline-ui"); // → { name, version, loaded, loadedAt, … }
```

---

## Security module

Every DOM injection must go through `src/kernel/security/`. Never use `innerHTML` directly in application code.

::: warning
**`Security` has no named ESM export.** Neither the entry, nor `./kernel`, nor any subpath
exposes it. The facade is mounted on the global namespace at boot; that is the only way in.
:::

```ts
// through the global namespace (CDN as well as bundler, once the core is initialised):
GeoLeaf.Security.sanitizeHTML(element, htmlString); // writes sanitised HTML into `element` — the member is `sanitizeHTML`
```

**Key utilities:**

- `Security.sanitizeHTML()` — writes sanitised HTML into an element; `Security.sanitizeSvgContent()` for SVG
- `DOMSecurity` — Safe DOM helpers
- `src/kernel/security/dom-security.ts` — Safe DOM operations; the XSS surface is gathered in a single directory

---

## Shared state

`src/kernel/shared/` holds the cross-module state objects and seams. Before changing a file here, identify every consumer — shared-state changes can silently break several modules.

Key files:

- `geojson-state.ts` — Registry of loaded GeoJSON layers
- `layer-visibility-state.ts` — Layer visibility state
- `lifecycle.ts` — IoC seam create → destroy → recreate
- `storage-contract.ts` — Seam between the kernel and the in-core `offline` engine
- `sync-handler-seam.ts` — Synchronisation handler contract

::: info
This directory was previously `src/modules/shared/`, which has been removed.
:::

---

## The no-plugin-in-core rule

`packages/core/src/` must contain **zero references** to `@geoleaf-plugins/*`.

**Check:**

```bash
node scripts/verify-core-standalone.cjs
```

This script runs in CI (push and pull request) and in pre-commit. It is not part of the build: it fails CI and the commit, not the compilation. Plugin features are injected into the `GeoLeaf` namespace at runtime, through the Plugin Registry pattern — which is what lets the core ignore them entirely.
