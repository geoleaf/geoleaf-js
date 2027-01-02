# @geoleaf-plugins/cog

GeoLeaf plugin for displaying [Cloud Optimized GeoTIFF](https://www.cogeo.org/) (COG)
raster files on a MapLibre GL map. From a single HTTP/HTTPS URL pointing to a `.tif`/`.tiff`,
the plugin reads the file's headers via HTTP Range requests, decodes the needed pixels with
[`geotiff.js`](https://geotiffjs.github.io/), and injects the result as a georeferenced
MapLibre **image** source + **raster** layer.

- **MIT** — published on npmjs.org
- Requires `@geoleaf/core` loaded before this plugin
- ESM only — no CommonJS/UMD
- No module configuration: the API is available on `GeoLeaf.COG` as soon as the plugin loads,
  and a layer configuration may name the plugin (see _Declared in a profile_)

---

## Installation

```bash
npm install @geoleaf-plugins/cog
```

Load in your HTML **after** `@geoleaf/core` and **before** `GeoLeaf.boot()`:

```html
<script type="module" src="node_modules/@geoleaf-plugins/cog/dist/geoleaf-cog.plugin.js"></script>
```

The core must be present and initialised first; no other plugin is required (`requires: []`).

---

## API — `GeoLeaf.COG.*`

The public API is intentionally minimal: three functions.

### `addLayer(url, map, options?)`

Loads a COG, decodes it, and adds it to the map. Returns a handle for later updates/removal.

```typescript
// The engine map behind the adapter — `getMap()` is `null` before a map exists.
const map = GeoLeaf.Core.getMap()?.getNativeMap?.() as maplibregl.Map;
const handle = await GeoLeaf.COG.addLayer("https://example.com/imagery.tif", map, {
    opacity: 0.8,
});

handle.id; // layer id
await handle.update({ opacity: 0.4 }); // re-render with new options
handle.remove(); // remove the layer
```

The full pipeline runs on each `addLayer()` / `handle.update()`: validate URL → read headers
(`getCogInfo`) → select overview → fetch rasters → decode to Canvas → image → layer. Only the
`CogInfo` metadata is kept: `update()` does not call `getCogInfo()` again, but it opens the file
again to read the pixels, headers included.

**Where the image goes.** On the map the GeoLeaf core drives, with a core that holds image
layers (`@geoleaf/core` ≥ 3.27.0, full preset), the image becomes a **layer of the map**, created
through `GeoLeaf.Layers.create` with a `data.raster` block of kind `image`: it is ranked by
`zIndex` among the data layers, listed in the layer manager under `label` with its opacity
slider, and kept across a basemap switch. Its engine ids are the core's (`gl-src-<id>`,
`gl-<id>-raster`), not `handle.id`. On any other map, or with an older core, the image is added
on top of the map's layers as an `image` source and a `raster` layer, both under `handle.id`.

### Declared in a profile

A layer configuration that names the plugin is loaded with no code, by the loader the plugin
registers (`GeoLeaf.plugins.registerLayerLoader("cog", …)`): the image becomes a layer of the
GeoLeaf map, at its `zIndex`, under its `label`. `data.url` must be absolute (http or https).

```json
{
    "id": "orthophoto",
    "label": "Orthophoto",
    "zIndex": 30,
    "plugin": "cog",
    "data": { "url": "https://example.com/imagery.tif" }
}
```

A single-band image (a relief, a temperature) takes its colours from `colorMap`, the same key and
the same 256-entry table as the `addLayer` option: the lowest value of the image takes entry 0,
the highest entry 255. Absent, the image is drawn in greyscale.

```json
{
    "id": "relief",
    "plugin": "cog",
    "colorMap": [[74, 124, 89, 255], "… 256 entries [r, g, b, a] in all …", [255, 255, 255, 255]],
    "data": { "url": "https://example.com/relief.tif" }
}
```

Each entry is four integers from 0 to 255. A table of another shape fails the profile's
validation, and the plugin refuses the layer at load with a `TypeError` that names it. The other
`addLayer` options (`opacity`, `overview`, `bands`, `nodata`) are not read from a profile.

### `getInfo(url, options?)`

Reads COG metadata without downloading any pixels (TIFF headers only).

```typescript
const info = await GeoLeaf.COG.getInfo("https://example.com/imagery.tif");
// { url, bounds: [W, S, E, N], width, height, bandCount, nodata, overviewCount, epsg }
```

### `removeLayer(map, layerId)`

Removes a COG layer — from the GeoLeaf layers when the core holds it, otherwise its source and
layer from the map. Safe to call even if already removed.

```typescript
GeoLeaf.COG.removeLayer(map, handle.id);
```

---

## Options (`addLayer`)

All optional — only the URL is required.

| Option        | Type                                | Default                     | Description                                         |
| ------------- | ----------------------------------- | --------------------------- | --------------------------------------------------- |
| `id`          | `string`                            | `cog-layer-{timestamp}-{n}` | Explicit source/layer id                            |
| `opacity`     | `number`                            | `1`                         | Raster opacity (0–1)                                |
| `overview`    | `"auto" \| number`                  | `"auto"`                    | Overview index, or auto-select from viewport width  |
| `bands`       | `[n]` or `[r, g, b]` (**1-based**)  | first bands                 | Band selection (grayscale or RGB / false color)     |
| `colorMap`    | `Array<[r, g, b, a]>` (256 entries) | grayscale                   | LUT applied to single-band rendering                |
| `nodata`      | `number`                            | value from file metadata    | Pixels equal to this value are rendered transparent |
| `maxBytes`    | `number`                            | `52428800` (50 MB)          | Memory guard before fetching rasters                |
| `signal`      | `AbortSignal`                       | —                           | Cancels an in-flight load                           |
| `zIndex`      | `number`                            | `0`                         | Rank among the layers, on the GeoLeaf map           |
| `label`       | `string`                            | the layer id                | Name in the layer manager, on the GeoLeaf map       |
| `attribution` | `string`                            | —                           | Credit of the data, on the GeoLeaf map              |
| `licence`     | `string`                            | —                           | Licence, shown after the credit, on the GeoLeaf map |

```typescript
// False-color CIR (NIR/Red/Green) on a multi-spectral COG:
await GeoLeaf.COG.addLayer(url, map, { bands: [8, 4, 3] });

// Single-band DEM with a color palette:
await GeoLeaf.COG.addLayer(url, map, { bands: [1], colorMap: my256ColorLut });
```

---

## Types

```typescript
interface CogInfo {
    url: string;
    bounds: [number, number, number, number]; // [west, south, east, north] WGS84
    width: number;
    height: number;
    bandCount: number; // 1 = grayscale, 3 = RGB, 4 = RGBA
    nodata: number | null;
    overviewCount: number;
    epsg: number | null; // e.g. 4326, 3857, 32631
}

interface CogLoadOptions {
    signal?: AbortSignal;
    maxBytes?: number; // default 52 428 800 (50 MB)
}

interface CogLayerOptions extends CogLoadOptions {
    id?: string;
    opacity?: number; // default 1
    overview?: "auto" | number; // default "auto"
    bands?: [number, number, number] | [number]; // 1-based
    colorMap?: Array<[number, number, number, number]>; // 256 RGBA entries
    nodata?: number;
}

interface CogLayerHandle {
    id: string;
    remove(): void;
    update(opts: Partial<CogLayerOptions>): Promise<void>;
}
```

---

## Constraints

- **HTTP/HTTPS only** — `file://` and relative URLs are rejected with a `TypeError`.
- **CORS required** — the COG host must send `Access-Control-Allow-Origin`; the browser blocks
  cross-origin reads otherwise.
- **Projection** — the plugin does **not** reproject pixels. Serve COGs in EPSG:4326 or
  EPSG:3857: the bounds of a Web Mercator file are converted to WGS 84 degrees, and a file in
  any other projected system is refused with an error that names it (`getInfo()` still
  describes it, with bounds in the units of the file).
- **Static image, not dynamic tiling** — the layer is a single PNG injected into MapLibre; it is
  not re-rendered on zoom. For XYZ dynamic tiling use a server (Titiler, GeoServer).
- **Overviews recommended** — internal TIFF overviews (COG/GDAL) keep loads small. A non-tiled
  GeoTIFF still works but reads the full image.
- **Memory guard** — `maxBytes` (50 MB default) caps a single raster fetch; raise it for large
  overviews or use a higher overview index.
- **Hostile files** — a file is refused with a `CogRefusedError` (its `code` says why) when its
  images cite each other in a loop, when its fields announce more values than `maxBytes` holds
  (16 MB at least), when a block declares more bytes than its pixels need, or when a Deflate, LZW or PackBits block inflates past its own size.

---

## Licence

MIT — © 2026 Mattieu Pottier. See [LICENSE](./LICENSE).
