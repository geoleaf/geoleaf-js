---
title: "Layer Configuration Schema"
description: "Structure of a GeoLeaf layer configuration file: naming, directory layout, data source, styles, attributes and interactions."
---

# Layer Configuration Schema

## Overview

This document defines the structure and requirements for layer configuration files in GeoLeaf. Each layer in a profile requires a `*_config.json` file that defines how the layer should be loaded, displayed, and styled.

## File Naming Convention

Configuration files follow the pattern: `<layer-id>_config.json`

Example: `villes_principales_config.json` for a layer with ID `villes_principales`

## Directory Structure

```
profiles/
└── <profile-name>/
    └── layers/
        └── <layer-id>/
            ├── <layer-id>_config.json        (Layer configuration)
            ├── data/
            │   └── <layer-id>.geojson        (Geographic data)
            └── styles/
                ├── defaut.json               (Default style)
                ├── <style-name>.json         (Additional styles)
                └── ...
```

## Configuration Properties

### Properties

Only `id` is required. When `styles` is present, its `directory` and `default` are required too.

| Property                                    | Type    | Description                                                                                                                      |
| ------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                        | string  | Unique identifier of the layer, the one the themes and the API use                                                               |
| `label`                                     | string  | Name shown in the layer manager                                                                                                  |
| `geometry`                                  | string  | `"point"`, `"polygon"`, `"polyline"`, `"line"`, `"multipoint"`, `"multipolygon"`, `"multiline"`, `"fill-extrusion"` or `"mixed"` |
| `type`                                      | string  | Free tag                                                                                                                         |
| `zIndex`                                    | number  | Stacking order: a higher value is drawn above                                                                                    |
| `data`                                      | object  | The source: `directory` and `file` for a GeoJSON file of the profile, or one of the other sources of the schema                  |
| `styles`                                    | object  | `directory`, `default` (file name) and `available[]` (table below)                                                               |
| `attributes`                                | object  | What the tooltip, the popup and the card show (`titleField`, `fields[]`)                                                         |
| `labels`                                    | object  | Labels drawn on the map                                                                                                          |
| `showIconsOnMap`                            | boolean | Draws the icons of the taxonomy on a point layer (default: `false`)                                                              |
| `interactiveShape`                          | boolean | Click and hover on the shape (default: `true`)                                                                                   |
| `interaction`                               | object  | How a click and a hover are handled                                                                                              |
| `clustering`                                | object  | Clustering (`enabled`, `maxClusterRadius`, `disableClusteringAtZoom`, `style`)                                                   |
| `table`                                     | object  | Data table (`enabled`, `columns[]`, `defaultSort`)                                                                               |
| `legends`                                   | object  | Legend files (`directory`, `default`)                                                                                            |
| `showInLayerManager`                        | boolean | `false` keeps the layer out of the layer manager                                                                                 |
| `themeable`                                 | boolean | `false` keeps the themes from changing its visibility or its style (default: `true`)                                             |
| `searchable`                                | object  | What the text search reads in this layer                                                                                         |
| `edition`, `editableGeometryTypes`, `write` | —       | Editing and sending, with the plugin `@geoleaf-plugins/editor`                                                                   |
| `offline`                                   | object  | What the layer keeps on the device                                                                                               |
| `time`, `join`                              | object  | Dates of the layer (plugin `@geoleaf-plugins/timeline`); join with a table                                                       |
| `plugin`                                    | string  | The plugin that loads the layer                                                                                                  |

> The type and the values of each key are in the published schema `layer-config.schema.json`: [schema/README.md](../schema/README.md).

### Style Item Properties

Each item in `styles.available` has these properties (`id` and `file` are required, `label` is not):

| Property | Type   | Description                      | Example         |
| -------- | ------ | -------------------------------- | --------------- |
| `id`     | string | Unique identifier for this style | `"defaut"`      |
| `label`  | string | Display name in style selector   | `"Default"`     |
| `file`   | string | Filename of the style JSON       | `"defaut.json"` |

## Complete Schema (JSON Schema)

See [schema/README.md](../schema/README.md) for the formal JSON Schema documentation.

## Example Configuration

<!-- geoleaf:docs:schema layer-config -->

```json
{
    "id": "villes_principales",
    "label": "Villes principales",
    "zIndex": 94,
    "geometry": "point",
    "data": {
        "directory": "data",
        "file": "villes_principales.geojson"
    },
    "styles": {
        "directory": "styles",
        "default": "defaut.json",
        "available": [
            {
                "id": "defaut",
                "label": "défaut",
                "file": "defaut.json"
            },
            {
                "id": "population",
                "label": "population",
                "file": "population.json"
            }
        ]
    }
}
```

### Complete Example (with optional properties)

`attributes` is the one list that says which property is shown where: each field names the
surfaces it appears on — `tooltip` (hover), `popup` (click), `sidepanel` (opened from the popup).

<!-- geoleaf:docs:schema layer-config -->

```json
{
    "id": "villes_principales",
    "label": "Villes principales",
    "type": "geojson",
    "geometry": "point",
    "zIndex": 94,
    "interactiveShape": true,
    "showIconsOnMap": false,
    "data": {
        "directory": "data",
        "file": "villes_principales.geojson"
    },
    "styles": {
        "directory": "styles",
        "default": "defaut.json",
        "available": [{ "id": "defaut", "label": "Défaut", "file": "defaut.json" }]
    },
    "attributes": {
        "titleField": "properties.name",
        "fields": [
            {
                "field": "properties.name",
                "label": "Nom",
                "primitive": "string",
                "widget": "text",
                "display": {
                    "surfaces": ["tooltip", "popup", "sidepanel"],
                    "presentation": { "emphasis": "title" }
                }
            }
        ]
    },
    "table": {
        "enabled": true,
        "columns": [{ "field": "properties.name", "label": "Nom", "sortable": true }],
        "defaultSort": { "field": "properties.name", "order": "asc" }
    },
    "clustering": { "enabled": true, "maxClusterRadius": 80, "disableClusteringAtZoom": 12 }
}
```

## Usage in Code

The layer configuration is loaded and used throughout GeoLeaf:

### Loading

- Loaded from: `profiles/<profile-id>/layers/<layer-id>/<layer-id>_config.json`
- Parsed as JSON; the schema is checked beforehand, by `npm run validate:profiles` or by your own CI with `@geoleaf/core/schemas`

### Display

- `label` is shown in the layer manager/control panel
- `zIndex` determines the stacking order in the map

### Data

- `data.file` path is resolved to load the GeoJSON features
- `data.directory` provides the base path (default: `data/`)

### Styling

- `styles.default` is applied when the layer first loads
- `styles.available` populates the style selector UI
- Users can switch between available styles; each has its own JSON definition file

## Validation

All layer configuration files should be validated against the schemas documented in [schema/README.md](../schema/README.md) to ensure consistency.

## Common Mistakes

**Incorrect**: missing `label` at top level

```jsonc
{
  "id": "my_layer",
  // Missing "label" here
  "zIndex": 50,
  ...
}
```

**Correct**: include a readable label

```jsonc
{
  "id": "my_layer",
  "label": "My Layer Display Name",
  "zIndex": 50,
  ...
}
```

---

**Incorrect**: style IDs not matching between file name and content

```jsonc
"available": [
  {
    "id": "my_style",
    "label": "My Style",
    "file": "different_name.json"  // Inconsistent naming
  }
]
```

**Correct**: consistent naming

```jsonc
"available": [
  {
    "id": "my_style",
    "label": "My Style",
    "file": "my_style.json"  // Matches the ID
  }
]
```
