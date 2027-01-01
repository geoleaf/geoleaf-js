# `@geoleaf-plugins/guided-tour`

MIT plugin for [GeoLeaf](https://geoleaf.dev): a guided tour of the map. A drop stands against each
button, and a bubble says what it is for, chapter by chapter. It mounts `GeoLeaf.GuidedTour`.

- **It shows what this map has.** The tour reads the functions the interface draws and the modules
  that are on: a plugin left out of the profile, or off, leaves no trace in it.
- **The interface stays usable.** No veil, no focus trap: the button shown can be pressed during
  the step.
- **The map is put back.** Theme, basemap, layers, filter, panels and view are as they were before.

## Installation

```sh
npm install @geoleaf-plugins/guided-tour
```

Load it **after** `@geoleaf/core` and **before** `GeoLeaf.boot()` — the plugin registers itself
on import, and the core reads that registry once, at boot.

```html
<script type="module" src="./geoleaf.esm.js"></script>
<script type="module" src="./geoleaf-guided-tour.plugin.js"></script>
```

Copy every file of `dist/`: the page loads the entry, and the tour itself is fetched when someone
takes it, with the texts of one language. It needs `@geoleaf/core` 4.3.0 or later.

## The question of the first visit

Once the application is ready, a window asks whether to start: **Start** follows the short chapter,
**Skip** closes it, **All chapters** opens the list. The answer is kept on the device and the
question does not come back. It is not asked:

- on a shared view, whose address carries the position of the map;
- when the map is held in a frame of another page;
- when the profile sets `enabled: false`.

> An application that adds this plugin shows the question to every visitor, those who already know
> the map included. Set `enabled: false` in the profiles where that is not wanted.

`GeoLeaf.Storage.forgetDevice()` erases the answer and the chapters seen.

## Configuration (`modules.guided-tour.*`)

| Key       | Type       | Default | Description                                                                                                       |
| --------- | ---------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `enabled` | `boolean`  | `true`  | Offers the tour. `false`: no question, no function in the settings, and the API answers `false` or an empty list. |
| `steps`   | `object[]` | —       | Steps the profile changes, in order. See below.                                                                   |

### Steps of a profile

An entry names a function of the interface, and says what becomes of its steps:

```json
{
    "steps": [
        {
            "function": "table.panel",
            "title": "The list of wells",
            "text": "Every well of the district, with its last reading."
        },
        { "function": "print.panel", "action": "remove" },
        {
            "function": "myapp.report",
            "action": "add",
            "chapter": "share",
            "title": "Report a fault",
            "text": "Sends the service what you see on the map."
        }
    ]
}
```

| Key        | Type     | Default  | Description                                                                                                                                                                                       |
| ---------- | -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `function` | `string` | required | The id of the function, a function of the host application included.                                                                                                                              |
| `action`   | `string` | —        | `replace`, or nothing, puts this step in place of those about the function; `add` puts it after them; `remove` takes them away; `open` puts it first in the short chapter: what the map is about. |
| `title`    | `string` | required | At most 80 characters. Not read by `remove`.                                                                                                                                                      |
| `text`     | `string` | required | At most 400 characters. Not read by `remove`.                                                                                                                                                     |
| `chapter`  | `string` | —        | Where the step goes when no chapter speaks about the function yet; `tools` unless it is said.                                                                                                     |

The texts are written in the language of the profile, and drawn as text: markup is dropped. A step whose function is not
drawn on the map does not appear. An entry that cannot be read is ignored, and said in the console.

## In the menu

| Function              | Kind   | Without a menu file | Does                       |
| --------------------- | ------ | ------------------- | -------------------------- |
| `guided-tour.summary` | Action | In the settings     | Opens the list of chapters |

A profile that has a menu file lists this function itself, or it is not drawn:

```json
{
    "settings": [{ "function": "guided-tour.summary" }]
}
```

## Keyboard

| Key                       | Does                                                     |
| ------------------------- | -------------------------------------------------------- |
| Right arrow, or Enter     | Next step                                                |
| Left arrow                | Previous step                                            |
| Tab, from the last button | Goes to the thing shown                                  |
| Escape                    | Leaves the tour; a window opened over it is closed first |

## Public API (`GeoLeaf.GuidedTour`)

| Member             | Description                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `start(chapters?)` | Follows a chapter, several, or all of them, then opens the list. Resolves to `false` when the tour is off, cannot be fetched, or has nothing to show for these chapters. |
| `openSummary()`    | Opens the list of chapters. Resolves to `false` when there is nothing to show.                                                                                           |
| `listChapters()`   | Resolves to the chapters that have something to show here: `id`, `label`, `isSeen`.                                                                                      |
| `stop()`           | Ends the running tour. Resolves once the map is put back.                                                                                                                |
| `isRunning()`      | Whether a tour is running.                                                                                                                                               |

```ts
await GeoLeaf.GuidedTour.start("essentials");
```

The chapters: `essentials`, `map`, `profiles`, `themes`, `find`, `cards`, `routes`, `relief`,
`table`, `tools`, `time`, `share`, `settings`.

## Events

Dispatched on `document`:

| Event                         | `detail`                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------- |
| `geoleaf:guided-tour:started` | `{ chapters }`                                                                   |
| `geoleaf:guided-tour:step`    | `{ chapter, step, rank, count }`, at each step shown                             |
| `geoleaf:guided-tour:ended`   | `{ chapters, reason }`: `finished`, `quit` by the user, or `stopped` by `stop()` |

## License

MIT © 2026 Mattieu Pottier
