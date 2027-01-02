# `@geoleaf-plugins/studio`

MIT plugin for [GeoLeaf](https://geoleaf.dev): a profile editor that runs inside the application.
It opens a panel beside the map, shows the profile being written as tabs that
mirror its files (`profile.json`, the core files, one tab per plugin, one per layer), and keeps
the draft in the browser between two visits.

It mounts `GeoLeaf.Studio` and registers itself with the core at load time.

The author also composes the menu of the interface — its tabs, the functions each holds, the bottom
pane and the settings — and tries it on the page before taking the profile out.

An author can start a profile or open an existing one (a zip archive, or a profile the
application serves), edit its files, layers and styles with a preview on the map, validate it,
and take it out of the browser: as a zip to drop under `profiles/`, or published file by file to
the server the application reads its profiles from.

A QGIS style (`.qml`) imports as a new style of a layer: single symbol, categorized and graduated
renderers, simple symbols, hatched fills, casings, simple labels and scale ranges; what has no
GeoLeaf equivalent is listed after the import, and no existing style is replaced.

## Installation

```sh
npm install @geoleaf-plugins/studio
```

It needs `@geoleaf/core` 4.0 or later (peer dependency): the studio validates a profile
against that version's schemas, and freezes graduated classes with its join capability.

Load it **after** `@geoleaf/core` and **before** `GeoLeaf.boot()` — the plugin registers itself
on import, and the core reads that registry once, at boot.

```html
<script type="module" src="./geoleaf.esm.js"></script>
<script type="module" src="./geoleaf-studio.plugin.js"></script>
```

### What a page pays for the button

The bundle a page loads holds the menu button and the `GeoLeaf.Studio` namespace, nothing
else. The studio itself — panel, editing model, storage, stylesheet, the words of the language shown —
is a separate chunk the plugin fetches by `import()` the first time the studio opens. Deploy every
`geoleaf-studio.*.js` file of `dist/` next to the entry: the browser resolves the chunk
relatively to it.

### Where the draft lives

The draft is saved in the browser's IndexedDB, in a database named `geoleaf-studio`, shortly
after each change and when the page is hidden. It holds the profile's files and nothing else: no
token or credential of the studio's own is ever written there. An access key carried by a source
or basemap address is kept as it stands in the profile, since the profile will publish it — the
studio warns when one is typed. Where IndexedDB is unavailable (a private
window in some browsers), the studio works and keeps the draft as long as the page lives.

`GeoLeaf.Storage.forgetDevice()` erases the draft and its data files, whether the studio was opened
on the page or not; an open studio is closed first, in the other tabs too, and what it had not
saved is lost. A browser that refuses is reported in `failed`.

## Taking a profile out of the studio

**Validate** judges the profile as it will be written: each file against the profile schemas
shipped in `profiles/schemas/` (compiled at build time, loaded on the first validation), each
plugin file against its declared parameters, the references between files, the addresses
(`javascript:`, `data:`, `file:` refused; `http:` and access keys flagged), the identifiers and
the weight. An error blocks the export and the publication; a warning does not.

**Download the zip** gives `<id>.zip`: a `<id>/` folder holding every file of the profile, the
compiled bundle named by its content (`profile-bundle.<16 hex digits>.json`, which
`profile.json` names) and a `README.md` telling where to drop the folder and which plugins the
profile needs. Dropped under the application's `profiles/` and named in `geoleaf.config.json`,
the profile boots as it is.

**Publish to the server** writes the same files, one request each, to the folder the
application reads the profile from. It is offered only when that folder is on the page's own
origin; profiles served by another server are deployed from the zip.

### What publishing asks of the server

The studio holds no credential and adds none: each request goes to the page's own origin with
the page's own authentication (session cookie, HTTP authentication, a token the page already
attaches). **The server alone decides who may write**, and it must:

- accept `PUT` and `DELETE` under the profiles folder, and nowhere else — the studio only writes
  the files of a profile's structure (`profile.json`, `config/`, `layers/`, `icons/`, the bundle,
  the companion `.md`, `.txt` and `.qml` files, and a `.svg` or `.png` image beside a layer's
  configuration, such as a raster layer's legend), and refuses any other path before sending;
- refuse those methods to anyone not allowed to change the application's profiles;
- answer on the address itself: a redirection (to a sign-in page, to another host) counts as a
  failed request, never as a file written;
- serve `profile.json` with `Cache-Control: no-cache`, so a reload sees the publication.

The order makes a cut at any request harmless: data files first — a file the published profile
still reads is never overwritten, its new content gets a name of its own (`<name>-<8 hex
digits>.<ext>`) —, then the source files, the new bundle, and `profile.json` last. Until
`profile.json` is written, the application keeps reading the profile it had. A precompressed
copy (`<file>.gz`) the server holds is rewritten after its file and before `profile.json`; only
the copy of `profile.json` itself comes after it, and a refusal there is reported as such, since
browsers that read the copy still see the previous profile. Files the new profile no longer
reads are listed afterwards, and deleted only on confirmation.

## Configuration (`modules.studio.*`)

Every key below is read through `src/config.ts`, the plugin's single door onto the profile.
A key absent from the profile takes the default shown here.

| Key          | Type      | Default | Description                                                                        |
| ------------ | --------- | ------- | ---------------------------------------------------------------------------------- |
| `enabled`    | `boolean` | `true`  | Offers the studio. Switched off, the bundle is loaded but shows nothing.           |
| `showButton` | `boolean` | `true`  | Offers the function `studio.panel`: a panel, in the Share tab without a menu file. |

This table is **gated**: `check-plugin-readme-config.cjs` requires every member of
`PluginConfig` (`src/config.ts`) to appear here. Add a key to the interface without documenting
it and the gate reddens — a setting read at runtime and written down nowhere is one an
integrator cannot find.

## Public API (`GeoLeaf.Studio`)

| Member    | Description                                                                                                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `open()`  | Opens the studio, loading it on the first call; a draft saved by an earlier visit is offered back. Resolves to `false` when `enabled` is `false`, when the studio could not load, or when the page has no interface to show it. |
| `close()` | Closes the panel and takes the previews off the map, then writes the draft. The next opening shows the work as it was left.                                                                                                     |

## Keyboard

The tabs follow the WAI-ARIA tab pattern: one tab in the tab order per row, arrow keys, `Home`
and `End` move and select. `Ctrl+Z` undoes and `Ctrl+Y` redoes, except while typing in a field.
On a narrow screen each row of tabs is also offered as a drop-down list.

## License

MIT © 2026 Mattieu Pottier
