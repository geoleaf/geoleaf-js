# @geoleaf-plugins/print

GeoLeaf plugin for exporting an interactive map at a controlled scale to a paper format (A4, A3) as a PDF or JPG file at 300 DPI, ready to print.

- **MIT License** — public registry (npmjs.org)
- Requires `@geoleaf/core` loaded before this plugin
- ESM only — no CommonJS/UMD
- jsPDF loaded lazily (~100 KB gzip) — when the print panel opens, never at boot, so that a PDF can be exported once the network is gone

---

## Installation

```bash
npm install @geoleaf-plugins/print
```

Load in your HTML after `@geoleaf/core`:

```html
<script
    type="module"
    src="node_modules/@geoleaf-plugins/print/dist/geoleaf-print.plugin.js"
></script>
```

---

## Quick start

Once the plugin is loaded, it offers one function to the menu, `print.panel` (tab "Share" of the
default menu). The interactive flow is:

1. **Set the scale** — zoom the map to the desired scale.
2. **Open Print** — the panel opens on the current view, with a preview of the page. A frame on the map shows what the page holds; it follows the map and takes no press.
3. **Choose another area, if you wish** — **Choose the area on the map** starts a tool: click-drag to draw a rectangle, adjust its corners, move it by its inside. The preview follows each release. On a phone the panel leaves the map free meanwhile, then comes back.
   Without a pointer, when the core's `map-access` capability is in the bundle: **Enter the area**, then take the current view, or designate two corners. **Finish** or **Escape** ends the choice.
4. **Set the page** — the scale is locked (padlock indicator); choose the paper format (A4 / A3); tick Legend, Scale bar, North arrow; fill in title and description. The credit of the basemap on screen is printed in the footer, before the description. The legend takes the height it needs, every layer under its name; the map gives it up, the scale does not change.
5. **Export** — click **PDF** or **JPG**; the file is downloaded, named after the title.

---

## Public API

### `GeoLeaf.Print.openPrintFlow(opts?)`

Opens the print panel on the current view. One flow at a time: another one opened ends the first.

```typescript
function openPrintFlow(opts?: PrintFlowOptions): Promise<Blob | null>;

interface PrintFlowOptions {
    defaultFormat?: string; // "A4" | "A3" | … (default: from `modules.print`)
    includeLegend?: boolean;
    includeScale?: boolean;
    includeNorthArrow?: boolean;
    includeAnnotations?: boolean;
    title?: string; // Pre-filled title (default: the profile's label)
}
```

Resolves with the exported `Blob` when the user clicks PDF or JPG, or `null` when the panel is
closed first, or when the page has no map or no interface to show the panel in.

---

### `GeoLeaf.Print.captureExtent(bbox, opts)`

Re-renders the map off-screen on a geographic bounding box at high resolution.

```typescript
// Resolves `null`, with a warning in the console, when the capture fails.
function captureExtent(bbox: EmpriseBbox, opts?: CaptureOptions): Promise<CaptureResult | null>;

interface EmpriseBbox {
    minLng: number;
    minLat: number;
    maxLng: number;
    maxLat: number;
}

interface CaptureOptions {
    format?: string; // "A4" | "A3" | …
    orientation?: "portrait" | "landscape";
    dpi?: number; // default 300
    center?: [number, number]; // [lng, lat] — defaults to bbox center
    scaleDenominator?: number; // locked scale denominator
}

interface CaptureResult {
    canvas: HTMLCanvasElement;
    dataUrl: string;
    widthPx: number;
    heightPx: number;
    bbox: EmpriseBbox;
    scaleDenominator: number;
}
```

---

### `GeoLeaf.Print.captureViewport(opts?)`

Shortcut: captures an extent matching the current map viewport (A4 by default).

```typescript
function captureViewport(opts?: CaptureOptions): Promise<CaptureResult | null>;
```

---

### `GeoLeaf.Print.exportImage(opts)`

Composes the full page and exports as JPEG. Resolves `null`, with a warning in the console, when the capture or the export fails.

```typescript
function exportImage(opts: ExportOptions): Promise<Blob | null>;

interface ExportOptions {
    bbox?: EmpriseBbox; // explicit extent; omit to use current viewport
    format?: string; // "A4" | "A3" | …
    orientation?: "portrait" | "landscape";
    dpi?: number;
    title?: string;
    description?: string;
    includeLegend?: boolean;
    includeScale?: boolean;
    includeNorthArrow?: boolean;
    includeAnnotations?: boolean; // notes of @geoleaf-plugins/measure; default true
    quality?: number; // JPEG quality 0–1 (default: `modules.print.jpgQuality`)
    filename?: string;
}
```

---

### `GeoLeaf.Print.exportPDF(opts)`

Same as `exportImage` but produces a PDF. Loads jsPDF on first call, unless the print panel was opened before.

```typescript
function exportPDF(opts: ExportOptions): Promise<Blob | null>;
```

---

### `GeoLeaf.Print.registerExporter(format, fn, meta?)`

Adds a custom export format (e.g. PNG). The format name appears as a button in the panel if listed in `modules.print.exportFormats`. Without `meta.extension`, the file is saved as `.jpg`.

```typescript
function registerExporter(
    format: string,
    fn: ExporterFn,
    meta?: { extension?: string; label?: string }
): void;

type ExporterFn = (canvas: HTMLCanvasElement, opts: ComposedExportOpts) => Promise<Blob>;

// Example: add PNG export
GeoLeaf.Print.registerExporter(
    "png",
    async (canvas) => {
        return new Promise((resolve) => canvas.toBlob((b) => resolve(b!), "image/png"));
    },
    { extension: "png", label: "PNG" }
);
```

---

### `GeoLeaf.Print.registerPageFormat(name, def)`

Adds a custom paper format (e.g. A2, A1, A0, Letter).

```typescript
function registerPageFormat(name: string, def: PageFormatDef): void;

interface PageFormatDef {
    widthMm: number; // short side (portrait)
    heightMm: number; // long side (portrait)
    defaultMargins?: { top: number; right: number; bottom: number; left: number };
    computeZones(orientation: "portrait" | "landscape", opts: ZoneOptions): PageZones;
}

// Example: add A2
GeoLeaf.Print.registerPageFormat("A2", {
    widthMm: 420,
    heightMm: 594,
    computeZones(orientation, opts) {
        /* … */
    },
});
```

---

## Configuration (`modules.print`)

Add a `modules.print` block to your GeoLeaf profile JSON. All fields are optional.

> **Note** — plugin settings live under `modules.print` (Plugin Contract v1, INV-CONFIG).
> The legacy root key `printConfig` is **no longer read**: `@geoleaf/core` 3.0.0 (2026-08-12)
> removed the root-level plugin keys as a breaking change, so a profile that still carries
> `printConfig` silently falls back to the defaults below.

```json
{
    "modules": {
        "print": {
            "enabled": true,
            "showButton": true,
            "defaultFormat": "A4",
            "availableFormats": ["A4", "A3"],
            "dpi": 300,
            "margins": { "top": 10, "right": 10, "bottom": 10, "left": 10 },
            "includeLegend": false,
            "includeScale": true,
            "includeNorthArrow": true,
            "exportFormats": ["pdf", "jpg"],
            "jpgQuality": 0.92
        }
    }
}
```

| Field                         | Type     | Default                                                | Description                                                                                                                                                                                                                                                                                                                     |
| ----------------------------- | -------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                     | boolean  | `true`                                                 | Enables / disables the plugin entirely. When `false`, the menu function, the panel and the event listener are not registered; captures and exports by program remain available, `openPrintFlow()` resolves `null`.                                                                                                              |
| `showButton` / `ui.showPrint` | boolean  | `true`                                                 | Shows / hides the `print.panel` function. `ui.showPrint` is the legacy fallback and only speaks when `modules.print.showButton` is absent.                                                                                                                                                                                      |
| `position`                    | string   | `"left"`                                               | Read by nothing: kept for compatibility, without effect.                                                                                                                                                                                                                                                                        |
| `defaultFormat`               | string   | `"A4"`                                                 | Paper format pre-selected in the panel.                                                                                                                                                                                                                                                                                         |
| `availableFormats`            | string[] | `["A4","A3"]`                                          | Formats shown in the panel's list. Add custom formats via `registerPageFormat`.                                                                                                                                                                                                                                                 |
| `dpi`                         | number   | `300`                                                  | Print resolution in dots per inch.                                                                                                                                                                                                                                                                                              |
| `availableDpi`                | number[] | `[300]`                                                | Read by nothing: the panel has no resolution selector. Set `dpi`, or pass `dpi` to an export.                                                                                                                                                                                                                                   |
| `margins`                     | object   | `{ "top": 10, "right": 10, "bottom": 10, "left": 10 }` | Page margins, in millimetres.                                                                                                                                                                                                                                                                                                   |
| `includeLegend`               | boolean  | `false`                                                | Default state of the Legend checkbox.                                                                                                                                                                                                                                                                                           |
| `includeScale`                | boolean  | `true`                                                 | Default state of the Scale bar checkbox.                                                                                                                                                                                                                                                                                        |
| `includeNorthArrow`           | boolean  | `true`                                                 | Default state of the North arrow checkbox.                                                                                                                                                                                                                                                                                      |
| `includeAnnotations`          | boolean  | `true`                                                 | Default state of the Annotations checkbox (only shown when `@geoleaf-plugins/measure` is loaded), and of `exportImage` and `exportPDF`.                                                                                                                                                                                         |
| `title`                       | string   | `""`                                                   | Pre-filled title in the panel. Empty, the field opens on the active profile's `label`.                                                                                                                                                                                                                                          |
| `exportFormats`               | string[] | `["pdf","jpg"]`                                        | Export buttons shown in the panel, in order. Add custom formats via `registerExporter`.                                                                                                                                                                                                                                         |
| `jpgQuality`                  | number   | `0.92`                                                 | JPEG quality passed to `canvas.toBlob` (0–1).                                                                                                                                                                                                                                                                                   |
| `serverEndpoint`              | string   | —                                                      | URL of the optional server-side render fallback. Disabled by default. It receives the whole map style, the data drawn on the map included (see « What leaves for the server »); outside the origins listed by `GeoLeaf.Sync.setWriteOrigins` (core 3.33.0) it is not called.                                                    |
| `serverHeaders`               | object   | `{}`                                                   | Static HTTP headers added to the POST to `serverEndpoint` . 🛑 Never a secret in a profile, which every visitor can read: the application's own code sets it, together with `serverEndpoint` (`GeoLeaf.Config.set`, in the `beforeBoot` hook). Headers set that way are not kept when a profile names another `serverEndpoint`. |
| `forceServer`                 | boolean  | `false`                                                | Read by nothing: the server fallback only runs when the client canvas is tainted.                                                                                                                                                                                                                                               |
| `maxCanvasPxMobile`           | number   | `16 000 000`                                           | Maximum canvas pixel count on mobile. The DPI is automatically reduced to stay within this limit.                                                                                                                                                                                                                               |

---

## Paper formats

| Format | Dimensions (portrait) |
| ------ | --------------------- |
| A4     | 210 × 297 mm          |
| A3     | 297 × 420 mm          |

Add A2, A1, A0 or custom sizes via `GeoLeaf.Print.registerPageFormat(name, def)` — they appear in the panel's list when added to `availableFormats`.

---

## DPI

The default is **300 DPI** (print-quality standard). Set another one (150 for a draft, 600 for a poster) with `modules.print.dpi`, or for one export with its `dpi` option; the panel offers no choice of resolution. On mobile, the DPI is automatically capped to keep canvas area below `maxCanvasPxMobile`. A graphics card that does not hold a canvas this large lowers the resolution of the map too, never its proportions nor its scale.

The DPI only sets how sharp the sheet is: circles, strokes, icons and labels keep the size they have on screen, one CSS pixel being 1/96 inch on paper. A raster basemap is asked for one zoom level finer than on screen: its imagery is sharper, and the names drawn in it come out half as large.

---

## CORS requirements

The off-screen re-render reads the map canvas (`toDataURL` / `toBlob`). If a tile source does not send proper CORS headers (`Access-Control-Allow-Origin`), the canvas becomes **tainted** and client-side export fails.

**Validated providers (desktop Chrome):**

| Provider        | Status     | Render time (A4 landscape) |
| --------------- | ---------- | -------------------------- |
| OSM Raster      | CORS-clean | ~627 ms                    |
| Stadia Maps     | CORS-clean | ~850 ms                    |
| IGN WMTS (topo) | CORS-clean | ~3 361 ms                  |
| Jawg Maps       | CORS-clean | ~900 ms                    |
| Thunderforest   | CORS-clean | ~1 100 ms                  |

If your tile source does not support CORS, configure `serverEndpoint` or switch to a CORS-compatible provider.

---

## Server-side render fallback (optional)

An export started from the panel falls back to the server when the client canvas is tainted (CORS issue). `exportImage()` and `exportPDF()` have no fallback: they resolve `null`.

### Client-side protocol

The plugin POSTs the following JSON payload to `modules.print.serverEndpoint`:

```json
{
    "style": { "…": "MapLibre style object" },
    "center": [2.35, 48.85],
    "zoom": 14.2,
    "bearing": 0,
    "pitch": 0,
    "bbox": { "minLng": 2.33, "minLat": 48.83, "maxLng": 2.37, "maxLat": 48.87 },
    "page": {
        "format": "A4",
        "orientation": "landscape",
        "dpi": 300,
        "margins": { "top": 10, "right": 10, "bottom": 10, "left": 10 }
    },
    "compose": {
        "title": "My map",
        "description": "",
        "includeLegend": true,
        "includeScale": true,
        "includeNorthArrow": true
    },
    "outputFormat": "pdf"
}
```

Expected response: the binary (`application/pdf` or `image/*`) directly in the response body, or `{ "url": "https://…" }` for deferred download.

### What leaves for the server

The server draws the map, so it receives what the map is made of:

- the **style**, in full: layers, sprite and glyph addresses, and the address of every source —
  with the key it carries, if a tile address has one;
- **the features of every GeoJSON source, all of them, with their attributes**: not only those in
  the printed extent nor the visible ones, and including what the user drew, measured or
  imported. Vector and raster tiles, and a GeoJSON source given to the map by its address, are not
  sent: their address is;
- the center, zoom and printed extent, the page and composition options, the title and the
  description;
- the headers of `serverHeaders`.

Nothing is sent unless `serverEndpoint` is set and the browser refuses to read the map's image. The
endpoint may come from a profile: list the origins the page may send to with
`GeoLeaf.Sync.setWriteOrigins` — outside them nothing leaves. Without a list every origin is
accepted, and the console says once that the map goes to another origin than the page's.

The POST does not follow a redirection: the export fails, so declare the final address. When the
server answers `{ "url": … }`, the file is asked for with a plain `GET` that carries neither
`serverHeaders` nor anything of the map.

> **The actual server-side rendering service is the integrator's responsibility.** The plugin only handles the client side (request, response, download).

### Minimal stub endpoint (Node.js — smoke-test only)

```js
// server-stub.mjs — returns a static PDF for smoke-testing the client path
import { createServer } from "http";
import { readFileSync } from "fs";

const PDF = readFileSync("./sample.pdf"); // any valid PDF file

createServer((req, res) => {
    if (req.method === "POST") {
        res.writeHead(200, { "Content-Type": "application/pdf" });
        res.end(PDF);
    } else {
        res.writeHead(405).end();
    }
}).listen(3001, () => console.log("Stub server on :3001"));
```

Set `serverEndpoint: "http://localhost:3001"` in `modules.print` for local smoke testing.

---

## Mobile behaviour

The plugin targets **desktop-first**. Mobile is best-effort:

- **Canvas size cap** — iOS limits canvas area to ~16 Mpx. A3 @ 300 DPI = 17.4 Mpx exceeds this limit. The plugin automatically reduces DPI (to 287 DPI for A3) to stay within `maxCanvasPxMobile`.
- **File download** — uses `navigator.share({ files })` (Web Share API) on iPhone, and on an iPad whose browser announces itself as an iPad, where `<a download>` does not save the file; requires a user gesture and HTTPS. Elsewhere, Android included, and on an iPad that announces itself as a Mac, `<a download>`.
- **UI** — the panel is a sheet; choosing the area on the map lowers it, and it comes back afterwards. The area is drawn and adjusted with one finger.

---

## Bundle budget

| Part                                                                 | Size (gzip)                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Plugin core                                                          | ~20 KB                                                                         |
| Legend, scale bar, north arrow, annotations, title and footer (lazy) | ~7 KB — fetched ahead of any print, so that a sheet printed offline keeps them |
| jsPDF (lazy)                                                         | ~100 KB — loaded in the background when the print panel opens                  |

jsPDF is never loaded at boot, nor by `exportImage()` or `captureExtent()`. When it could not be
brought before the network was lost, the panel says so and offers the JPG.

---

## Extensibility

| Extension point                                   | API                                           |
| ------------------------------------------------- | --------------------------------------------- |
| Custom export format (PNG, WebP…)                 | `GeoLeaf.Print.registerExporter(format, fn)`  |
| Custom paper size (A2, A1, Letter…)               | `GeoLeaf.Print.registerPageFormat(name, def)` |
| Custom composition slot (cartouche, extra fields) | `GeoLeaf.Print.registerSlot(slot)`            |
