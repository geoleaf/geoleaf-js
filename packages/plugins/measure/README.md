# @geoleaf-plugins/measure

GeoLeaf plugin for measuring distances, surfaces (rectangle / circle / polygon), recording a GPS track and adding georeferenced annotations on an interactive map, with GeoJSON export.

- **MIT License** — public registry (npmjs.org)
- Requires `@geoleaf/core` loaded before this plugin
- ESM only — no CommonJS/UMD
- Integrates with `@geoleaf-plugins/print` for annotation export

---

## Installation

```bash
npm install @geoleaf-plugins/measure
```

Load in your HTML after `@geoleaf/core`:

```html
<script
    type="module"
    src="node_modules/@geoleaf-plugins/measure/dist/geoleaf-measure.plugin.js"
></script>
```

> In a standard GeoLeaf deployment the plugin is registered **lazily** and its bundle is
> fetched the first time the measure function of the menu is used — no manual `<script>` tag is required.

---

## Quick start

Once the plugin is loaded it mounts the `GeoLeaf.Measure` namespace and offers one function to the
menu, `measure.tool` (tab "Analyse" of the default menu, hidden when `showButton` is `false`).
Pressing it starts the tool and arms the first kind of measure; the interface shows its options —
from top to bottom in the panel beside the map, in the sheet at the foot of the screen on a phone:

1. **Distance tool** — click two or more points; re-click the last vertex, double-click (or `Space`) to finish — the re-click is what makes a touch double-tap work. Segment lengths and total distance are shown.
2. **Rectangle tool** — drag from one corner to the opposite one; the area and side lengths are shown.
3. **Circle tool** — drag from the center outward to set the radius; area, radius and circumference are shown.
4. **Polygon tool** — click successive vertices; close by snapping onto the first vertex, double-clicking, or pressing `C`. Area, side lengths and perimeter are shown.
5. **GPS track** — records the device position in real time and can be closed as a polygon.
6. **Label** — click to place a resizable, editable text box anchored to a map coordinate; drag to reposition.
7. **Units** — each press takes the next distance unit (m / km / automatic) or area unit (m² / ha / km² / automatic).
8. **Detail** — the table of the vertices of the measure under way, under its value.
9. **Clear** — removes every measure and annotation, after a confirmation.
10. **Export as GeoJSON** — downloads all active features.

The value stays in the panel until the next measure. Pressing the function again, or Escape,
stops the tool and leaves the drawing on the map.

All features are mirrored to `localStorage`. After a page load they come back at the first use of the
tool, not before.

---

## Public API (`GeoLeaf.Measure`)

### `startMeasure(type)`

Arms the given tool programmatically (initialises the engine on first call), and shows the options
of the measure when the page has the interface.

```typescript
type MeasureType = "distance" | "rect" | "circle" | "polygon" | "gps" | "annotation-tooltip";

function startMeasure(type: MeasureType): void;
```

---

### `stopMeasure()`

Deactivates the currently active tool and closes its options. The drawing stays.

```typescript
function stopMeasure(): void;
```

---

### `clearAll()`

Removes all measure features, annotation overlays, drawing layers and the `localStorage` entry.
The host's `GeoLeaf.Storage.forgetDevice()` (core 3.32.0) erases the same, through the step this
plugin registers (1.0.19) — and the saved measures even when the tool was never opened on the
page, those of every profile included. Both also erase the
measures saved under a plain `storageKey`, from before keys were prefixed — only when what is there
is still a save of this plugin. A browser that refuses the erasure is reported in `failed`.

```typescript
function clearAll(): void;
```

---

### `getCollection()`

Returns a deep copy of the current GeoJSON `FeatureCollection` (measures + annotations).

```typescript
function getCollection(): GeoJSON.FeatureCollection;
```

---

### `exportGeoJSON(opts?)`

Builds an RFC 7946 GeoJSON `Blob` (enriched properties) and, by default, triggers a file
download. Pass `{ download: false }` to obtain the `Blob` without downloading. The download
uses `navigator.share` on iOS, and `<a download>` everywhere else.

```typescript
function exportGeoJSON(opts?: {
    download?: boolean; // default true
    fileName?: string; // overrides cfg.exportFileName
}): Promise<Blob>;
```

---

### `setUnits(u)` / `getUnits()`

Changes the active distance and/or area units (re-renders visible labels), or reads the
current selection.

```typescript
interface Units {
    distance: "m" | "km" | "auto";
    area: "m2" | "ha" | "km2" | "auto";
}

function setUnits(u: Partial<Units>): void;
function getUnits(): Units;
```

---

### `getPrintableAnnotations()`

Returns annotation descriptors consumed by `@geoleaf-plugins/print` when composing the print
output. Every annotation is returned, whatever the map shows.

```typescript
interface PrintableAnnotation {
    kind: "label" | "tooltip";
    lngLat: [number, number];
    text: string;
    widthPx?: number;
    heightPx?: number;
    anchor: "bottom" | "center";
}

function getPrintableAnnotations(): PrintableAnnotation[];
```

---

### `registerMeasureType(type, def)`

Registers a custom measure tool, armable afterwards through `startMeasure(type)`.

```typescript
interface MeasureTypeDef {
    cursor?: string; // defaults to "crosshair"
    onActivate?: (map: unknown) => void;
    onDeactivate?: () => void;
}

function registerMeasureType(type: string, def: MeasureTypeDef): void;
```

The plugin wraps your callbacks in the same envelope the built-in tools carry — exclusive
interaction mode, cursor, and a guard that puts the cursor back if another handler overwrites
it. Map listeners, drawing state and feature production stay yours.

**No button appears among the options.** The buttons come from a static table carrying an
icon and i18n keys, which `MeasureTypeDef` does not provide, and `enabledTools` only filters
that table. Trigger your tool from your own UI:

```js
GeoLeaf.Measure.registerMeasureType("elevation", {
    cursor: "cell",
    onActivate: (map) => {
        /* wire your own listeners */
    },
    onDeactivate: () => {
        /* clean them up */
    },
});

myButton.addEventListener("click", () => GeoLeaf.Measure.startMeasure("elevation"));
```

Calling `stopMeasure()` or `clearAll()`, leaving the measure tool, or arming another tool all
disarm it and call `onDeactivate`. An identifier that was never registered arms nothing.

---

## Configuration (`modules.measure`)

Add a `modules.measure` object to your GeoLeaf profile configuration. All fields are optional —
the defaults below are applied otherwise.

```json
{
    "modules": {
        "measure": {
            "enabled": true,
            "showButton": true,
            "defaultDistanceUnit": "km",
            "defaultAreaUnit": "ha",
            "enabledTools": ["distance", "rect", "circle", "polygon", "gps", "annotation-tooltip"],
            "snapPx": 12,
            "circleSteps": 64,
            "maxFeatures": 500
        }
    }
}
```

| Field                 | Type                                    | Default                                                                  | Description                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | --------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`             | boolean                                 | `true`                                                                   | Enables / disables the plugin entirely (no menu function and no listener when `false`; the API stays).                                                                                                                                                                                                                                                |
| `showButton`          | boolean                                 | `true`                                                                   | Shows the `measure.tool` function. Falls back to `ui.showMeasure`.                                                                                                                                                                                                                                                                                    |
| `position`            | string                                  | `"left"`                                                                 | Read by nothing: kept for compatibility, without effect.                                                                                                                                                                                                                                                                                              |
| `defaultDistanceUnit` | `"m"` \| `"km"` \| `"auto"`             | `"auto"`                                                                 | Default distance unit.                                                                                                                                                                                                                                                                                                                                |
| `defaultAreaUnit`     | `"m2"` \| `"ha"` \| `"km2"` \| `"auto"` | `"auto"`                                                                 | Default area unit.                                                                                                                                                                                                                                                                                                                                    |
| `snapPx`              | number                                  | `12`                                                                     | Snap tolerance (px) for polygon closure (min `1`).                                                                                                                                                                                                                                                                                                    |
| `circleSteps`         | number                                  | `64`                                                                     | Segments approximating a circle (clamped to `8`–`256`).                                                                                                                                                                                                                                                                                               |
| `enabledTools`        | `MeasureType[]`                         | `["distance", "rect", "circle", "polygon", "gps", "annotation-tooltip"]` | Tools offered among the options (unknown ids are filtered out).                                                                                                                                                                                                                                                                                       |
| `tooltipDefaultSize`  | `{ width, height }`                     | `{ "width": 160, "height": 80 }`                                         | Default size of a new tooltip annotation box (px).                                                                                                                                                                                                                                                                                                    |
| `labelMaxChars`       | number                                  | `120`                                                                    | Read by nothing: kept for compatibility, without effect.                                                                                                                                                                                                                                                                                              |
| `persist`             | boolean                                 | `true`                                                                   | Mirrors the FeatureCollection to `localStorage`. Writes are debounced (~300 ms) and a pending one is flushed when the page is hidden or unloaded, so a measure finished just before a reload is kept.                                                                                                                                                 |
| `storageKey`          | string                                  | `"geoleaf.measure.fc"`                                                   | `localStorage` key used for persistence. It starts with `geoleaf.measure`; any other key is read as `geoleaf.measure.<key>`, so that a profile cannot write over, or erase, a key of the page. The console says so once. Measures already saved under the plain key are still read while nothing is under the prefixed one; the next save goes there. |
| `maxFeatures`         | number                                  | `500`                                                                    | Maximum stored features (min `1`).                                                                                                                                                                                                                                                                                                                    |
| `gpsCloseThresholdM`  | number                                  | `15`                                                                     | Proximity (m) to the start that prompts closing the GPS track as a polygon.                                                                                                                                                                                                                                                                           |
| `gpsMaxJumpMps`       | number                                  | `25`                                                                     | Maximum speed (m/s) used to reject GPS outliers.                                                                                                                                                                                                                                                                                                      |
| `decimals`            | `{ distance?, area? }`                  | `{}`                                                                     | Fixes the decimals of displayed values, per kind. Left out, the precision follows the magnitude: three significant digits (`4.31 km`, `43.1 km`, `431 km`).                                                                                                                                                                                           |
| `exportFileName`      | string                                  | `"mesures.geojson"`                                                      | Default filename for GeoJSON export.                                                                                                                                                                                                                                                                                                                  |

> **Note** — plugin settings live under `modules.measure` (Plugin Contract v1, INV-CONFIG). The
> legacy root key `measureConfig` is no longer read.

---

## Print integration

When both `@geoleaf-plugins/measure` and `@geoleaf-plugins/print` are loaded, the print panel
shows an **Annotations** checkbox. When ticked, annotations are composited onto the exported map
image at their geographic positions, using `getPrintableAnnotations()`. No extra configuration is
required.

---

## GPS track

The GPS tool records the device position using the GeoLeaf geolocation control.

- Requires browser geolocation permission and HTTPS.
- Outlier fixes are rejected using `gpsMaxJumpMps` (default 25 m/s).
- When the live position returns within `gpsCloseThresholdM` metres of the start, a prompt offers
  to close the track as a polygon (area is then computed).
- The track is exported as a `LineString` (or `Polygon` when closed) feature in GeoJSON export.

---

## Annotations

Tooltip annotations are DOM overlays anchored to geographic coordinates.

- **Create**: activate the annotation tool and click on the map; a resizable text box appears in edit mode.
- **Edit**: click the annotation box to re-enter edit mode; type, then click outside to commit.
- **Drag**: pointer-drag the annotation to move it; the anchor coordinate updates accordingly.
- **Delete**: hover the annotation box; click the × button that appears.
- **Persist**: annotations are included in `getCollection()` / `exportGeoJSON()` and are restored
  from `localStorage` at the first use of the tool after a page load.

---

## Limitations

- **GPS on mobile**: requires HTTPS and granted geolocation permission. Accuracy depends on device hardware.
- **Annotation drag on touch**: pointer events are used; pinch-zoom on an annotation may conflict with map panning.
- **Print annotation positioning**: annotations are positioned using the print canvas pixel coordinates; very large or very small scales may shift anchor positions slightly.
- **No undo**: `clearAll()` is irreversible.

---

## Bundle budget

| Part          | Size (gzip)               |
| ------------- | ------------------------- |
| Plugin bundle | budget 28 KB (warn 25 KB) |

Turf.js geodesic helpers (`@turf/distance`, `@turf/area`, `@turf/circle`, `@turf/centroid`,
`@turf/helpers`) are bundled inline. `maplibre-gl` is a peer dependency provided by the host page.

---

## MIT License

Copyright © 2026 Mattieu Pottier. See [LICENSE](LICENSE) for details.
