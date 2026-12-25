# `@geoleaf-plugins/spatial-join`

MIT plugin for [GeoLeaf](https://geoleaf.dev). It counts the points of one layer that fall in each
polygon of another — or sums, or averages, one of their fields — and writes the result on the
polygons as ordinary properties. A style by classes or by proportional symbols then reads them like
any other field, and popups, the table and filters see them too.

It mounts `GeoLeaf.SpatialJoin` and registers itself with the core at load time.

## Installation

```sh
npm install @geoleaf-plugins/spatial-join
```

Load it **after** `@geoleaf/core` and **before** `GeoLeaf.boot()`: it starts on
`geoleaf:app:ready` and computes as the layers load. Loaded after the boot, it starts at once on the
layers already there.

```html
<script type="module" src="./geoleaf.esm.js"></script>
<script type="module" src="./geoleaf-spatial-join.plugin.js"></script>
```

## Declaring a join

```json
{
    "enabled": true,
    "joins": [
        {
            "id": "sites-per-zone",
            "points": "sites",
            "contours": "zones",
            "aggregates": [
                { "op": "count", "as": "site_count" },
                { "op": "mean", "field": "capacity", "as": "mean_capacity" }
            ]
        }
    ]
}
```

- `points` and `contours` are two **different** layers of the profile. A point is a `Point`, or a
  `MultiPoint` placed by its first position; a contour is a `Polygon` or a `MultiPolygon`, holes
  included.
- `op` is `count`, `sum` or `mean`; `sum` and `mean` need `field`. A value counts when it is a
  finite number or a string that reads as one; any other value adds nothing to a sum and stays out
  of a mean. A contour without a point gets `0` for a count and a sum, `null` for a mean.
- A point inside two contours goes to the **first** in the layer's order: nothing is counted twice.
- A join whose points are the contours of another join is **refused**: no chain, so no loop.

A join runs once its contours are on the map (its points too, with a core older than 3.33.0 or a
source it cannot read without showing the layer), then again after any write of either layer (a point
added, a refresh, a layer built again by a theme): one run per burst of writes, `debounceMs` after
the last. It writes the contours through `GeoLeaf.Layers.setData`, then asks the core to compute
their style again, `GeoLeaf.Layers.restyle` (`@geoleaf/core` 3.27.0 and later; with an older core,
the values are written and a style by classes keeps the bounds it computed first).

## Configuration (`modules.spatial-join.*`)

Every key below is read through `src/config.ts`, the plugin's single door onto the profile.
A key absent from the profile takes the default shown here.

| Key          | Type      | Default | Description                                                                                                             |
| ------------ | --------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| `enabled`    | `boolean` | `true`  | Runs the joins. Switching it off leaves the bundle loaded but inert.                                                    |
| `joins`      | `array`   | `[]`    | The joins, as above. A join the plugin cannot run is refused and reported, never dropped in silence.                    |
| `worker`     | `boolean` | `true`  | Computes in a worker. `false` keeps the main thread, a slice of polygons at a time.                                     |
| `debounceMs` | `number`  | `150`   | Quiet time, in milliseconds, after a write of either layer before computing again. Negative or not finite: the default. |

### The worker, and the Content-Security-Policy

The worker is built from the plugin's own code through a `blob:` URL: there is no second file to
serve. It needs `worker-src blob:` (or `blob:` in `script-src` when `worker-src` is absent) in the
page's Content-Security-Policy. Without it, the browser refuses the worker — and logs that refusal
in the console — and the plugin computes on the main thread instead, a slice of polygons at a
time. The result is the same; the report says where it ran (`mode`).

## Public API (`GeoLeaf.SpatialJoin`)

| Member          | Description                                                                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getReport(id)` | The last report of a join, or `null` before its first run.                                                                                         |
| `getReports()`  | The last report of every join, refused ones included.                                                                                              |
| `refresh(id)`   | Runs a join now, its points read again from their source. Resolves with its report, or `null` for an unknown id or when a layer changed meanwhile. |

A join does not wait for its **points** to be shown: with a core that has
`GeoLeaf.Layers.readDeclared` (3.33.0 and later), the points of a layer the map has not loaded
are read from where the profile declares them — a GeoJSON file, a remote address or an inline
payload. A source the core cannot read that way (a plugin's loader, an OGC API, tiles, the
device's store) leaves the join `waiting`, with the reason, until a theme shows the layer. The
**contours** must be on the map: the join writes on them.

What was read serves the runs that follow, for five minutes at most: editing the contours does not
download the points again. The source is asked again as soon as the points layer is shown or
written on the map, and on every `refresh(id)` — which is how a host that knows the source moved
gets the new points at once.

Each run also dispatches `geoleaf:spatial-join:report` on `document`, carrying the report:

| Field      | Meaning                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------- |
| `status`   | `ok`, `waiting` (a layer is not there yet, see below), `refused` (with `reason`) or `error` |
| `points`   | Point features read                                                                         |
| `contours` | Polygon features read                                                                       |
| `assigned` | Points inside a polygon                                                                     |
| `outside`  | Points inside no polygon — normal when the points cover more ground than the polygons       |
| `invalid`  | Point features without a usable position, left out                                          |
| `empty`    | Polygons that hold no point                                                                 |
| `mode`     | `worker` or `main`                                                                          |
| `ms`       | Duration of the run                                                                         |
| `written`  | `false` when the polygons already carried these values: nothing was written                 |
| `restyled` | `true` when the polygons' style was computed again                                          |

A join that places none of its points almost always names the wrong layer.

## License

MIT © 2026 Mattieu Pottier
