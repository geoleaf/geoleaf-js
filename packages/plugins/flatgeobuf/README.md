# @geoleaf-plugins/flatgeobuf

GeoLeaf plugin for loading [FlatGeobuf](https://flatgeobuf.org/) files as interactive map layers.
Supports full-file loading and **HTTP Range spatial filtering** via the FGB R-tree spatial index.

- **MIT License** — public registry (npmjs.org)
- Requires `@geoleaf/core` loaded before this plugin
- ESM only — no CommonJS/UMD

---

## Installation

```bash
npm install @geoleaf-plugins/flatgeobuf
```

Load in your HTML after `@geoleaf/core`:

```html
<script
    type="module"
    src="node_modules/@geoleaf-plugins/flatgeobuf/dist/geoleaf-flatgeobuf.plugin.js"
></script>
```

---

## Declarative JSON configuration

The recommended way to integrate FlatGeobuf layers in GeoLeaf profiles is via declarative JSON configuration. Each layer config file declares `"plugin": "flatgeobuf"` and a `data` block. A single call to `loadLayerFromConfig()` handles routing to the correct loading strategy.

### Schema `FgbLayerJsonConfig`

```typescript
interface FgbLayerJsonConfig {
    id: string; // Layer ID used as MapLibre source/layer ID
    label?: string; // Human-readable name shown in the UI
    plugin: "flatgeobuf"; // Required — identifies the plugin
    data: {
        url: string; // URL to the .fgb file (absolute or relative to profile root)
        bbox?: [
            // Optional: [W, S, E, N] bounding box filter
            number, //   minLng (West)
            number, //   minLat (South)
            number, //   maxLng (East)
            number, //   maxLat (North)
        ];
        limit?: number; // Max features to load (default: 100 000)
        autoRefresh?: boolean; // Re-fetch on viewport change (default: false)
        debounceMs?: number; // Debounce delay for auto-refresh (default: 300 ms)
    };
    defaultVisible?: boolean; // Initial layer visibility (default: true)
    cluster?: boolean; // Enable point clustering (default: false)
}
```

When `data.bbox` is set, the plugin uses the FGB spatial index and HTTP Range requests to fetch only features within the bounding box — minimising transferred bytes. When absent, the complete file is streamed.

### Example 1 — zones_desserte (bbox + auto-refresh)

Profile — the path below is an illustration; substitute your own profile name:
`profiles/<your-profile>/layers/zones_desserte/zones_desserte_config.json`

```json
{
    "id": "zones_desserte",
    "label": "Zones de desserte SNCF",
    "plugin": "flatgeobuf",
    "zIndex": 30,
    "geometry": "polygon",
    "data": {
        "url": "data/zones_desserte_sncf.fgb",
        "bbox": [2.225, 41.362, 8.227, 51.089],
        "limit": 1000,
        "autoRefresh": true,
        "debounceMs": 500
    },
    "defaultVisible": false
}
```

Loading this config from your initialisation code:

```javascript
const layerId = await GeoLeaf.FlatGeobuf.loadLayerFromConfig(config);
// Loads features within bbox via HTTP Range, then re-fetches on every map pan/zoom
```

Verify the spatial filtering is active: open DevTools → Network → filter `.fgb` → check that the response has a `Content-Range` header.

### Example 2 — lacs (local file, no bbox)

Profile: `profiles/europe/layers/lacs/lacs_config.json`

```json
{
    "id": "lacs",
    "label": "Grands lacs (FlatGeobuf)",
    "plugin": "flatgeobuf",
    "zIndex": 55,
    "geometry": "polygon",
    "data": {
        "url": "layers/lacs/data/lacs.fgb",
        "limit": 5000,
        "autoRefresh": false
    }
}
```

```javascript
const layerId = await GeoLeaf.FlatGeobuf.loadLayerFromConfig(config);
// Streams the complete .fgb file — no bbox filtering
```

### FlatGeobuf vs GeoJSON size

No comparison table is given here, because the ratio depends entirely on your data. Measure it on
your own layers:

```bash
ls -l <layer>/data/*.geojson <layer>/data/*.fgb
```

> **Important** — Compare **equivalent geometry**. A `.fgb` generated before its GeoJSON source was
> simplified will be larger than the source, and the comparison then measures the simplification
> rather than the format.

The FlatGeobuf gain is real on large polygon datasets at equivalent geometry, but the genuine
benefit is the spatial index plus HTTP Range requests: they transfer only the features intersecting
the current view, which no GeoJSON can do.

---

## Two kinds of FlatGeobuf layer

**A layer a profile declares** (`"plugin": "flatgeobuf"`) is a layer like any other. The plugin
reads the file and hands its features to the core, which loads them as a layer of its own: it
takes its style from the `styles` block of its configuration, is listed in the layer manager, the
legend and the table, answers `GeoLeaf.Layers.hasLayer(id)` and `getFeatureCount(id)`, and a theme
shows or hides it. This needs `@geoleaf/core` 3.32.0 or later.

The store holds what was read, not the file: with `limit` or `bbox`, the table and the search see
the loaded features only.

**A layer drawn through the API below** (`loadAsLayer`, `loadBboxAsLayer`, `loadLayerFromConfig`),
and a declared layer with both `bbox` and `autoRefresh`, is a **drawing, not a data layer**. It
reaches the map through the adapter and is not entered in the core's layer store, so nothing that
reads that store sees it:

- `GeoLeaf.Layers.hasLayer(id)` answers `false`, `getFeatureCount(id)` answers `0`, and the layer
  is absent from `listLayerIds()`;
- it is not listed in the layer manager panel, and cannot be switched off from the interface;
- the table, the filter and the legend ignore it, and no theme hides it;
- a refresh on map move emits no `geoleaf:layer:updated`.

Removing such a layer is done on the adapter that drew it —
`GeoLeaf.Core.getMap().removeLayer(id)`. A layer loaded with `autoRefresh` stops refreshing
with it: at the next map move the plugin finds the layer gone and removes its listener, without
fetching. When two refreshes overlap, only the answer to the latest one is drawn.

## Programmatic API

Four lower-level functions are also available for direct use:

### `load(url, options?)`

Loads a complete FlatGeobuf file and returns a GeoJSON FeatureCollection.

```typescript
const result = await GeoLeaf.FlatGeobuf.load("https://example.com/data.fgb", { maxFeatures: 5000 });
console.log(result.featureCount); // number of features loaded
console.log(result.data); // GeoJSON FeatureCollection
```

### `loadBbox(url, bbox, options?)`

Loads features filtered by bounding box using FGB spatial index + HTTP Range requests.

```typescript
const result = await GeoLeaf.FlatGeobuf.loadBbox(
    "https://example.com/data.fgb",
    { minX: 2.225, minY: 41.362, maxX: 8.227, maxY: 51.089 },
    { maxFeatures: 1000 }
);
```

### `loadAsLayer(url, options?)`

Loads a complete FlatGeobuf file and adds it as a GeoJSON layer on the map. The layer is painted
with a default style — a contrasted outline over a translucent fill, readable on light and dark
maps; the options offer no style of their own. `loadBboxAsLayer` paints the same way.

```typescript
const layerId = await GeoLeaf.FlatGeobuf.loadAsLayer("https://example.com/data.fgb", {
    layerId: "my-layer",
    layerName: "My Dataset",
    visible: true,
});
```

### `loadBboxAsLayer(url, bbox, options?)`

Loads bbox-filtered features and adds them as a layer. Optionally refreshes on viewport change.

```typescript
const layerId = await GeoLeaf.FlatGeobuf.loadBboxAsLayer(
    "https://example.com/data.fgb",
    { minX: -5, minY: 41, maxX: 10, maxY: 51 },
    {
        layerId: "live-layer",
        autoRefresh: true, // Re-fetch on map pan/zoom
        debounceMs: 300,
        maxFeatures: 2000,
    }
);
```

### `loadLayerFromConfig(config)`

Parses a declarative JSON config object (see [Declarative JSON configuration](#declarative-json-configuration)) and delegates to `loadAsLayer` or `loadBboxAsLayer` based on whether `data.bbox` is set.

```typescript
const layerId = await GeoLeaf.FlatGeobuf.loadLayerFromConfig({
    id: "my-layer",
    label: "My FGB Layer",
    plugin: "flatgeobuf",
    data: {
        url: "path/to/data.fgb",
        bbox: [-5, 41, 10, 51],
        limit: 1000,
        autoRefresh: true,
    },
});
```

---

## Types

```typescript
interface FgbBbox {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

interface FgbLoadOptions {
    maxFeatures?: number; // Default: 100 000
    maxBytes?: number; // Default: 52 428 800 (50 MB) — bytes read, whole file or ranges together
    signal?: AbortSignal;
    onHeader?: (meta: Record<string, unknown>) => void;
}

interface FgbBboxOptions extends FgbLoadOptions {
    autoRefresh?: boolean;
    debounceMs?: number; // Default: 300
}

interface FgbLayerOptions extends FgbBboxOptions {
    layerId?: string;
    layerName?: string;
    visible?: boolean; // Default: true
    cluster?: boolean; // Default: false
}

interface FgbLoadResult {
    data: FeatureCollection;
    featureCount: number;
    headerMeta?: Record<string, unknown>;
}
```

### When a file is refused

A load rejects with a `FgbRefusedError`, whose `code` says why: `not-flatgeobuf`, `header-size`,
`malformed-header` or `empty-index` (a header no reader survives), `too-large` (more than
`maxBytes`, every range of a bbox load taken together), `range-ignored` (bbox mode, on a host that
does not serve byte ranges), `malformed-geometry` (rings that do not match the vertices, parts
nested deeper than 8 levels, or counts larger than the file) and `too-many-vertices` (more than
5 000 000 vertices once unfolded; a `maxBytes` above 80 000 000 raises it, one vertex per 16 bytes;
or one feature that unfolds into more than four times its own bytes, by naming the same part again and again).

---

## Converting GeoJSON to FlatGeobuf

> **Important** — Spatial index required for bbox / HTTP Range mode. Bbox filtering (`loadBbox`,
> `loadBboxAsLayer`, declarative `data.bbox`, `autoRefresh`) needs the file's R-tree spatial index.
> **The `flatgeobuf` npm `serialize()` does NOT write an index** (it sets `indexNodeSize = 0`) —
> files produced that way support full-file `load()` only, and bbox mode throws _"No index found,
> cannot read features filtered by bbox"_. To produce an **indexed** `.fgb`, use **GDAL** (the
> FlatGeobuf driver writes the index by default):

```bash
# Recommended — produces an indexed .fgb usable for bbox / HTTP Range filtering
ogr2ogr -f FlatGeobuf -lco SPATIAL_INDEX=YES out.fgb in.geojson
# (re-index an existing index-less .fgb the same way: ogr2ogr ... out.fgb in.fgb)
```

Verify the index is present (`indexNodeSize` must be > 0):

```javascript
import { readFileSync } from "fs";
import { ByteBuffer } from "flatbuffers";
import { fromByteBuffer } from "flatgeobuf/lib/mjs/header-meta.js";
import { magicbytes } from "flatgeobuf/lib/mjs/constants.js";
const h = fromByteBuffer(
    new ByteBuffer(new Uint8Array(readFileSync("out.fgb")).subarray(magicbytes.length))
);
console.log("indexNodeSize =", h.indexNodeSize); // > 0 → indexed
```

The JS `serialize()` is still fine for **full-file** datasets (no bbox):

```javascript
import { readFileSync, writeFileSync } from "fs";
import { serialize } from "flatgeobuf/lib/mjs/geojson.js";
const geojson = JSON.parse(readFileSync("data.geojson", "utf8"));
writeFileSync("data.fgb", Buffer.from(serialize(geojson))); // full-file load() only — no index
```

> The server hosting `.fgb` files must support HTTP Range requests (206 Partial Content)
> for bbox filtering to work. Most static file servers (Nginx, Apache, S3, GitHub Pages) support this by default.

---

## License

MIT — © 2026 Mattieu Pottier
