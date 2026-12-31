---
title: "GeoLeaf.Legend — Legend module documentation"
description: "GeoLeaf.Legend: the map legend, built from the style files of the layers declared in the profile, and how it follows what is visible."
---

# GeoLeaf.Legend — Legend module documentation

The legend is an in-core capability, in `packages/core/src/capabilities/legend/`; the facade is
`packages/core/src/api/geoleaf.legend.ts`.

---

## Functional role

`GeoLeaf.Legend` draws the **map legend**, built automatically from the style files of the layers
declared in the profile. It lists each visible layer with the entries of its style. The interface shows
it in the left panel, or in the sheet of a phone, under the function `legend.panel`.

It is distinct from `GeoLeaf.LayerManager` (see the last section).

| File                  | Role                                            |
| --------------------- | ----------------------------------------------- |
| `legend.ts`           | State, public API                               |
| `legend-control.ts`   | The element the interface shows                 |
| `legend-renderer.ts`  | Entries: symbols, accordions                    |
| `legend-generator.ts` | From a style to its entries                     |
| `lifecycle.ts`        | Starts the legend once the application is ready |

---

## Public API

### `GeoLeaf.Legend.init(mapInstance)`

Starts the legend on a map. The boot calls it.

- `mapInstance`: the map, **required**

**Returns**: `boolean` (success)

```javascript
GeoLeaf.Legend.init(GeoLeaf.Core.getMap());
```

### Opening the panel

```javascript
GeoLeaf.UI.openPanel("legend");
```

---

### `GeoLeaf.Legend.loadLayerLegend(layerId, styleId, layerConfig)`

Loads the legend of a GeoJSON layer from its style file.
Called automatically while GeoJSON layers are loading.

**Parameters**:

- `layerId` (string): Layer identifier
- `styleId` (string): Identifier of the active style
- `layerConfig` (Object): Layer configuration (taken from the JSON profile)

```javascript
// Normally called internally by the GeoJSON module.
// For advanced manual use:
GeoLeaf.Legend.loadLayerLegend("parcs", "default", layerConfig);
```

---

### `GeoLeaf.Legend.setLayerVisibility(layerId, visible)`

Controls the visibility of a layer inside the legend.

**Parameters**:

- `layerId` (string): Layer identifier
- `visible` (boolean): `true` = visible, `false` = hidden

```javascript
// Hide the "parcs" layer in the legend
GeoLeaf.Legend.setLayerVisibility("parcs", false);

// Show the "zones" layer in the legend
GeoLeaf.Legend.setLayerVisibility("zones", true);
```

---

### `GeoLeaf.Legend.setLayerMuted(layerId, isMuted)`

Keeps a layer's block out of the legend while the layer draws nothing, for example out of its period on a
timeline. The layer's switch does not move, and the block comes back when the layer is let go. It may be called
before the layer is loaded.

```javascript
GeoLeaf.Legend.setLayerMuted("photos_1950", true);
```

---

### `GeoLeaf.Legend.getAllLayers()`

Returns every layer registered in the legend.

**Returns**: `Map<string, LayerInfo>` (JavaScript Map)

```javascript
const layers = GeoLeaf.Legend.getAllLayers();
layers.forEach((info, layerId) => {
    console.log(layerId, info.visible, info.label);
});
```

---

### `GeoLeaf.Legend.hideLegend()`

Hides the legend without removing it.

```javascript
GeoLeaf.Legend.hideLegend();
```

---

### `GeoLeaf.Legend.removeLegend()`

Removes the legend from the map entirely and clears all layer data.

```javascript
GeoLeaf.Legend.removeLegend();
```

---

### `GeoLeaf.Legend.isLegendVisible()`

Reports whether the legend is currently visible (control mounted, and at least one layer).

**Returns**: `boolean`

```javascript
if (GeoLeaf.Legend.isLegendVisible()) {
    console.log("The legend is visible");
}
```

---

### `GeoLeaf.Legend.showLoadingOverlay()` / `GeoLeaf.Legend.hideLoadingOverlay()`

Shows or hides the loading overlay (spinner) on the legend. Used internally while styles are loaded asynchronously.

```javascript
GeoLeaf.Legend.showLoadingOverlay();
// ... loading
GeoLeaf.Legend.hideLoadingOverlay();
```

---

## API summary

| Method                                           | Role                                                    |
| ------------------------------------------------ | ------------------------------------------------------- |
| `init(mapInstance)`                              | Starts the legend on a map                              |
| `loadLayerLegend(layerId, styleId, layerConfig)` | Loads the legend of a GeoJSON layer                     |
| `setLayerVisibility(layerId, visible)`           | Shows/hides a layer inside the legend                   |
| `setLayerMuted(layerId, isMuted)`                | Keeps a layer's block out while the layer draws nothing |
| `getAllLayers()`                                 | Returns every registered layer                          |
| `hideLegend()`                                   | Hides the legend                                        |
| `removeLegend()`                                 | Removes the legend and clears its data                  |
| `isLegendVisible()`                              | Reports whether the legend is currently visible         |
| `showLoadingOverlay()`                           | Shows the loading spinner                               |
| `hideLoadingOverlay()`                           | Hides the loading spinner                               |

---

## DOM events

### `geoleaf:legend:ready`

Emitted **once only**, when the legend is first built.
It lets an application or a plugin react as soon as the legend is in place.

**Payload** (`event.detail`):

- `layerCount` (number): number of layers registered in the legend at that moment

```javascript
document.addEventListener("geoleaf:legend:ready", (event) => {
    console.log("Legend ready:", event.detail.layerCount);
});
```

---

## Integration with the JSON profile

The legend is on unless the profile turns it off (`modules.legend.enabled`, usually written in the
file `Files.modules.legend` names in `profile.json`):

```json
{
    "modules": {
        "legend": { "enabled": false }
    }
}
```

Nothing else is configured here:

- its **name** is the `label` of `legend.panel` in the [menu file](../MENU_GUIDE.md);
- its **place** is that function's tab;
- **open at start-up** on a wide frame: `ui.openPanel: "legend"`.

Once the application is ready, the legend starts, sends `geoleaf:legend:ready`, reads the style of
each layer and shows one accordion per visible layer.

---

## Introspection

```javascript
GeoLeaf.Introspection.getCapabilitySchema("legend");
```

---

## Legend and layers

| Aspect      | `GeoLeaf.Legend`                       | `GeoLeaf.LayerManager`                     |
| ----------- | -------------------------------------- | ------------------------------------------ |
| **Shows**   | What is displayed, and how it is drawn | What can be displayed, and switches it     |
| **Made of** | The styles of the visible layers       | The sections of the profile and its layers |
| **Panel**   | `"legend"`                             | `"layers"`                                 |

The two are independent.

---

## Related modules

- **[GeoLeaf.Core](../core/GeoLeaf_core_README.md)**: Supplies the map instance
- **[GeoLeaf.LayerManager](../layer-manager/GeoLeaf_LayerManager_README.md)**: UI layer management panel
