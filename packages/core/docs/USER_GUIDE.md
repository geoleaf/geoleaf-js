---
title: "GeoLeaf JS — User Guide"
description: "Guide to the features of GeoLeaf JS for developers who add it to their own application, from basic use to advanced configuration."
---

# GeoLeaf JS — User Guide

**Applies to:** `@geoleaf/core` v4.x

**Audience:** developers integrating GeoLeaf into their own applications

This guide covers every GeoLeaf JS feature, from basic use to advanced configuration.

---

## Table of Contents

1. [Introduction & Overview](#1-introduction--overview)
2. [Installation](#2-installation)
3. [Quick Start](#3-quick-start)
4. [Understanding Profiles](#4-understanding-profiles)
5. [Configuration Basics](#5-configuration-basics)
6. [Working with Maps](#6-working-with-maps)
7. [UI Components](#7-ui-components)
    - [7.6 Address Search (Geocoding)](#76-address-search-geocoding)
    - [7.7 The interface, from a phone to a large screen](#77-the-interface-from-a-phone-to-a-large-screen)
8. [Advanced Topics](#8-advanced-topics)
9. [Troubleshooting](#9-troubleshooting)
10. [Next Steps](#10-next-steps)

---

## 1. Introduction & Overview

### What is GeoLeaf?

GeoLeaf JS is a TypeScript interactive mapping library built on **MapLibre GL JS v6** (WebGL rendering, native vector tiles). It provides a high-level API for POIs (points of interest), GeoJSON layers, themes, filters and plugin integrations — entirely configurable through JSON profiles, with no application-side development.

### Key Features

- **Multi-Profile System** — preconfigured demonstration profiles and custom use cases
- **Layer data** — read and write features through `GeoLeaf.Layers`, whatever the geometry
- **Theme System** — light/dark themes with customisable layer-visibility presets
- **GeoJSON Support** — display of polygons, lines and complex geographic data
- **WebGL Rendering** — GPU rendering through MapLibre GL JS v6
- **Offline** — engine built into the core (`modules.offline`, IndexedDB), loaded on demand
- **Label System** — dynamic labels with zoom-based visibility
- **Advanced Filters** — multi-criteria filtering with taxonomies and categories
- **Point symbol** — per-category icons, tints and badges through the `taxonomy` capability
- **Security** — XSS protection through the secure DOM helpers

> The **data table** is provided by the MIT plugin `@geoleaf-plugins/table`.

### When to Use GeoLeaf

**Suitable use cases:**

- Tourism mapping applications (attractions, hotels, restaurants)
- Real-estate applications
- Venue and event management
- Geographic portals driven by JSON configuration

**Not recommended for:**

- Real-time GPS tracking with sub-second updates
- Flight simulators or advanced 3D navigation
- Applications requiring 10,000+ simultaneous markers

### Browser Support

| Browser        | Minimum version |
| -------------- | --------------- |
| Chrome/Edge    | 94+             |
| Firefox        | 93+             |
| Safari         | 16.4+           |
| Mobile Safari  | iOS 16.4+       |
| Chrome Android | 94+             |

**JavaScript required:** ES2022+ (async/await, Promises, ESM modules)

> MapLibre GL JS v6 requires WebGL 2.0 support (available in every modern browser).

---

## 2. Installation

### Option A: NPM (recommended for production)

```bash
npm install @geoleaf/core maplibre-gl
```

```typescript
import * as maplibregl from "maplibre-gl";
import { Core } from "@geoleaf/core";
import "maplibre-gl/dist/maplibre-gl.css";
import "@geoleaf/core/style.css";

// GeoLeaf reads the engine from `globalThis.maplibregl`, which MapLibre 6 no longer sets
Object.assign(globalThis, { maplibregl });

Core.init({
    mapId: "map",
    center: [48.8566, 2.3522], // [lat, lng] — GeoLeaf; MapLibre expects [lng, lat], the conversion is internal
    zoom: 12,
});
```

> **Peer dependency:** `maplibre-gl ^6.22.0` must be installed separately.

### Option B: CDN (quick start)

GeoLeaf is distributed exclusively as **ESM**. Use `<script type="module">`:

```html
<!-- MapLibre GL JS (peer dependency — must be loaded BEFORE GeoLeaf) -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.css" />
<script type="module">
    import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.mjs";
    globalThis.maplibregl = maplibregl;
</script>

<!-- GeoLeaf styles -->
<link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf-main.min.css"
/>
```

::: warning

The two shim lines are not decorative. MapLibre has been ESM-only since v6 and no longer exposes
a global; `geoleaf.esm.js` declares it `external` and reaches it only through
`globalThis.maplibregl`. Without the shim, `new maplibregl.Map()` throws and the map never boots.
Because the block is **inline**, it requires `'unsafe-inline'` (or a nonce/hash) in `script-src` —
in production, prefer the self-hosted Option C, whose shim is a file.

:::

Before `</body>`:

```html
<!-- geoleaf:docs:fragment — continues the `<head>` block above, which carries the MapLibre shim -->
<script type="module">
    import { Core } from "https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf.esm.js";
    Core.init({ mapId: "map", center: [48.8566, 2.3522], zoom: 12 });
</script>
```

Or through jsDelivr:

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

<script type="module">
    import { Core } from "https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf.esm.js";
    Core.init({ mapId: "map", center: [48.8566, 2.3522], zoom: 12 });
</script>
```

### Option C: Self-hosted

Download from the [releases](https://github.com/geoleaf/geoleaf-js/releases) and host the files on your own server:

```html
<!-- Self-hosted MapLibre: the shim is a FILE, so no CSP exception has to be granted -->
<link rel="stylesheet" href="/assets/maplibre-gl/maplibre-gl.css" />
<script type="module" src="/assets/maplibre-gl/global.mjs"></script>

<link rel="stylesheet" href="/assets/geoleaf/geoleaf-main.min.css" />
<script type="module">
    import { Core } from "/assets/geoleaf/geoleaf.esm.js";
    Core.init({ mapId: "map", center: [48.8566, 2.3522], zoom: 12 });
</script>
```

The contents of `global.mjs` are two lines — the same shim as above, moved out of the document so
that it no longer requires `'unsafe-inline'`:

```javascript
import * as maplibregl from "./maplibre-gl.mjs";
globalThis.maplibregl = maplibregl;
```

### Verifying the installation

Open the browser console:

```javascript
console.log(GeoLeaf.version);
// Outputs the version you installed — the one npm served you, not a number this page froze.
```

---

## 3. Quick Start

### Minimal example

```html
<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />

        <link
            rel="stylesheet"
            href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.css"
        />
        <script type="module">
            import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.mjs";
            globalThis.maplibregl = maplibregl;
        </script>
        <link
            rel="stylesheet"
            href="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf-main.min.css"
        />

        <style>
            #map {
                width: 100%;
                height: 600px;
            }
        </style>
    </head>

    <body>
        <div id="map"></div>

        <script type="module">
            import { Core } from "https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf.esm.js";

            GeoLeaf.Core.init({ mapId: "map", center: [46.2, 2.2], zoom: 6 });

            // A POI is a feature of an ordinary point layer.
            document.addEventListener("geoleaf:app:ready", () => {
                GeoLeaf.Layers.addFeature("ma-couche", {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [2.3522, 48.8566] },
                    properties: {
                        id: "paris",
                        title: "Paris",
                        description: "Capital of France",
                    },
                });
            });
        </script>
    </body>
</html>
```

> **Coordinate order — both orders coexist, deliberately:**
> `Core.init({ center })` and a profile's `map.center` expect **`[lat, lng]`**; the
> `coordinates` of a GeoJSON feature stay **`[lng, lat]`** (the GeoJSON standard, which MapLibre
> follows). The conversion lives exclusively in the adapter — see `ARCHITECTURE_GUIDE.md`.

### Step-by-step tutorial

See [GETTING_STARTED.md](GETTING_STARTED.md) for a detailed 5-minute tutorial.

---

## 4. Understanding Profiles

### What Are Profiles?

Profiles are predefined configurations that define:

- **UI layout** (layer manager, filter panel, cache controls)
- **Basemaps** (available background maps — MapLibre GL JS styles)
- **POI configuration** (categories, icons, search)
- **File paths** (where to load the JSON data from)
- **Taxonomy** (category hierarchy and icons)
- **Default settings** (initial zoom, centre and theme)

### Built-in profiles

#### 4.1 Demonstration profiles

**Purpose:** five profiles built on open public data — `monde` (the default), `reunion`, `guyane`,
`metropole` and `europe`

**Features:**

- Layers grouped by themes (relief, energy, mobility, climate, heritage…)
- A taxonomy and an icon sprite per profile
- Joined tables, time series, live layers, clusters and circuits

**Configuration:** `profiles/geoleaf.config.json` names the active profile; each profile lives in
`profiles/<id>/` (see `profiles/README.md`)

#### 4.2 Custom profiles

Profiles can be created for any business domain. See [QUICKSTART_TUTORIAL.md](QUICKSTART_TUTORIAL.md).

### Switching Profiles

#### At start-up

The profile is named by the configuration `GeoLeaf.boot()` loads — `GeoLeaf.init()` reads only
`map` and `ui`, and ignores a `data` key without a word:

```javascript
GeoLeaf.boot({
    config: {
        data: {
            activeProfile: "reunion",
            profilesBasePath: "/profiles/",
        },
    },
});
```

#### Loading a profile from a URL

```javascript
await GeoLeaf.loadConfig("/profiles/geoleaf.config.json");
```

**Note:** this loads the configuration and draws nothing. A running application changes profile by
starting again: `unmount()`, then `GeoLeaf.mount()` with the option `profile`.

---

## 5. Configuration Basics

### 5.1 Main configuration file

The entry point is `geoleaf.config.json`:

```json
{
    "debug": false,
    "data": {
        "activeProfile": "reunion",
        "profilesBasePath": "/profiles/"
    }
}
```

**Key fields:**

- `debug` — verbose console logging, and every cache of the configuration bypassed: never in production
- `data.activeProfile` — profile to load
- `data.profilesBasePath` — base path to the profile directories

### 5.2 Profile configuration file

Every profile has its own `profile.json`: the map it opens on, and the `Files` manifest that names every
other file. Only `id` and `map` are required.

<!-- geoleaf:docs:schema profile -->

```json
{
    "id": "commerces",
    "label": "Local businesses",
    "map": {
        "center": [48.8566, 2.3522],
        "zoom": 13,
        "minZoom": 5,
        "maxZoom": 18
    },
    "Files": {
        "layersFile": "config/core/layers.json",
        "basemapsFile": "config/core/basemaps.json",
        "themesFile": "config/core/themes.json",
        "uiFile": "config/core/ui.json",
        "modules": {
            "taxonomy": "config/plugins/taxonomy.json",
            "filter": "config/plugins/filter.json"
        }
    }
}
```

- `map.center` is `[lat, lng]`
- each entry of `Files.modules` names the file that configures one capability or one plugin

The [quickstart tutorial](QUICKSTART_TUTORIAL.md) writes each of these files, one step at a time.

### 5.3 Taxonomy configuration

Defines the categories and subcategories of a layer, in `config/plugins/taxonomy.json`. A taxonomy is named,
and `layers` says which layer uses it; `categoryField` and `subCategoryField` name the feature properties
that carry the two ids.

<!-- geoleaf:docs:module taxonomy -->

```json
{
    "layers": {
        "commerces": { "use": "commerce-types" }
    },
    "taxonomies": {
        "commerce-types": {
            "categoryField": "categoryId",
            "subCategoryField": "subcategoryId",
            "categories": {
                "restaurant": {
                    "label": "Restaurants",
                    "marker": { "fill": "#e65100", "stroke": "#ffffff", "strokeWidth": 2 },
                    "subcategories": {
                        "cafe": { "label": "Café / Bar" }
                    }
                }
            }
        }
    }
}
```

A category can also carry an icon, drawn from an SVG sprite you supply: see
[recipe 3 of the cookbook](COOKBOOK.md#recipe-3--styling-points-by-category).

### 5.4 Theme configuration

Defines the sets of layers the user can choose, in `config/core/themes.json`. A theme lists its layers, and
may name the style each one takes:

<!-- geoleaf:docs:schema themes -->

```json
{
    "defaultTheme": "overview",
    "themes": [
        {
            "id": "overview",
            "label": "Overview",
            "type": "primary",
            "layers": [
                { "id": "cities", "visible": true },
                { "id": "climate", "visible": true, "style": "default" }
            ]
        },
        {
            "id": "heritage",
            "label": "Heritage sites",
            "type": "secondary",
            "layers": [
                { "id": "monuments", "visible": true },
                { "id": "cities", "visible": false }
            ]
        }
    ]
}
```

A theme may also say **where** it frames the map, with `view` — an extent to fit (`bounds`), or a point with its zoom (`center` and `zoom`):

```json
{
    "id": "north-sector",
    "label": "North sector",
    "type": "primary",
    "layers": [{ "id": "cities", "visible": true }],
    "view": {
        "bounds": [
            [43.2, 1.2],
            [43.6, 1.6]
        ]
    }
}
```

Choosing such a theme moves the map to that view; a theme without `view` leaves the map where you left it. When the theme the profile starts on declares one, the map opens on it.

### 5.5 Layer style configuration

A layer can carry several styles in `layers/<layer-name>/styles/<style-id>.json`:

```json
{
    "id": "default",
    "description": "Default style for climate layer",
    "label": {
        "enabled": true,
        "visibleByDefault": false
    },
    "scaleConfig": {
        "minScale": 4611074,
        "maxScale": 1126
    },
    "labelScale": {
        "minScale": 576384,
        "maxScale": 1126
    },
    "style": {
        "fillColor": "#3388ff",
        "fillOpacity": 0.2,
        "color": "#3388ff",
        "weight": 2
    },
    "legend": { "label": "Climate" }
}
```

**Key fields:**

- `label.enabled` — whether labels are supported for this layer
- `label.visibleByDefault` — initial label visibility state
- `scaleConfig` — layer visibility range, in **scale denominators** (the `X` of `1:X`, the value the scale control displays) — **not** zoom levels. `minScale` is the **larger** of the two numbers: it bounds the widest view, and a denominator grows as the map zooms out. A value `<= 24` is rejected (it would be a zoom level entered by mistake)
- `labelScale` — the same for labels (same unit), usually a narrower range
- `style` — styling options for the layer
- `legend.label` — the name of this style in the legend

---

## 6. Working with Maps

### 6.1 POI Management

#### Adding POIs

> **BREAKING (v3.0.0) — `GeoLeaf.POI` no longer exists.** A POI is a **point feature of an
> ordinary GeoJSON layer**: read and write its data through **`GeoLeaf.Layers`**, and its
> symbol is driven by the `taxonomy` capability. Coordinates follow the GeoJSON / MapLibre GL JS
> convention: `[longitude, latitude]`.
> Full reference: [API_REFERENCE.md](API_REFERENCE.md#layers--feature-data).

```javascript
// Add a feature. `layerId` is the id declared in config/core/layers.json.
GeoLeaf.Layers.addFeature("monuments", {
    type: "Feature",
    geometry: { type: "Point", coordinates: [2.2945, 48.8584] }, // [lng, lat]
    properties: {
        id: "eiffel-tower",
        title: "Eiffel Tower",
        description: "Iconic iron tower",
        categoryId: "monument", // resolved by the taxonomy capability
        address: "Champ de Mars, Paris",
        website: "https://www.toureiffel.paris",
    },
});

// Adding several at once: setData replaces the base dataset in a single call
// (preferable to N calls to addFeature — one source re-render only).
GeoLeaf.Layers.setData("monuments", features);
```

#### Reloading

```javascript
// Replaces every feature of the layer
GeoLeaf.Layers.setData("monuments", newFeatures);
```

#### Reading

```javascript
// One feature by its stable id
const feature = GeoLeaf.Layers.getFeatureById("monuments", "eiffel-tower");

// Every feature of the layer
const all = GeoLeaf.Layers.getFeatures("monuments");

// How many, and which layers exist
const n = GeoLeaf.Layers.getFeatureCount("monuments");
const ids = GeoLeaf.Layers.listLayerIds();
```

> **BREAKING (v3.0.0)** — `GeoLeaf.Filters.filterPoiList` is removed (no internal
> consumer). Use the `GeoLeaf.Filter` (singular) capability's active panel state
> instead: `GeoLeaf.Filter.getActiveFilter()` / `GeoLeaf.Filter.applyFilter(state)`.

### 6.2 Basemaps

#### Changing basemap

```javascript
// Programmatically change basemap
GeoLeaf.Baselayers.setBaseLayer("satellite");

// Get current basemap key
const currentKey = GeoLeaf.Baselayers.getActiveKey();
console.log(currentKey); // "satellite"

// Get current basemap object
const currentLayer = GeoLeaf.Baselayers.getActiveLayer();
```

#### Custom basemaps

Add them to `config/core/basemaps.json`, the file `Files.basemapsFile` names. The key is the basemap's id:

<!-- geoleaf:docs:schema basemaps -->

```json
{
    "basemaps": {
        "my-vector-map": {
            "id": "my-vector-map",
            "label": "My vector map",
            "type": "maplibre",
            "style": "https://tiles.myserver.com/style.json",
            "defaultBasemap": true
        }
    }
}
```

#### 3D basemaps with terrain

Enable 3D relief by adding a `terrain` object to the basemap definition (`basemaps.json`):

```json
{
    "basemaps": {
        "satellite-3d": {
            "id": "satellite-3d",
            "label": "Satellite 3D",
            "type": "tile",
            "url": "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            "attribution": "Tiles &copy; Esri",
            "defaultBasemap": false,
            "terrain": {
                "enabled": true,
                "demUrl": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
                "demEncoding": "terrarium",
                "demMaxZoom": 15,
                "exaggeration": 1.5,
                "default3D": true,
                "pitch": 60,
                "bearing": 0
            }
        }
    }
}
```

> **`default3D: true`** — terrain is enabled automatically as soon as this basemap is selected. There is no UI toggle: switching to a basemap without terrain turns 3D relief off automatically.

> **`map.maxPitch`** — the MapLibre default is 60°. GeoLeaf raises the ceiling to 80° by default. Configurable through `profile.json > map.maxPitch`.

#### A relief that comes when the map is tilted

A basemap with `default3D` opens tilted, and its relief is on for as long as it is active. To open **flat** and still offer the relief, tell the terrain to follow the tilt:

```json
{
    "basemaps": {
        "satellite": {
            "id": "satellite",
            "label": "Satellite",
            "url": "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            "attribution": "Tiles &copy; Esri",
            "terrain": {
                "enabled": true,
                "demUrl": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
                "activation": "pitch"
            }
        }
    }
}
```

> **What a flat map costs** — nothing. No relief, and no elevation tile requested: a visitor who never tilts the map downloads none. Do not write `default3D: true` with `pitch: 0` for this — the relief would then be on at all times, and its tiles downloaded by everyone.

> **When the relief comes** — once the camera comes to rest tilted to 12° or more, and it goes once the camera comes to rest under 6°. The decision is taken when a movement ends, so the relief appears a moment after the gesture is released. The two thresholds are `terrain.activateFromPitch` and `terrain.deactivateBelowPitch`.

> **The camera is the visitor's** — it is never tilted, flattened or turned by this mode, neither when the relief comes nor when another basemap is selected. `pitch`, `bearing` and `default3D: true` have no role here, and the profile schema refuses them next to `activation: "pitch"`.

#### Relief shading over a basemap

The terrain gives the map its shape, not its shadows: on a vector basemap the slopes of a 3D relief are flat colours, and only the ridge line reads. Add a `hillshade` block with `overlay: true` to shade them. The basemap stays what it is — vector, tiles, WMS or WMTS — and the shading is drawn over it:

```json
{
    "basemaps": {
        "plan-relief": {
            "id": "plan-relief",
            "label": "Plan with relief",
            "type": "maplibre",
            "style": "https://tiles.openfreemap.org/styles/liberty",
            "attribution": "© OpenFreeMap © OpenMapTiles © OpenStreetMap",
            "terrain": {
                "enabled": true,
                "demUrl": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
                "default3D": true,
                "pitch": 60
            },
            "hillshade": {
                "overlay": true,
                "beforeLayer": "waterway_tunnel",
                "demUrl": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
                "exaggeration": 0.45
            }
        }
    }
}
```

> **Where the shading goes** — on an image basemap, right above the basemap and under your data. On a vector basemap, before the style layer `beforeLayer` names: pick the first layer that must stay above the shading, usually the first water or road layer (`waterway_tunnel` in the style above). Without `beforeLayer` the shading goes before the style's first label layer — the labels stay readable, but water and roads are shaded too.

> **Without `overlay`** a `hillshade` block is read on a basemap of `type: "hillshade"` only, where the shading is the basemap itself.

> **Two elevation sources** — the overlay never shares the terrain's source, even with the same `demUrl`: the tiles are requested twice, and the shading is one zoom level finer for it.

> **Shading only with the relief** — add `"onlyWithTerrain": true` to the `hillshade` block and the overlay is shown only while a relief is on the map; hidden, it requests no elevation tile. With a terrain that follows the tilt, a flat map then stays exactly what it is without either block.

#### 3D layers — extruded polygons (fill-extrusion)

> Available since **v2.2.0**

Layers of type `fill-extrusion` render GeoJSON polygons as 3D volumes (buildings, density, statistical data). Rendering is handled by the MapLibre GL JS WebGL engine.

**Typical use cases:**

- Building models with real or relative height
- Visualisation of area statistics (density, income, votes and so on)
- Regulatory or risk zones with a 3D visual indicator

**`{layer}_config.json` configuration:**

<!-- geoleaf:docs:schema layer-config -->

```json
{
    "id": "batiments",
    "label": "Bâtiments 3D",
    "geometry": "fill-extrusion",
    "interactiveShape": true,
    "data": { "dataUrl": "https://..." }
}
```

**Associated style file:**

```json
{
    "id": "defaut",
    "label": "Vue 3D bâtiments",
    "style": {
        "fillExtrusionColor": "#a8dadc",
        "fillExtrusionOpacity": 0.7,
        "fillExtrusionHeight": "hauteur",
        "fillExtrusionBase": 0
    }
}
```

> `fillExtrusionHeight` accepts either a **fixed numeric value** (metres) or a **feature field name** — GeoLeaf then generates the MapLibre expression `["get", "hauteur"]` automatically.

> **GPU performance** — fill-extrusion rendering is WebGL-accelerated. Performance stays optimal up to roughly 10,000 extruded polygons at zoom levels ≥ 14.

### 6.3 GeoJSON Layers

GeoJSON layers are declared in the profile: listed in `config/core/layers.json`, described each in its
own file. The user shows and hides them in the panel **Layers**.

```javascript
// Open the panel (built by `GeoLeaf.boot()`)
GeoLeaf.UI.openPanel("layers");

// Draw it again
GeoLeaf.LayerManager.refresh();
```

### 6.4 Themes

#### UI theme (light/dark)

For the interface theme (light/dark), use `Core.setTheme`:

```javascript
GeoLeaf.Core.setTheme("dark");
const current = GeoLeaf.Core.getTheme(); // "dark"
```

### 6.5 Labels

Labels are an **in-core capability** (`modules.labels`), configured through the layer style files
(the `label` field). They ship in the bundle — nothing to load. Label visibility is handled
automatically by the LayerManager panel (a per-layer toggle button), and the capability can be
switched off in the profile (`modules.labels.enabled: false`).

Label configuration happens in the layer's style file (see section 5.5).

---

## 7. UI Components

### 7.1 Layer Manager

**Purpose:** list the layers, and show or hide them.

**Configuration**, in `config/core/ui.json` — the panel is there unless `showLayerManager` is `false`, and
`sections` names the groups the layers are listed in:

<!-- geoleaf:docs:schema ui -->

```json
{
    "ui": { "showLayerManager": true },
    "layerManagerConfig": {
        "sections": [{ "id": "heritage", "label": "Heritage", "order": 1 }]
    }
}
```

Where the panel is reached from is set by the menu: see the [menu guide](MENU_GUIDE.md).

**Programmatic control:**

```javascript
GeoLeaf.UI.openPanel("layers");
GeoLeaf.LayerManager.refresh();
```

### 7.2 Filter Panel

**Purpose:** filter POIs by multiple criteria

**Configuration**, in `config/plugins/filter.json` (`modules.filter`). Each entry of `fields` is one control:

<!-- geoleaf:docs:module filter -->

```json
{
    "enabled": true,
    "title": "Filter businesses",
    "fields": [
        {
            "id": "searchText",
            "kind": "text",
            "label": "Text search",
            "placeholder": "Name, address...",
            "searchFields": ["properties.name", "properties.address"]
        },
        {
            "id": "categories",
            "kind": "taxonomy",
            "taxonomyRef": "commerce-types",
            "label": "Categories",
            "field": "categoryId",
            "layers": ["commerces"]
        }
    ]
}
```

**Programmatic filtering:**

```javascript
// Drive the map's own filter panel. A state is `{ fields: [...] }`, one entry per
// constrained field (`id` is the field's id in `modules.filter.fields`), and it replaces
// the panel's selection: a panel field left out is cleared. Start from the current state.
const active = GeoLeaf.Filter.getActiveFilter();
const others = active.fields.filter((f) => f.id !== "searchText");
GeoLeaf.Filter.applyFilter({
    fields: [...others, { id: "searchText", kind: "text", text: "easy" }],
});
```

> **BREAKING (v3.1.0)** — the whole `GeoLeaf.Filters` namespace (plural) is removed, along
> with its last method `filterRouteList`, which had no caller. To filter an array of your
> own data, use `Array.prototype.filter`; to drive the map, use the `GeoLeaf.Filter`
> capability (singular) as shown above.
>
> Earlier, in v3.0.0: `GeoLeaf.Filters.filterPoiList` was removed for the same reason.

### 7.3 Text search

**Purpose:** search POIs by name, category or address

**Configuration:** the text search is a field of the filter panel, `kind: "text"` (§7.2). `searchFields` names
the properties it reads.

> **BREAKING (v3.0.0) — `GeoLeaf.Search` no longer exists.** The full-text engine (`flexsearch`)
> was dormant: no profile enabled it and its index was never built. It has been removed, together
> with its npm dependency. The interface's actual text search — the search field of the Filter
> panel — is provided by the in-core **`filter`** capability (`kind: "text"`), and it is now
> insensitive to accents and to word order. Nothing to change for the UI; an integrator calling
> `GeoLeaf.Search.query()` from a script must implement their own search or index server-side.

**Programmatic use:**

```javascript
// Read the filter panel state (including the text field), serialisable
const state = GeoLeaf.Filter.getActiveFilter();

// Restore a state: it is written back onto the panel's controls, then applied to the map
GeoLeaf.Filter.applyFilter(state);

// Is a filter active?
if (GeoLeaf.Filter.hasActiveFilters()) {
    GeoLeaf.Filter.reset();
}
```

### 7.4 Cache Controls

**Purpose:** prepare a zone for offline use, and watch what waits to be sent.

The engine is in the core (`modules.offline`, see §8.3). Its window and its button come from the
`@geoleaf-plugins/offline-ui` plugin (MIT, npmjs.org).

```javascript
// Whether the interface of the offline engine is there
if (GeoLeaf.plugins.isLoaded("offline-ui")) {
    console.log("Offline window ready");
}
```

### 7.5 Notifications

```javascript
GeoLeaf.Notifications.success("POI added successfully");
GeoLeaf.Notifications.error("Failed to load the data");
GeoLeaf.Notifications.warning("Unstable connection");
GeoLeaf.Notifications.info("Loading...");
GeoLeaf.Notifications.success("Saved", { duration: 2000 });

GeoLeaf.Notifications.notify("Custom message", "info", 5000);

// Clear all visible notifications
GeoLeaf.Notifications.clearAll();

// Get current notification system status
const status = GeoLeaf.Notifications.getStatus();
```

### 7.6 Address Search (Geocoding)

::: warning

Address search (geocoding) has moved out of `@geoleaf/core`: it is now provided by the MIT plugin
**`@geoleaf-plugins/geocoding`** (public on npmjs.org). The configuration moves from the root key
**`geocodingConfig`** to **`modules.geocoding.*`** (declared in `config/plugins/geocoding.json`
through `Files.modules.geocoding`) — a breaking migration, with no shim. The `GeoLeaf.Geocoding`
API, the `geoleaf:geocoding:result` event and the search control all come from the plugin. See the
plugin README (`packages/plugins/geocoding/README.md`).

:::

---

### 7.7 The interface, from a phone to a large screen

The same functions are offered at every width; only their place changes.

| Width of the map's frame | What you see                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| 1 100 px and more        | Header with the tabs, ribbon with the functions, panes on the left, the right and the bottom |
| 768 to 1 099 px          | Tabs and functions at the bottom of the screen, side panes over the map, one at a time       |
| Less than 768 px         | Tabs and functions at the bottom, contents in a sheet you lower or raise                     |
| A phone held sideways    | Tabs on the left, contents beside them                                                       |

- **The tabs and what they hold** come from the profile's menu file: see
  [Compose the menu](MENU_GUIDE.md).
- **What does not fit** goes under “More”.
- **The theme button** of the header, which carries the name of the current theme, opens the list of
  the themes, when the profile has several.
- **The settings button** holds the profile, the language, the colour, light or dark, the account.
- **“Map only”** hides everything; a button brings it back.
- **Escape** closes the last thing opened, and the focus goes back to the button that opened it.

In a page that has its own header, the map can be shown without bars: see
[A map set in a page](COOKBOOK.md#recipe-12--a-map-set-in-a-page).

#### Viewport meta tag

Make sure the HTML page includes:

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
```

Do not use `user-scalable=no` — it blocks pinch-zoom and harms accessibility.

---

## 8. Advanced Topics

### 8.1 Custom Profiles

```
profiles/
├── geoleaf.config.json          # one for all the profiles: names the active one
└── my-custom-profile/
    ├── profile.json             # required
    ├── config/
    │   ├── core/                # layers.json, basemaps.json, themes.json, ui.json…
    │   └── plugins/             # one file per capability or plugin configured
    └── layers/
        └── <layer>/
            ├── <layer>_config.json
            ├── styles/
            └── data/
```

Only `profile.json` has a fixed name: its `Files` manifest gives the path of every other file. The
[quickstart tutorial](QUICKSTART_TUTORIAL.md) builds such a profile from nothing.

### 8.2 OGC API Features

GeoLeaf natively supports loading layers from an **OGC API Features** endpoint (the REST/JSON successor to classic WFS).

**Minimal configuration:**

```json
{
    "id": "roads",
    "label": "Routes",
    "geometry": "polyline",
    "data": {
        "ogcApi": {
            "url": "https://api.example.com/collections/roads/items",
            "maxFeatures": 5000
        }
    }
}
```

**With viewport auto-refresh:**

```json
{
    "data": {
        "ogcApi": {
            "url": "https://data.geopf.fr/ogcapi/collections/BDTOPO_V3:batiment/items",
            "maxFeatures": 2000,
            "limit": 500,
            "autoRefresh": true,
            "autoRefreshDebounce": 400
        }
    }
}
```

With `autoRefresh: true`, GeoLeaf reloads the data at the end of every map pan or zoom, passing the current viewport bbox. Only the visible data is displayed, without preloading the whole dataset.

**With authentication:**

```json
{
    "data": {
        "ogcApi": {
            "url": "https://secure.api.com/collections/parcels/items",
            "headers": { "Authorization": "Bearer YOUR_TOKEN" },
            "maxFeatures": 10000
        }
    }
}
```

**Through `GeoLeaf.Utils.wktToGeoJSON()`:**

If an OGC API Features endpoint returns geometries in WKT format (some non-conforming implementations do), GeoLeaf converts them automatically. The function is also available publicly:

```javascript
const geom = GeoLeaf.Utils.wktToGeoJSON("POINT(2.3522 48.8566)");
// → { type: "Point", coordinates: [2.3522, 48.8566] }

const polygon = GeoLeaf.Utils.wktToGeoJSON("POLYGON((0 0, 4 0, 4 4, 0 4, 0 0))");
// → { type: "Polygon", coordinates: [[[0,0],[4,0],[4,4],[0,4],[0,0]]] }
```

### 8.3 Offline Mode

The offline engine is in `@geoleaf/core`. It loads when both `modules.pwa.enabled` and
`modules.offline.enabled` are `true`, and holds the downloaded data and the queue of edits made
offline — see the [offline write cycle](OFFLINE_WRITE_CYCLE.md). The download window and the cache
button come from the `@geoleaf-plugins/offline-ui` plugin.

```javascript
// Verify the offline-ui plugin is loaded
const isLoaded = GeoLeaf.plugins.isLoaded("offline-ui");
console.log("offline-ui loaded:", isLoaded);
```

### 8.4 Custom Themes (CSS)

Override the default styles by loading a custom CSS file after geoleaf-main.min.css:

```html
<link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf-main.min.css"
/>
<link rel="stylesheet" href="/my-custom-theme.css" />
```

```css
/* The accent, from which the interface derives the rest */
:root {
    --gl-palette-light: #0f766e; /* carries white text */
    --gl-palette-dark: #5eead4; /* carries dark text */
}
```

### 8.5 Events API

GeoLeaf uses the `GeoLeaf.Events` event bus (`CustomEvent` dispatched on `document`).

```javascript
// Feature events
GeoLeaf.Events.on("geoleaf:feature:click", (e) => {
    console.log("Clicked:", e.detail.layerId, e.detail.featureId);
});

// Layer events
GeoLeaf.Events.on("geoleaf:layer:toggle", (e) => {
    console.log("Layer:", e.detail.layerId, "visible:", e.detail.visible);
});

// Theme events
GeoLeaf.Events.on("geoleaf:theme:applied", (e) => {
    // layerCount leaves out the layers that did not load.
    console.log("Theme applied:", e.detail.themeName, e.detail.layerCount);
});

// Filter events
GeoLeaf.Events.on("geoleaf:filter:apply", (e) => {
    console.log("Active filters:", e.detail.activeCount);
});

// One-time listener
GeoLeaf.Events.once("geoleaf:app:ready", () => {
    console.log("App is ready!");
});

// Remove listener
const handler = (e) => console.log(e.detail);
GeoLeaf.Events.on("geoleaf:feature:click", handler);
GeoLeaf.Events.off("geoleaf:feature:click", handler);
```

See [EVENTS_API.md](EVENTS_API.md) for the events of the core; those of a plugin are in its own guide.

### 8.6 Data Import/Export

The table can export the current selection:

::: info

The data table has been moved out of the core into the MIT plugin `@geoleaf-plugins/table`. It
loads through its own script (after `@geoleaf/core`); `GeoLeaf.Table` becomes available once the
plugin is loaded.

:::

```javascript
// Export the current table selection (CSV/GeoJSON)
GeoLeaf.Table.exportSelection();
```

To import points, write to the **layer** that carries them — since v3.0.0 a POI is a feature of an
ordinary GeoJSON point layer:

```javascript
// Import points from a JSON file into an existing point layer
const fileInput = document.querySelector("#file-input");
fileInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    const text = await file.text();
    const collection = JSON.parse(text); // a FeatureCollection
    GeoLeaf.Layers.setData("mes-points", collection.features);
});
```

### 8.7 Importing geographic files (plugin)

To import **GPX, KML/KMZ, CSV or TopoJSON** files straight into the map, use the `@geoleaf-plugins/file-import` plugin (MIT):

```javascript
import "@geoleaf/core";
import "@geoleaf-plugins/file-import";

// Convert a file to GeoJSON
const { data: geojson } = await GeoLeaf.FileImport.convert(file); // format detected automatically

// Import and display it directly as a layer
await GeoLeaf.FileImport.importAsLayer(file, { layerId: "user-import" });
```

For **FlatGeobuf** data (streaming with spatial filtering):

```javascript
import "@geoleaf-plugins/flatgeobuf";

// Bounding-box loading (HTTP Range — only the area is downloaded)
const { data: geojson } = await GeoLeaf.FlatGeobuf.loadBbox("https://example.com/data.fgb", {
    minX: 2.2,
    minY: 48.8,
    maxX: 2.5,
    maxY: 49.0,
});
```

See [PLUGIN_CONFIGURATION_GUIDE.md](PLUGIN_CONFIGURATION_GUIDE.md) → the "Plugin File Import" and "Plugin FlatGeobuf" sections for the full option list.

---

## 9. Troubleshooting

### Common problems

#### 9.1 The map does not appear

**Symptoms:** blank space where the map should be

**Solutions:**

1. Check that the `#map` div has an explicit height in CSS:

    ```css
    #map {
        height: 600px;
    }
    ```

2. Make sure both the MapLibre GL JS **and** the GeoLeaf stylesheets are loaded
3. Check the browser console for errors (F12)
4. Make sure the container id matches `mapId` in the configuration
5. Check that WebGL 2 is supported: `console.log(!!window.WebGL2RenderingContext)`

#### 9.2 POIs not displayed

**Symptoms:** the map is visible but there are no markers

**Solutions:**

1. Check that the coordinates use the `[longitude, latitude]` order (MapLibre GL JS convention)
2. Check that the POI category matches a taxonomy category
3. Make sure the layer is enabled in the layer manager
4. Check that the current scale falls inside the layer's `scaleConfig` range — and that its bounds really are **scale denominators** (`1:X`), not zoom levels: this is the most frequent confusion, and it makes the layer invisible at every zoom

#### 9.3 Profile not loaded

**Symptoms:** a "Failed to load profile" error in the console

**Solutions:**

1. Check `profilesBasePath` in geoleaf.config.json
2. Make sure `profile.json` exists in the profile directory
3. Check that the paths inside `profile.json` are correct
4. Make sure the JSON files are valid (JSONLint.com)
5. Check for 404 errors in the DevTools Network tab

#### 9.4 Labels not displayed

**Solutions:**

1. Check `label.enabled: true` in the layer style file
2. Check that the zoom falls inside the `labelScale` range
3. Enable the label button in the layer manager
4. To show them on load, set `label.visibleByDefault: true` in the style file — absent, they stay
   hidden until the labels button is pressed, unless a plugin asks for them

#### 9.5 Cache not working

**Solutions:**

1. Check that the `@geoleaf-plugins/offline-ui` plugin is loaded
2. Check that the browser supports IndexedDB
3. Check that the browser storage quota is not exceeded
4. Make sure HTTPS is used
5. Private/Incognito mode can disable the cache in some browsers

### Debug mode

`debug` is a key of the configuration `GeoLeaf.boot()` loads (§5.1) — passed to `GeoLeaf.init()`, it
is ignored without a word:

```javascript
GeoLeaf.boot({
    config: {
        debug: true,
        data: { activeProfile: "reunion", profilesBasePath: "/profiles/" },
    },
});
```

---

## 10. Next Steps

### Documentation

- **[Profile JSON Reference](PROFILE_JSON_REFERENCE.md)** — reading guide of a profile's JSON files
- **[Quickstart Tutorial](QUICKSTART_TUTORIAL.md)** — a profile built step by step
- **[Events API](EVENTS_API.md)** — the events GeoLeaf dispatches
- **[Cookbook](COOKBOOK.md)** — practical recipes
- **[usage-cdn.md](usage-cdn.md)** — CDN and NPM loading

### Examples

- **Demo application** — run `npm run build` then `npm run build:deploy` to reach the demo
- **Profile examples** — see `profiles/README.md` for the five demonstration profiles

### Community

- **[GitHub Repository](https://github.com/geoleaf/geoleaf-js)** — source code, issues, discussions
- **Contact:** Mattieu Pottier — contact@geoleaf.dev

---

<p align="center">
<strong>Need help?</strong><br>
See the <a href="COOKBOOK.md">Cookbook</a> · Report <a href="https://github.com/geoleaf/geoleaf-js/issues">Issues</a> · Read the <a href="CONTRIBUTING.md">Contributing Guide</a>
</p>
