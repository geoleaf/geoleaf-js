---
title: "Guide: GeoJSON layers"
description: "Declare several GeoJSON layers in a profile: data, styles, fields shown, clustering, visibility by theme and by code."
---

# Guide: GeoJSON layers

A profile shows as many GeoJSON layers as it declares. Each one has its data, its styles and the fields it shows; a **theme**
decides which of them are visible when the map opens.

---

## The three files

| File                              | What it holds                                   |
| --------------------------------- | ----------------------------------------------- |
| `config/core/layers.json`         | The list of the layers                          |
| `layers/<id>/<id>_config.json`    | One layer: data, styles, fields                 |
| `layers/<id>/styles/<style>.json` | One style of this layer: colours, rules, legend |

`config/core/themes.json` then says which layers each theme shows, and in which style.

---

## 1. List the layers

`Files.layersFile` of `profile.json` names the list, usually `config/core/layers.json`:

```json
{
    "layers": [
        {
            "id": "airports",
            "configFile": "layers/airports/airports_config.json",
            "layerManagerId": "transport"
        }
    ]
}
```

`layerManagerId` is the section of the layer manager that holds the layer. The sections are declared in `config/core/ui.json`,
under `layerManagerConfig.sections`.

---

## 2. Describe a layer

<!-- geoleaf:docs:schema layer-config -->

```json
{
    "id": "airports",
    "label": "Airports",
    "geometry": "point",
    "data": { "directory": "data", "file": "airports.geojson", "attribution": "OurAirports" },
    "styles": {
        "directory": "styles",
        "default": "default.json",
        "available": [{ "id": "default", "label": "Airports", "file": "default.json" }]
    },
    "attributes": {
        "titleField": "properties.name",
        "fields": [
            {
                "field": "properties.name",
                "label": "Name",
                "primitive": "string",
                "widget": "text",
                "display": { "surfaces": ["tooltip", "popup", "sidepanel"] }
            },
            {
                "field": "properties.iata",
                "label": "IATA code",
                "primitive": "string",
                "widget": "text",
                "display": { "surfaces": ["popup", "sidepanel"], "presentation": { "label": true } }
            }
        ]
    },
    "clustering": { "enabled": true, "maxClusterRadius": 50, "disableClusteringAtZoom": 10 }
}
```

| Key          | Description                                                                                                                                                                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | Required. The identifier used by the themes and by the API                                                                                                                                                                                                                                        |
| `label`      | The name shown in the layer manager                                                                                                                                                                                                                                                               |
| `geometry`   | What the layer draws: points, lines or polygons                                                                                                                                                                                                                                                   |
| `data`       | `directory` and `file` for a file of the profile, `dataUrl` for an address                                                                                                                                                                                                                        |
| `styles`     | The folder of the styles, the default one, and those the user can choose                                                                                                                                                                                                                          |
| `attributes` | The fields shown on hover (`tooltip`), on click (`popup`) and in the card (`sidepanel`)                                                                                                                                                                                                           |
| `clustering` | How the points are grouped, and with `style`, how a group is drawn: `steps` (`from`, `fillColor`, `radius`), `color`, `weight`, `label`. A key absent from `style` follows `modules.cluster.style`; `steps` is replaced as a whole. The settings of the whole profile are under `modules.cluster` |
| `labels`     | The labels drawn on the map                                                                                                                                                                                                                                                                       |
| `table`      | The columns of the table, read by the plugin `@geoleaf-plugins/table`                                                                                                                                                                                                                             |
| `zIndex`     | The place of the layer among the others: a higher one is drawn above                                                                                                                                                                                                                              |

Every key is in [LAYER_CONFIG.md](../config/LAYER_CONFIG.md).

Other sources use the same file: [vector tiles](./MVT_GUIDE.md), and a list of objects
[mapped onto points](../config/data-normalizer.md).

---

## 3. Give it a style

<!-- geoleaf:docs:schema style -->

```json
{
    "id": "default",
    "label": "Airports",
    "style": {
        "radius": 6,
        "fillColor": "#457b9d",
        "fillOpacity": 0.9,
        "color": "#ffffff",
        "weight": 1
    },
    "styleRules": [
        {
            "when": { "field": "properties.type", "operator": "==", "value": "large_airport" },
            "style": { "radius": 9, "fillColor": "#e63946" }
        }
    ],
    "legend": { "label": "Airports" }
}
```

The first rule that matches wins; an entity no rule matches keeps `style`. The legend of the map is drawn from the active style.

---

## 4. Show it

A layer opens visible when the active theme says so, in `config/core/themes.json`. The user then turns it on and off in the
**layer manager**; the legend follows, and has no switch of its own.

---

## From the application

`GeoLeaf.Layers` acts on the layers once the map is ready:

```js
document.addEventListener("geoleaf:app:ready", () => {
    // Hide a layer. The last argument says who asks: "user", "theme" or "system"
    GeoLeaf.Layers.setVisibility("airports", false, "system");
});

document.addEventListener("geoleaf:layer:toggle", (event) => {
    console.log(event.detail.layerId, event.detail.visible);
});
```

The events are emitted on `document`, not on the map. The whole list is in [EVENTS_API.md](../EVENTS_API.md), and the methods in
the [API reference](../API_REFERENCE.md).

`GeoLeaf.Legend.setLayerVisibility()` changes the legend only: to show or hide a layer, use `GeoLeaf.Layers.setVisibility()`.

---

## When a layer does not appear

1. Check the files against the [published schemas](../schema/README.md) (`npm run validate:profiles` in this repository): a key the schema does not know is named there. The browser console does not name it.
2. Check that the active theme shows the layer, and that the `id` is the same in the three files.
3. Check the address of the data in the network tab of the browser.
4. Check the zoom: a style can limit a layer to a range of scales.

---

## See also

- [LAYER_CONFIG.md](../config/LAYER_CONFIG.md) — every key of a layer
- [PROFILE_JSON_REFERENCE.md](../PROFILE_JSON_REFERENCE.md) — the files of a profile
- [MVT_GUIDE.md](./MVT_GUIDE.md) — vector tiles
- [Layer manager](../layer-manager/GeoLeaf_LayerManager_README.md) and [Legend](../legend/GeoLeaf_Legend_README.md)
