---
title: "GeoLeaf — Mapping an external source"
description: "Turn the answer of an API that is not GeoJSON into a layer: the mapping file, its paths, what is kept and what is dropped."
---

# GeoLeaf — Mapping an external source

A layer reads GeoJSON. When a source answers a plain list of objects instead, a **mapping** says which of its fields gives the
identifier, the title and the position of each point.

GeoLeaf does not guess field names: without a mapping, only a list that already has the expected shape becomes points.

---

## What an item needs

| Field                                      | Required | Description                                                            |
| ------------------------------------------ | -------- | ---------------------------------------------------------------------- |
| `id`                                       | Yes      | Not empty. A number is converted to text                               |
| `title`                                    | Yes      | The name of the point. `label` alone is accepted, but does not name it |
| `location`, as `{ lat, lng }`, or `latlng` | Yes      | The position, in decimal degrees                                       |
| `attributes`                               | No       | Every other property: what the fields of the layer and its table read  |

An item without an identifier or a title is dropped, with a warning in the console. So is one whose coordinates are `null` or text: they must be numbers.

⚠️ Once mapped, an item whose coordinates are absent is not dropped: it is placed at 0, 0. Filter those out at the source.

A GeoJSON source needs none of this: it is passed on as it is.

---

## 1. Declare the mapping

`Files.mappingFile` of `profile.json` names the file:

```json
{
    "Files": {
        "mappingFile": "config/core/mapping.json"
    }
}
```

The file holds **one block per source**. The left side is the field GeoLeaf expects, the right side the path in the source:

```json
{
    "gbif": {
        "description": "Occurrences of the GBIF API, as points",
        "source": "https://api.gbif.org/v1/occurrence/search",
        "mapping": {
            "id": "key",
            "title": "vernacularName",
            "location.lat": "decimalLatitude",
            "location.lng": "decimalLongitude",
            "attributes.species": "species",
            "attributes.country": "country"
        }
    }
}
```

`description` and `source` are notes for the reader.

---

## 2. Name it in the layer

<!-- geoleaf:docs:schema layer-config -->

```json
{
    "id": "lynx",
    "label": "Lynx",
    "geometry": "point",
    "data": {
        "directory": "data",
        "file": "occurrences.json",
        "mapping": "gbif",
        "itemsPath": "results"
    }
}
```

- `data.mapping` names the block. It is required: without it the answer is not mapped, even when the file holds a single block.
- `data.itemsPath` gives the path of the list when the answer wraps it, as `{ "results": [ … ] }` does.

---

## Paths

- Dots go down into objects: `"location.lat": "coords.latitude"` reads `coords.latitude`.
- An element of a list is a segment too: `categories.0` is its first element. `categories[0]` is not read.
- A mapping copies values. It neither joins nor computes.

---

## Example

The API answers:

```json
[
    {
        "restaurant_id": "rest_123",
        "restaurant_name": "Le Petit Bistrot",
        "geo": { "lat": 48.8566, "lon": 2.3522 },
        "contact_info": { "tel": "0123456789" }
    }
]
```

The mapping:

```json
{
    "restaurants": {
        "mapping": {
            "id": "restaurant_id",
            "title": "restaurant_name",
            "location.lat": "geo.lat",
            "location.lng": "geo.lon",
            "attributes.phone": "contact_info.tel"
        }
    }
}
```

---

## Other formats

GPX, KML, KMZ, CSV and TopoJSON files are read by the plugin `@geoleaf-plugins/file-import`.

---

## See also

- [GeoJSON layers](../geojson/GEOJSON_LAYERS_GUIDE.md) — declaring a layer
- [PROFILE_JSON_REFERENCE.md](../PROFILE_JSON_REFERENCE.md) — the files of a profile
