---
title: "GeoLeaf – A rich side panel"
description: "Describe a rich detail panel for a layer in its JSON configuration: long text, services, opening hours, photo gallery and tags."
---

# GeoLeaf – A rich side panel

A place described at length (a long text, services, opening hours, a gallery, tags) needs more than a
list of labels. This page shows how a layer describes such a panel, on a layer the package can
be read against: `carnet`, the places a visitor adds, in the demonstration profile `monde`
(`profiles/monde/layers/carnet/carnet_config.json`).

Everything happens in the layer's configuration, under `attributes.fields`. The options of each
field are listed in the [schema reference](https://github.com/geoleaf/geoleaf-js/blob/main/docs/reference/PROFILE_SCHEMA_REFERENCE.md).

---

## One field, one entry

Each entry says where the value is (`field`), what it is (`primitive`), how it is drawn (`widget`)
and where it shows (`display`):

```json
{
    "field": "properties.description_longue",
    "label": "Description",
    "primitive": "string",
    "widget": "longtext",
    "display": {
        "surfaces": ["sidepanel"],
        "presentation": { "accordion": true, "defaultOpen": true }
    }
}
```

The panel shows the fields in the order of the list. A field whose value is empty is left out:
a layer may declare more fields than each place fills.

---

## Folding the long sections

Two keys of `display.presentation` make a section collapsible, which keeps the panel short on a
phone:

| Key           | Effect                                                                          |
| ------------- | ------------------------------------------------------------------------------- |
| `accordion`   | The field becomes a section with a heading that opens and closes it.            |
| `defaultOpen` | The section is open when the panel opens. Without `accordion`, it does nothing. |

Opening one section closes the others.

`carnet` folds its long description (open at the start), its services, its opening periods and its
galleries. The title, the badges, the rating and the summary stay visible.

---

## What to use for what

| Content           | `primitive` | `widget`   | Value in the data                                                                                 |
| ----------------- | ----------- | ---------- | ------------------------------------------------------------------------------------------------- |
| Header image      | `string`    | `image`    | An address, with `presentation.hero: true`                                                        |
| Long text         | `string`    | `longtext` | Text                                                                                              |
| Services          | `string[]`  | `list`     | `["Passerelles", "Train du parc"]`                                                                |
| Tags              | `string[]`  | `tags`     | `["nature", "eau"]`                                                                               |
| Gallery           | `string[]`  | `gallery`  | Addresses of images                                                                               |
| Date or reading   | `string`    | `date`     | `"2025-01-09"`; with hours, `"2025-01-09T15:30:00Z"`, the time is shown in the device's time zone |
| Personal rating   | `number`    | `rating`   | `5`                                                                                               |
| Hours, free form  | `object[]`  | `table`    | One object per line, one key per column                                                           |
| Hours, by weekday | `object`    | `hours`    | `{ "mon": [{ "open": "09:00", "close": "18:00" }] }`                                              |
| Price             | `object`    | `price`    | `{ "amount": 25, "currency": "EUR" }`                                                             |
| Visitors' reviews | `object[]`  | `reviews`  | `[{ "authorName": "Camille", "rating": 5, "comment": "…" }]`                                      |

The last three are not used by `carnet`; their shapes are given below.

### Opening periods, as a table

Hours that follow seasons rather than weekdays read best as a table. The columns are named in
`options.columns`:

```json
{
    "field": "properties.horaires",
    "label": "Périodes d'ouverture",
    "primitive": "object[]",
    "widget": "table",
    "options": {
        "columns": [
            { "key": "periode", "label": "Période" },
            { "key": "horaire", "label": "Horaire" }
        ]
    },
    "display": {
        "surfaces": ["sidepanel"],
        "presentation": { "accordion": true }
    }
}
```

The data holds one object per line:

```json
{ "horaires": [{ "periode": "Tous les jours", "horaire": "08h00–18h00" }] }
```

### Opening hours by weekday

The `hours` widget draws one line per day, from Monday to Sunday. The keys are `mon`, `tue`, `wed`,
`thu`, `fri`, `sat` and `sun`; each holds a list of slots. A day without a slot, or whose first slot
says `"closed": true`, shows a dash.

```json
{
    "opening": {
        "mon": [
            { "open": "09:00", "close": "12:00" },
            { "open": "14:00", "close": "18:00" }
        ],
        "sun": [{ "closed": true }]
    }
}
```

Hours written as a sentence (« by reservation only ») are a `string` with the `text` widget.

### Price

The `price` widget formats `amount` in `currency` (an ISO 4217 code, euros when it is absent) the
way the visitor's browser writes amounts. A range or a condition (« from 25 to 42 € a night ») is a
`string` with the `text` widget.

### Reviews

Each review may hold `authorName`, `rating` (out of 5), `verified`, `comment` and `createdAt`,
shown as written. No other key is read. The panel shows the first five.
