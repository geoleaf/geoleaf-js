# `@geoleaf-plugins/studio`

MIT plugin for [GeoLeaf](https://geoleaf.dev): a profile editor that runs inside the application.
It opens a window docked to the side of the map, shows the profile being written as tabs that
mirror its files (`profile.json`, the core files, one tab per plugin, one per layer), and keeps
the draft in the browser between two visits.

It mounts `GeoLeaf.Studio` and registers itself with the core at load time.

> **Early state.** This version holds the plugin's frame: the window, the tabs, adding and
> removing a layer or a plugin, undo and redo, and the saved draft. Editing the content of a
> file, validating and exporting the profile come in later versions.

## Installation

```sh
npm install @geoleaf-plugins/studio
```

Load it **after** `@geoleaf/core` and **before** `GeoLeaf.boot()` — the plugin registers itself
on import, and the core reads that registry once, at boot.

```html
<script type="module" src="./geoleaf.esm.js"></script>
<script type="module" src="./geoleaf-studio.plugin.js"></script>
```

### What a page pays for the button

The bundle a page loads holds the toolbar button and the `GeoLeaf.Studio` namespace, nothing
else. The studio itself — window, editing model, storage, stylesheet, full dictionaries — is a
separate chunk the plugin fetches by `import()` the first time the studio opens. Deploy every
`geoleaf-studio.*.js` file of `dist/` next to the entry: the browser resolves the chunk
relatively to it.

### Where the draft lives

The draft is saved in the browser's IndexedDB, in a database named `geoleaf-studio`, shortly
after each change and when the page is hidden. It holds the profile's files and nothing else: no
token, no key, no credential is ever written there. Where IndexedDB is unavailable (a private
window in some browsers), the studio works and keeps the draft as long as the page lives.

## Configuration (`modules.studio.*`)

Every key below is read through `src/config.ts`, the plugin's single door onto the profile.
A key absent from the profile takes the default shown here.

| Key          | Type      | Default | Description                                                                          |
| ------------ | --------- | ------- | ------------------------------------------------------------------------------------ |
| `enabled`    | `boolean` | `true`  | Mounts the plugin. Switching it off leaves the bundle loaded but inert.              |
| `showButton` | `boolean` | `true`  | Shows the toolbar button. Read by the core registry through the slot's `profileKey`. |

This table is **gated**: `check-plugin-readme-config.cjs` requires every member of
`PluginConfig` (`src/config.ts`) to appear here. Add a key to the interface without documenting
it and the gate reddens — a setting read at runtime and written down nowhere is one an
integrator cannot find.

## Public API (`GeoLeaf.Studio`)

| Member    | Description                                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `open()`  | Opens the studio, loading it on the first call; a draft saved by an earlier visit is offered back. Resolves to `false` when `enabled` is `false` or the studio could not load. |
| `close()` | Closes the studio. The draft is saved first and offered back at the next opening.                                                                                              |

## Keyboard

The tabs follow the WAI-ARIA tab pattern: one tab in the tab order per row, arrow keys, `Home`
and `End` move and select. `Ctrl+Z` undoes and `Ctrl+Y` redoes, except while typing in a field.
On a narrow screen each row of tabs is also offered as a drop-down list.

## License

MIT © 2026 Mattieu Pottier
