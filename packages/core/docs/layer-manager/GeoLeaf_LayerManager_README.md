---
title: "GeoLeaf.LayerManager — Module documentation"
description: "GeoLeaf.LayerManager: the Layers panel, with basemaps and layers in sections, their switch, style, labels and opacity."
---

# GeoLeaf.LayerManager — Module documentation

`GeoLeaf.LayerManager` draws the **Layers** panel: the basemaps and the layers of the profile, in
sections, with their switch, their style, their labels and, for an image layer, their opacity. The
interface shows it in the left panel, or in the sheet of a phone, under the function `core.layers`.

The code is in `packages/core/src/kernel/layer-manager/`, the facade in
`packages/core/src/api/geoleaf.layer-manager.ts`.

---

## Public API

### `GeoLeaf.LayerManager.init(options?)`

Builds the panel from the profile. The boot calls it.

- `options.map`: the map adapter; without it, `GeoLeaf.Core.getMap()`
- `options.sections`: sections to start from

It returns the control, or `null` when there is no map.

```javascript
GeoLeaf.LayerManager.init();
```

### `GeoLeaf.LayerManager.refresh(immediate?)`

Brings the panel in line with the state of the layers. Calls close to each other are grouped, unless
`immediate` is `true`.

```javascript
GeoLeaf.LayerManager.refresh();
GeoLeaf.LayerManager.refresh(true);
```

### Opening the panel

```javascript
GeoLeaf.UI.openPanel("layers");
```

---

## Configuration

`ui.showLayerManager: false` takes the panel away. The name of the button and of the panel is the
`label` of `core.layers` in the [menu file](../MENU_GUIDE.md).

### The sections

`layerManagerConfig.sections`, in `config/core/ui.json`, names and orders the sections:

```json
{
    "layerManagerConfig": {
        "sections": [
            { "id": "basemap", "label": "Basemaps", "order": 1 },
            { "id": "network", "label": "Network", "order": 2, "collapsedByDefault": true }
        ]
    }
}
```

| Key                  | Effect                                                                         |
| -------------------- | ------------------------------------------------------------------------------ |
| `id`                 | The section; a layer joins it by its `layerManagerId`                          |
| `label`              | Its title                                                                      |
| `order`              | Its rank, lowest first                                                         |
| `collapsedByDefault` | Makes the section fold: `true` starts it folded, `false` open. Absent: no fold |

The section `basemap` fills itself with the basemaps of the profile: declare it, or the panel offers
none once a layer has a section. Layers that name no section stand together in one of their own. In a
section, the layer drawn on top comes first.

### Keeping a layer out of the panel

A layer whose own config file (or `GeoLeaf.Layers.create` definition) sets
`"showInLayerManager": false` gets no row in the panel. It still loads, follows its theme's
visibility and keeps its legend: the key removes a toggle, not a layer. A section that would hold
only such layers is not created — unless `layerManagerConfig.sections` declares it, in which case
its title shows with no rows.

```json
{
    "id": "snapping-support",
    "label": "Snapping support",
    "geometry": "polyline",
    "showInLayerManager": false
}
```

---

## CSS classes

| Class                                                           | What it is               |
| --------------------------------------------------------------- | ------------------------ |
| `gl-layer-manager`, `gl-layer-manager__body`                    | The panel, its content   |
| `gl-layer-manager__section`, `gl-layer-manager__section-title`  | A section, its title     |
| `gl-layer-manager__section--accordion`, `…__section--collapsed` | A section that folds     |
| `gl-layer-manager__item`, `gl-layer-manager__label`             | A row, its name          |
| `gl-layer-manager__item-toggle`, `…__item-toggle--on`           | The switch of a layer    |
| `gl-layer-manager__label-toggle`                                | The switch of its labels |
| `gl-layer-manager__style-selector`, `gl-layer-manager__opacity` | Its style, its opacity   |

---

## Layers and legend

| Aspect      | `GeoLeaf.LayerManager`                     | `GeoLeaf.Legend`                       |
| ----------- | ------------------------------------------ | -------------------------------------- |
| **Shows**   | What can be displayed, and switches it     | What is displayed, and how it is drawn |
| **Made of** | The sections of the profile and its layers | The styles of the visible layers       |
| **Panel**   | `"layers"`                                 | `"legend"`                             |

The two are independent.

---

## Related modules

- **[GeoLeaf.Core](../core/GeoLeaf_core_README.md)**: provides the map
- **[GeoLeaf.Legend](../legend/GeoLeaf_Legend_README.md)**: automatic map legend
- **[GeoLeaf.Baselayers](../baselayers/GeoLeaf_Baselayers_README.md)**: basemaps
