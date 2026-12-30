# `@geoleaf-plugins/timeline`

MIT plugin for [GeoLeaf](https://geoleaf.dev): a map that moves through time. Layers and basemaps
declare their dates; a bar at the foot of the map plays them, with a fade from one date to the next.

Every dated layer follows the same bar: fires year by year, forest cover by county, an aerial photo
of 1950 then one of 2000, a satellite service with a date in its address.

## Installation

```sh
npm install @geoleaf-plugins/timeline
```

Load it **after** `@geoleaf/core` and **before** `GeoLeaf.boot()`: the plugin registers itself on
import, and the core reads that registry once, at boot. It needs `@geoleaf/core` 4.0 or later.

```html
<script type="module" src="./geoleaf.esm.js"></script>
<script type="module" src="./geoleaf-timeline.plugin.js"></script>
```

## Dating a layer

Dates are written in the layer's own configuration, in a `time` block. **One form per layer:**

| Form                              | For                                              | What changes on the map     |
| --------------------------------- | ------------------------------------------------ | --------------------------- |
| `field`                           | Features that each carry a date: fires, permits  | The features shown          |
| `start` and `end`                 | Features that appear, then disappear             | The features shown          |
| `from`, and `to`                  | A whole layer that stands for a date or a period | The layer shown             |
| `columns` and `as`                | The same areas, with one property per date       | Their colour, or their size |
| `dates`, with `param` or `{time}` | An image service with a date in its address      | The image asked for         |

```json
{ "id": "fires", "time": { "field": "year" } }
```

```json
{
    "id": "forest",
    "time": { "as": "forest", "columns": { "1990": "forest_1990", "2020": "forest_2020" } }
}
```

```json
{
    "id": "satellite",
    "data": {
        "raster": { "kind": "xyz", "url": "https://tiles.example.com/{time}/{z}/{x}/{y}.png" }
    },
    "time": { "dates": { "from": "2000", "to": "2020", "step": "P1Y" } }
}
```

- **A date stands for all it names**: `2010` is the whole year, `2010-03` the month. Yearly and
  monthly layers agree without any setting.
- Dates are `2010`, `2010-03`, `2010-03-05`, or ISO 8601 with a time. A time without a zone is UTC. A
  feature whose date does not read is not shown, and the console says how many there are.
- A regular step starts at the very date written: `2026-12-28T18:00:00Z` with `P1D` falls at 18:00 every day.
- `cumulative: true` keeps on the map what has already appeared.
- `hold: false` shows nothing between two dates; by default the last one stays.
- With `columns`, write the style, the legend and the card on the name given by `as`. Classes and
  proportional circles are computed on **every** date, so a colour keeps its meaning.
- Vector tiles never hand their features over: give their `dates` beside `field`.
- A layer without a `time` block is always there.

### The last days, the next ones

A date can be written **from now**, and is read each time the map opens: `now`, `now-P7D` (seven days
ago), `now+PT6H` (in six hours). One unit at a time: `Y`, `M`, `W`, `D`, or `T…H` and `T…M`.

```json
{ "time": { "dates": { "from": "now-P7D", "to": "now-P1D", "step": "P1D" }, "hold": false } }
```

```json
{
    "time": {
        "dates": { "from": "now+PT6H", "to": "now+P5D", "step": "PT6H" },
        "param": "TIME",
        "hold": false
    }
}
```

- With a step, the date falls on the start of the step, in UTC: 0:00, 6:00, 12:00 or 18:00 for `PT6H`, a
  Monday for `P1W`. Without one, a move by days or more gives a day.
- **Most services run late.** Stop at the last date yours has: `now-P1D` for one that publishes a day the
  next morning. Beyond, the image is missing, and the bar says so.
- A map left open keeps its dates until it is loaded again.

A **basemap** takes `from` and `to`, or `dates`. When the active basemap stands for a period, the
timeline goes from one dated basemap to the next.

## The bar

Previous date, play or pause, next date, the date shown, a cursor, a loop button, and one speed button: each press goes from
×1 to ×4, then back to ×1. Pressed, the loop button starts again after the last date; `loop` says how it is at first. The bar shows when a dated layer is on, and leaves with the last one. The
user can close it, which pauses playback; the menu's Timeline button brings it back. The
keyboard works on the cursor: arrows, Page Up, Page Down, Home, End.

A click on a feature stops playback and opens its usual card. So does leaving the tab. A visitor who
asks for less motion gets the dates without a fade.

As soon as one of its dates is still to come, the bar marks **now** on the axis, cuts what follows in dashes,
and writes “Forecast” under the date. The date alone decides: planned works read as a forecast too, and
`showNow: false` hides it all.

With `showSettings: true`, visitors get a calendar button. It opens the **scale and the period**: the dates of the data, or a day, a week, a month, a
quarter, a half-year or a year at a time; a start and an end, both included. The loop moves there, next to a button that goes back to the present. A choice applies at once, for this
visit; Reset gives the profile's settings back. Quarters and half-years follow the calendar year, weeks start on
Monday. A scale finer than the data repeats what it shows; a coarser one shows together all that falls in a step.

While a date is read, the next one is drawn ahead, unseen: all the layers change together. A slow source
is waited for, `maxWaitSeconds` at most; one that gives nothing for a date does not stop playback, and a
message names it, once.

**A heavy layer.** On a graphics card, 35 000 areas fade at full speed. What costs most is their
outline: a layer the card already draws slowly fades no faster than it draws.

## In the menu

The plugin declares one function, `timeline.bar`: a panel at the foot of the map, in the bottom row when the profile
has no menu file. It is proposed only when a layer or a basemap of the profile carries a `time` block. The bar
needs the interface of the core; without it, `GeoLeaf.Timeline` drives the dates alone.

## Without writing JSON

The GeoLeaf MCP server (`@geoleaf/mcp`, 0.6 or later) finds the dates of a source, writes the `time` blocks
and sets the bar: ask an assistant for "the fires of the last ten years, month by month", or for "the rain
of the last seven days, then the forecast".

## Configuration (`modules.timeline.*`)

| Key              | Type      | Default   | Description                                                                                                                           |
| ---------------- | --------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`        | `boolean` | `true`    | `false`: no bar, and every layer is drawn whole.                                                                                      |
| `initialDate`    | `string`  | `"first"` | Date shown at first: `first`, `last`, or a date; `now` opens on the present.                                                          |
| `step`           | `string`  | `null`    | The scale: `P1D`, `P1W`, `P1M`, `P3M`, `P6M`, `P1Y`, or a step such as `PT1H`. Without it, the timeline stops at every date declared. |
| `start`          | `string`  | `null`    | The first date of the axis, included; that of the data by default.                                                                    |
| `end`            | `string`  | `null`    | The last date of the axis, included; that of the data by default.                                                                     |
| `showSettings`   | `boolean` | `false`   | Shows the calendar button: visitors change the scale and the bounds themselves.                                                       |
| `showNow`        | `boolean` | `true`    | Marks the present and says “Forecast” on a later date, when the axis holds one.                                                       |
| `stepSeconds`    | `number`  | `2`       | Seconds spent on a date at ×1, the fade aside. From 0.5 to 60.                                                                        |
| `fadeSeconds`    | `number`  | `0.5`     | Seconds a fade lasts, half of the time spent on a date at most. `0`: none. Up to 5.                                                   |
| `maxWaitSeconds` | `number`  | `10`      | Longest wait for a source, in seconds. From 1 to 60.                                                                                  |
| `loop`           | `boolean` | `false`   | The loop button is pressed at first.                                                                                                  |

A number out of range is brought back into it; a value of another type is ignored.

## Public API (`GeoLeaf.Timeline`)

| Member               | Description                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `getState()`         | The date shown, its place, how many there are, whether it plays, the speed, the loop.         |
| `getDates()`         | Every date, in order, as text.                                                                |
| `getAxis()`          | The scale and the bounds: `step`, `start`, `end`; `null` for what follows the data.           |
| `setAxis(axis)`      | Changes them, as `modules.timeline` writes them. `false` when it cannot, and nothing changes. |
| `goTo(date)`         | Goes to the date that holds a moment. Resolves to `false` when it cannot.                     |
| `play()`             | Starts playing. `false` with fewer than two dates.                                            |
| `pause()`            | Stops on the date shown.                                                                      |
| `setSpeed(speed)`    | 1, 2, 3 or 4.                                                                                 |
| `setLoop(isLooping)` | `true`: starts again after the last date; `false`: stops there.                               |

Every change of date sends `geoleaf:timeline:change` on `document`, with `date`, `index`, `count` and
`isPlaying`.

```ts
document.addEventListener("geoleaf:timeline:change", (event) => {
    const { date, isPlaying } = (event as CustomEvent).detail;
    console.log(date, isPlaying);
});
await GeoLeaf.Timeline.goTo("2010");
```

## Limits

- The date never goes in the address of a GeoJSON file or of a vector style.
- Labels change with the date, without a fade. So do circles whose opacity depends on a property.
- A table or an export reads the date shown once the timeline stops.

## License

MIT © 2026 Mattieu Pottier
