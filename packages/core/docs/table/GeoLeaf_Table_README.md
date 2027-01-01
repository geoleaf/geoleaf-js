---
title: "GeoLeaf.Table — Table Module Documentation"
description: "GeoLeaf.Table: show the attributes of a layer in a table, sort them, select features and keep the table in step with the map."
---

# GeoLeaf.Table — Table Module Documentation

::: warning
The data table is no longer part of `@geoleaf/core`: it is provided by the MIT plugin
`@geoleaf-plugins/table`. Install it with `npm install @geoleaf-plugins/table`, then load its
script **after** `geoleaf.esm.js` and **before** `GeoLeaf.boot()`.
:::

The **GeoLeaf.Table** module provides a tabular view of map data, complementing the display on the MapLibre GL JS map.

It can:

- **Display** the attributes of GeoJSON features in a table
- **Sort** data by column (ascending → descending → none cycle)
- **Select** features and synchronize with the map
- **Zoom** to the selected features
- **Highlight** the selection on the map
- **Export** the selection (through an event)

---

## 1. Functional role of the Table

GeoLeaf.Table has five main responsibilities:

1. **Display the data** of GeoJSON layers in tabular form
2. **Synchronize** the selection between table and map
3. **Sort** by one column at a time, in a cycle (asc → desc → none)
4. **Handle multiple selection** with export and zoom
5. **Integrate** with the GeoJSON, Filters and Core modules

> Important: the Table module requires **GeoLeaf.GeoJSON** to be loaded and configured.

---

## 2. Public API of GeoLeaf.Table

### 2.1 Initialization

The plugin initializes itself: loading it mounts `GeoLeaf.Table`, and the panel is wired when the
map is ready. There is no `init` call to make, and `GeoLeaf.Table` has no `init` member.

The panel is built at startup when `modules.table.defaultVisible` is `true`, otherwise at the
first use of its function, `table.panel`, which the menu places at the foot of the map.

**Configuration** — the `modules.table` block of the profile:

- `enabled`: `boolean` — enable the module (default: `true`)
- `showButton`: `boolean` — offers the table in the menu (default: `true`)
- `defaultVisible`: `boolean` — visible on startup (default: `false`)
- `maxRowsPerLayer`: `number` — row limit (default: `30000`)
- `enableExportButton`: `boolean` — export button (default: `true`)
- `exportFormats`: `string[]` — formats offered, in this order (default: `["geojson", "csv", "kml", "gpx", "excel"]`)
- `csvSeparator`: `","` or `";"` (default: `","`)
- `csvIncludeGeometry`: `boolean` — adds the geometry to the CSV (default: `false`)
- `exportHeaders`: `"labels"` or `"fields"` — column titles of a CSV or Excel file: those of the table, or the names of the source (default: `"labels"`)

#### Minimal example

```js
// The panel must have been built: `defaultVisible: true` in the profile, or a first use of its function.
// Before that, show() only logs "Container not initialized".
GeoLeaf.Table.setLayer("restaurants");
GeoLeaf.Table.show();
```

#### Example with configuration

```json
{
    "modules": {
        "table": {
            "defaultVisible": true,
            "maxRowsPerLayer": 2000
        }
    }
}
```

---

### 2.2 `GeoLeaf.Table.show()`

Shows the table.

```js
GeoLeaf.Table.show();
```

**Events emitted:** `geoleaf:table:opened`

#### Example

```js
document.getElementById("show-table-btn").addEventListener("click", () => {
    GeoLeaf.Table.show();
});
```

---

### 2.3 `GeoLeaf.Table.hide()`

Hides the table. Also turns off the active highlight.

```js
GeoLeaf.Table.hide();
```

**Events emitted:** `geoleaf:table:closed`

#### Example

```js
document.getElementById("hide-table-btn").addEventListener("click", () => {
    GeoLeaf.Table.hide();
});
```

---

### 2.4 `GeoLeaf.Table.toggle()`

Toggles table visibility (shows it if hidden, hides it if shown). `open()` is another name for it, and
`isOpen()` says whether the table is shown.

```js
GeoLeaf.Table.toggle();
```

#### Example

```js
document.getElementById("toggle-table-btn").addEventListener("click", () => {
    GeoLeaf.Table.toggle();
});
```

---

### 2.5 `GeoLeaf.Table.setLayer(layerId)`

Sets the GeoJSON layer to display in the table.

```js
GeoLeaf.Table.setLayer(layerId);
```

**Parameters:**

- `layerId`: `string` — ID of the GeoJSON layer (or `null` to clear)

**Events emitted:** `geoleaf:table:layerChanged` with `{ layerId }`

> Note: only layers declared in the GeoJSON configuration can be displayed. `setLayer` resets the selection and the sort.

#### Example

```js
document.getElementById("layer-select").addEventListener("change", (e) => {
    GeoLeaf.Table.setLayer(e.target.value);
});
```

#### Layer configuration for Table

In the configuration of the layer, `layers/restaurants/restaurants_config.json`:

```json
{
    "id": "restaurants",
    "data": { "directory": "data", "file": "restaurants.geojson" },
    "table": {
        "enabled": true,
        "columns": [
            { "field": "properties.name", "label": "Name", "width": "30%" },
            { "field": "properties.category", "label": "Category", "width": "20%" },
            { "field": "properties.rating", "label": "Rating", "width": "15%", "type": "number" }
        ],
        "defaultSort": { "field": "properties.name", "order": "asc" }
    }
}
```

---

### 2.6 `GeoLeaf.Table.refresh()`

Refreshes the data displayed in the table.

```js
GeoLeaf.Table.refresh();
```

Retrieves the features of the current layer through `GeoLeaf.GeoJSON.getLayerData()`, reapplies the sort and re-renders the table.

#### Example

```js
// The table follows the filters by itself. Refresh it after changing the data without the layer API.
GeoLeaf.Table.refresh();
```

---

### 2.7 `GeoLeaf.Table.sortByField(field)`

Changes the sort on a given column.

```js
GeoLeaf.Table.sortByField(field);
```

**Parameters:**

- `field`: `string` — field path (dot notation: `properties.name`)

**Behavior**: sort cycle on the same column:

1. First call: ascending sort
2. Second call: descending sort
3. Third call: no sort (original order)

**Events emitted:** `geoleaf:table:sortChanged` with `{ field, direction }`

#### Example

```js
document.querySelectorAll(".table-header").forEach((header) => {
    header.addEventListener("click", () => {
        GeoLeaf.Table.sortByField(header.dataset.field);
    });
});
```

---

### 2.8 `GeoLeaf.Table.setSelection(ids, add)`

Selects or deselects features.

```js
GeoLeaf.Table.setSelection(ids, add);
```

**Parameters:**

- `ids`: `Array<string>` — IDs of the features to select
- `add`: `boolean` — add to the existing selection (`true`) or replace it (`false`, default)

**Events emitted:** `geoleaf:table:selectionChanged` with `{ layerId, selectedIds }`

#### Example

```js
// Select specific features
GeoLeaf.Table.setSelection(["poi-1", "poi-5", "poi-12"]);

// Add to the existing selection
GeoLeaf.Table.setSelection(["poi-20"], true);
```

---

### 2.9 `GeoLeaf.Table.getSelectedIds()`

Returns the IDs of the selected features.

```js
const selectedIds = GeoLeaf.Table.getSelectedIds();
```

**Returns:** `Array<string>` — list of selected IDs

#### Example

```js
const selected = GeoLeaf.Table.getSelectedIds();
console.log(`${selected.length} selected features:`, selected);
```

---

### 2.10 `GeoLeaf.Table.clearSelection()`

Clears the whole selection.

```js
GeoLeaf.Table.clearSelection();
```

**Events emitted:** `geoleaf:table:selectionChanged` with `{ layerId, selectedIds: [] }`

#### Example

```js
document.getElementById("clear-selection-btn").addEventListener("click", () => {
    GeoLeaf.Table.clearSelection();
});
```

---

### 2.11 `GeoLeaf.Table.zoomToSelection()`

Zooms to the selected features on the map.

```js
GeoLeaf.Table.zoomToSelection();
```

**Events emitted:** `geoleaf:table:zoomToSelection` with `{ layerId, selectedIds }`

**Behavior:** computes the bounds of the selected features and adjusts the MapLibre GL JS map view.

#### Example

```js
document.getElementById("zoom-selection-btn").addEventListener("click", () => {
    const selected = GeoLeaf.Table.getSelectedIds();
    if (selected.length === 0) return;
    GeoLeaf.Table.zoomToSelection();
});
```

---

### 2.12 `GeoLeaf.Table.highlightSelection(active)`

Enables or disables the highlighting of the selected features on the map.

```js
GeoLeaf.Table.highlightSelection(active);
```

**Parameters:**

- `active`: `boolean` — enable (`true`) or disable (`false`)

**Events emitted:** `geoleaf:table:highlightSelection` with `{ layerId, selectedIds, active }`

#### Example

```js
let highlighted = false;

document.getElementById("highlight-btn").addEventListener("click", () => {
    highlighted = !highlighted;
    GeoLeaf.Table.highlightSelection(highlighted);
});
```

---

### 2.13 `GeoLeaf.Table.exportSelection(format?, options?)`

Exports the selected features to a file the browser downloads, then emits an event. With no
selection it does nothing.

```js
GeoLeaf.Table.exportSelection(); // GeoJSON
GeoLeaf.Table.exportSelection("csv", { csvSeparator: ";" });
```

`format` is `"geojson"` (default), `"csv"`, `"kml"`, `"gpx"` or `"excel"`. `options` takes
`csvSeparator` (`","` or `";"`), `csvIncludeGeometry` and `exportHeaders` (`"labels"` or `"fields"`).

**Events emitted:** `geoleaf:table:exportSelection` with `{ layerId, format, selectedIds, rows }`
— `rows` are the exported features, as they go to the file.

The table writes the file itself: the event is there for a host that wants to follow the export,
not to implement it. `GeoLeaf.Table.exportLayer(format?, options?)` does the same for the whole
layer and emits `geoleaf:table:exportLayer` with `{ layerId, format, count }`.

`GeoLeaf.Table.exportRows(format?, options?)` is what the "Export" button calls: the ticked rows, else every displayed
row — filters and search included — with `geoleaf:table:exportRows` and the same payload.

#### Example

```js
document.getElementById("export-btn").addEventListener("click", () => {
    GeoLeaf.Table.exportSelection("csv");
});

// Follow the export
document.addEventListener("geoleaf:table:exportSelection", (e) => {
    console.log(`${e.detail.rows.length} features exported as ${e.detail.format}`);
});
```

---

## 3. Configuration

### 3.1 Global module configuration

The plugin reads the `modules.table` block of the profile. The values below are its defaults:
a profile declares only what it changes.

```json
{
    "modules": {
        "table": {
            "enabled": true,
            "defaultVisible": false,
            "maxRowsPerLayer": 30000,
            "enableExportButton": true
        }
    }
}
```

`pageSize` and `virtualScrolling` are not in this block: both are deprecated and read by
nothing. The panel does not paginate, and it windows its rows by itself past a row-count
threshold.

### 3.2 Per-layer configuration

In the configuration of the layer, `layers/restaurants/restaurants_config.json`:

```json
{
    "id": "restaurants",
    "data": { "directory": "data", "file": "restaurants.geojson" },
    "table": {
        "enabled": true,
        "columns": [
            { "field": "properties.name", "label": "Name", "width": "30%" },
            { "field": "properties.category", "label": "Category", "width": "20%" },
            {
                "field": "properties.address",
                "label": "Address",
                "width": "35%",
                "sortable": false
            },
            { "field": "properties.rating", "label": "Rating", "width": "15%", "type": "number" }
        ],
        "defaultSort": { "field": "properties.rating", "order": "desc" },
        "searchFields": ["properties.name", "properties.category"]
    }
}
```

A column can be sorted unless it says `"sortable": false`. `type` is `"string"`, `"number"` or `"date"`.

---

## 4. Events

The Table module emits the following events on `document`; the payload is in `event.detail`:

| Event                              | Detail                                   | Description                                             |
| ---------------------------------- | ---------------------------------------- | ------------------------------------------------------- |
| `geoleaf:table:opened`             | —                                        | Table shown                                             |
| `geoleaf:table:closed`             | —                                        | Table hidden                                            |
| `geoleaf:table:layerChanged`       | `{ layerId }`                            | Displayed layer changed                                 |
| `geoleaf:table:sortChanged`        | `{ field, direction }`                   | Sort changed                                            |
| `geoleaf:table:selectionChanged`   | `{ layerId, selectedIds }`               | Selection changed                                       |
| `geoleaf:table:zoomToSelection`    | `{ layerId, selectedIds }`               | Zoom to selection triggered                             |
| `geoleaf:table:highlightSelection` | `{ layerId, selectedIds, active }`       | Highlight enabled/disabled                              |
| `geoleaf:table:exportSelection`    | `{ layerId, format, selectedIds, rows }` | Selection exported                                      |
| `geoleaf:table:exportRows`         | `{ layerId, format, count }`             | Displayed rows exported, without a selection            |
| `geoleaf:table:exportLayer`        | `{ layerId, format, count }`             | Whole layer exported                                    |
| `geoleaf:table:rowActivated`       | `{ layerId, featureId, properties }`     | Row double-clicked, or Enter pressed on the focused row |

Activating a row opens the feature's info surface, as a click on the map would, through the
core's keyboard map access (`GeoLeaf.MapAccess.openFeature`); closing the surface gives the
focus back to the row. Without the `map-access` capability nothing opens, and the console says
so once. `geoleaf:table:rowActivated` is emitted in both cases. `featureId` is the identifier `selectionChanged` lists in
`selectedIds` (a string, synthetic — `__gl_row_<n>` — when the feature has no identifier of
its own), and `properties` are the feature's complete properties. A double-click leaves the
selection as it was: its first click toggles it, the activation restores it, so two
`selectionChanged` surround the gesture. The checkbox cell and the sort header never activate.

### Listening example

```js
// Listen to selection changes
document.addEventListener("geoleaf:table:selectionChanged", (e) => {
    console.log(`${e.detail.selectedIds.length} selected features`);
});

// Listen to layer changes
document.addEventListener("geoleaf:table:layerChanged", (e) => {
    console.log(`Displayed layer: ${e.detail.layerId}`);
});
```

---

## 5. Integration with other modules

### 5.1 Integration with GeoJSON

The Table module displays the data of the GeoJSON layers loaded by the core:

```js
// The layers are declared by the profile and loaded at startup.
// Display a layer in the table:
GeoLeaf.Table.setLayer("restaurants");
GeoLeaf.Table.show();
```

### 5.2 Integration with Filters

The table synchronizes with filters automatically by listening to events:

```js
// Apply a filter — a state replaces the whole panel selection
GeoLeaf.Filter.applyFilter({
    fields: [{ id: "categories", kind: "taxonomy", values: ["restaurant"] }],
});

// The table updates itself automatically
// (it listens to the geoleaf:filters:applied event internally)
```

### 5.3 Two-way map ↔ table synchronization

```js
// Selection in the table → highlight on the map
document.addEventListener("geoleaf:table:selectionChanged", (e) => {
    GeoLeaf.Table.highlightSelection(e.detail.selectedIds.length > 0);
});

// Click on the map → selection in the table
document.addEventListener("geoleaf:feature:click", (e) => {
    const { featureId } = e.detail;
    if (featureId !== null) GeoLeaf.Table.setSelection([featureId], true);
});
```

---

## 6. Practical use cases

### 6.1 Table with sorting

```js
GeoLeaf.Table.setLayer("restaurants");
GeoLeaf.Table.show();

// Trigger a sort programmatically
GeoLeaf.Table.sortByField("properties.rating");
```

### 6.2 Multi-format export

```js
// The selection, in the format chosen by the user
function exportAs(format) {
    // "geojson", "csv", "kml", "gpx" or "excel"
    GeoLeaf.Table.exportSelection(format);
}

// The whole layer
GeoLeaf.Table.exportLayer("excel");
```

### 6.3 Configuration for large tables

```json
{
    "modules": {
        "table": {
            "maxRowsPerLayer": 5000
        }
    }
}
```

---

## 7. Internal architecture

### 7.1 Component modules

```
GeoLeaf.Table (public API — table-api.ts)
    ├── table-state.ts      (shared state: _map, _config, _currentLayerId, _selectedIds, etc.)
    ├── table-layer.ts      (feature retrieval, layer handling, attachMapEvents)
    ├── table-highlight.ts  (MapLibre highlighting, bounds computation)
    ├── table-selection.ts  (setSelection, clearSelection, zoomToSelection, exportSelection)
    ├── sort.ts             (sortInPlace, nextSortState — sort cycle)
    ├── view-model.ts       (rows shown: search, sort, order)
    ├── feature-id.ts       (resolveFeatureId, mintFeatureIds)
    ├── export.ts           (GeoJSON, CSV, KML, GPX, Excel files)
    ├── panel.ts            (TablePanel — DOM container creation)
    └── renderer.ts         (TableRenderer — HTML table rendering)
```

### 7.2 Data flow

```
1. Initialization
   At the first use, or at startup when `defaultVisible` is true
   └── Reads the `modules.table` block, merged over the built-in defaults
   └── Creates the DOM container through TablePanel.create()
   └── Listens to the layers and the filters

2. Layer change
   GeoLeaf.Table.setLayer('restaurants')
   └── Resets selection, highlight and sort
   └── Applies defaultSort from the layer config
   └── Calls refresh()

3. Refresh
   GeoLeaf.Table.refresh()
   └── Retrieves features through GeoLeaf.GeoJSON.getLayerData()
   └── Builds _featureIdMap
   └── Applies the sort if defined (sortInPlace)
   └── Calls TableRenderer.render()

4. Sorting
   GeoLeaf.Table.sortByField('properties.name')
   └── nextSortState() → cycle asc → desc → null
   └── Calls refresh()
   └── Emits: geoleaf:table:sortChanged

5. Selection
   GeoLeaf.Table.setSelection(['id1', 'id2'])
   └── Updates _selectedIds (Set)
   └── Calls TableRenderer.updateSelection()
   └── Emits: geoleaf:table:selectionChanged
```

---

## 8. Best practices

### Do

- Limit the number of rows through `maxRowsPerLayer` (default: 30000). The cut warns the user once per layer and per session; `0` means zero
- Virtual scrolling needs no key: past a row-count threshold the renderer windows automatically. ⚠️ `virtualScrolling` is **deprecated and inert** — it never commanded the switch
- Declare only the relevant columns in `columns`
- Use `defaultSort` for a better initial experience
- Debounce frequent calls to `refresh()`

### Avoid

- Displaying every property without narrowing the columns
- Raising `maxRowsPerLayer` without a need: every row is sorted and searched in the browser
- Calling `refresh()` too often without a debounce

---

## 9. Performance

### Built-in optimizations

- **Automatic capping**: `maxRowsPerLayer` prevents overload, and says so — a silently truncated table looks exactly like a complete one
- **Virtual scrolling**: only the visible rows are rendered
- **Data caching**: `_cachedData` avoids repeated queries
- **Optimized sorting**: uses `localeCompare` for strings

### Recommendations for very large tables (10k+ rows)

```json
{
    "modules": {
        "table": {
            "maxRowsPerLayer": 5000
        }
    }
}
```

---

## 10. Troubleshooting

### Issue: "Container not initialized"

**Cause**: `show()` was called before the panel was built, or the plugin is not loaded.
**Solution**: set `modules.table.defaultVisible` to `true`, or open the table once through its function. Check also that the plugin is loaded and that `modules.table.enabled` is not `false`.

### Issue: empty columns

**Cause**: `field` does not match the GeoJSON structure.
**Solution**: check the property paths (dot notation).

```js
// GeoJSON structure
{ "properties": { "name": "Restaurant X", "info": { "category": "Italian" } } }

// Correct column configuration
{ "columns": [
    { "field": "properties.name", "label": "Nom" },           // OK
    { "field": "properties.info.category", "label": "Cat" },  // OK
    { "field": "category", "label": "Cat" }                   // Incorrect
] }
```

### Issue: sorting does not work

**Cause**: the column says `"sortable": false`.
**Solution**:

```json
{ "columns": [{ "field": "properties.name", "label": "Name" }] }
```

---

## 11. See also

- **GeoJSON**: [docs/geojson/GEOJSON_LAYERS_GUIDE.md](../geojson/GEOJSON_LAYERS_GUIDE.md)
- **Filter**: [docs/API_REFERENCE.md](../API_REFERENCE.md#filter--the-filter-panel-singular)
- **UI**: [docs/ui/GeoLeaf_UI_README.md](../ui/GeoLeaf_UI_README.md)
