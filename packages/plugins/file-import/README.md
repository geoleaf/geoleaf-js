# @geoleaf-plugins/file-import

GeoLeaf plugin that converts common geospatial file formats — **GPX, KML, KMZ, CSV, TSV, TopoJSON** — to GeoJSON entirely in the browser, with an optional helper to add the result as a map layer. No server, no SIG software.

- **MIT License** — public registry (npmjs.org)
- Requires `@geoleaf/core` loaded before this plugin
- ESM only — no CommonJS/UMD
- **No runtime configuration** (Plugin Contract v1, INV-CONFIG without object)

---

## Installation

```bash
npm install @geoleaf-plugins/file-import
```

Load in your HTML **after** `@geoleaf/core` and **before** `GeoLeaf.boot()`:

```html
<script
    type="module"
    src="node_modules/@geoleaf-plugins/file-import/dist/geoleaf-file-import.plugin.js"
></script>
```

The plugin is **API-only**: it mounts the `GeoLeaf.FileImport` namespace at load and exposes no UI. The host application provides the file picker (an `<input type="file">` or a drag-and-drop zone) and calls the API.

---

## Quick start

```html
<input type="file" id="import" accept=".gpx,.kml,.kmz,.csv,.tsv,.topojson" />
<script type="module">
    document.getElementById("import").addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Parcours 1 — convert and add as a map layer
        await GeoLeaf.FileImport.importAsLayer(file, { layerName: file.name });

        // Parcours 2 — convert only, handle the GeoJSON yourself
        const { data, warnings } = await GeoLeaf.FileImport.convert(file);
        console.log(`${data.features.length} features`, warnings);
    });
</script>
```

---

## Supported formats

| Extension   | Format                               | Library            | Geometry produced                               |
| ----------- | ------------------------------------ | ------------------ | ----------------------------------------------- |
| `.gpx`      | GPS Exchange Format (GPX 1.0/1.1)    | native `DOMParser` | Points (waypoints), LineStrings (tracks/routes) |
| `.kml`      | Keyhole Markup Language (KML 2.2)    | `@tmcw/togeojson`  | Points, LineStrings, Polygons                   |
| `.kmz`      | Zipped KML (ZIP containing a `.kml`) | `fflate` + KML     | Same as KML                                     |
| `.csv`      | Comma- (or auto-delimiter) separated | `papaparse`        | Points (lat/lng columns or WKT `POINT`)         |
| `.tsv`      | Tab-separated values                 | `papaparse`        | Points                                          |
| `.topojson` | TopoJSON (shared topology)           | `topojson-client`  | Points, LineStrings, Polygons                   |

- Format detection is **by file extension** (case-insensitive) — there is no content sniffing.
- Conversion is **resilient**: non-fatal issues produce `warnings` without aborting. If **zero** features are extracted, `importAsLayer()` throws rather than adding an empty layer.
- **CSV separators** are recognised together: the column separator (`,` `;` tab `|`) is the one that makes the geographic columns appear in the header, and decimals are read after a point **or a comma** — `4,9372;-52,3260`, as a French spreadsheet writes it. When the coordinates use decimal commas, so do the other numbers of the file. A row where commas separate both the columns and the decimals is ambiguous: it is **skipped with a warning**, never placed by guesswork.
- **Coordinates outside the globe** are skipped with a warning that names them: they are usually projected (Lambert-93, UTM…) and the file has to be converted to longitude and latitude (WGS 84, EPSG:4326) first. The plugin does not reproject.
- **Text encoding**: UTF-8, UTF-16 with a byte-order mark, or the encoding an XML file declares. A file that is none of these is read as Windows-1252, with a warning.
- **KMZ size limit**: 50 MB once decompressed, and 5 MB for the compressed `.kml` entry (zip-bomb protection); beyond either, the archive is rejected with a warning.
- **CSV/TSV size limit**: 2 000 columns and 5 000 000 cells (rows times columns); beyond either, the file is rejected with a warning.
- **KML nesting**: a file that puts a `Placemark` inside another, or nests elements deeper than 64 levels outside its folders, is rejected with a warning.
- **TopoJSON limit**: 2 000 000 vertices once the shared arcs are expanded. Arcs are cited by whole numbers, as the format requires; any other reference makes the file rejected with a warning.

---

## Public API (`GeoLeaf.FileImport`)

### `convert(file)`

Detects the format by extension and converts the file to GeoJSON. Never rejects — returns an empty `FeatureCollection` with `warnings` on an unsupported/empty file.

```typescript
function convert(file: File): Promise<{
    data: GeoJSON.FeatureCollection;
    warnings: string[];
    issues?: { code: string; params: Record<string, string> }[];
}>;
```

`warnings` are English sentences. `issues` says the same things, in the same order, as stable codes and values (`{ code: "rowProjected", params: { row: "3", … } }`), for a host that words them in its own language; a registered converter that gives warnings alone leaves it out.

### `importAsLayer(file, options?)`

Converts the file (via `convert`) then renders it on the map through the core map adapter (`GeoLeaf.Core.getMap().addGeoJSONLayer`): a GeoJSON source and fill/line/circle sub-layers are created. Returns the layer id (auto-generated when `layerId` is omitted). Throws if no feature is extracted or if the map adapter is unavailable. See [Limitations](#limitations).

```typescript
interface ImportLayerOptions {
    layerId?: string; // auto-generated if omitted
    layerName?: string; // defaults to the file name
    visible?: boolean; // default true
    cluster?: boolean; // default false
    style?: Record<string, unknown>; // flat style keys (color, fillColor, weight…), over a readable default
}

function importAsLayer(file: File, options?: ImportLayerOptions): Promise<string>;
```

### `getSupportedFormats()`

Returns the registered extensions (native + custom).

```typescript
function getSupportedFormats(): string[]; // e.g. [".gpx", ".kml", ".kmz", ".csv", ".tsv", ".topojson"]
```

### `registerConverter(ext, converter)`

Registers a custom converter for an extension (e.g. `.geojsonl`). The extension is normalised to lowercase and replaces any existing handler. Every extension but `.kmz` receives the file as decoded text: a binary format cannot be registered under another extension. A converter registered for `.kmz` receives its bytes (`ArrayBuffer`) and replaces the built-in decompression. The built-in KMZ path converts the KML inside with whatever is registered for `.kml`. A converter that throws or rejects never makes `convert()` throw: its message comes back as a warning.

```typescript
interface IFileConverter {
    readonly formatName: string;
    convert(
        input: string | ArrayBuffer
    ):
        | { data: GeoJSON.FeatureCollection; warnings: string[] }
        | Promise<{ data: GeoJSON.FeatureCollection; warnings: string[] }>;
}

function registerConverter(ext: string, converter: IFileConverter): void;
```

---

## Limitations

- **`importAsLayer()` renders on the map but is not added to the layer-manager panel.** It draws the converted GeoJSON via the core map adapter (`GeoLeaf.Core.getMap().addGeoJSONLayer`) — a source plus fill/line/circle sub-layers — but does not register the layer in the layer-manager UI. For a layer listed and toggleable there, use `convert()`, then `GeoLeaf.Layers.create({ id, label, inlineData })` with the collection it returns.
- **CSV/TSV** produce **Point** geometries only — from `lat`/`lng` (or `x`/`y`) columns, or a WKT column restricted to `POINT(...)`.
- **KMZ** reads the first `.kml` entry of the archive; embedded raster overlays (`GroundOverlay`) are not vectorised (a warning is emitted).

---

## Bundle budget

| Part          | Size (gzip) |
| ------------- | ----------- |
| Plugin bundle | ~20 KB      |

`@tmcw/togeojson`, `papaparse`, `topojson-client` and `fflate` are bundled inline. The only peer dependency is `@geoleaf/core`.

---

## MIT License

Copyright © 2026 Mattieu Pottier. See [LICENSE](LICENSE) for details.
