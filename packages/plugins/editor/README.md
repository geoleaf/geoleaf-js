# @geoleaf-plugins/editor

GeoLeaf plugin for **creating, editing and deleting geometries** (Point / Line / Polyline / Polygon) bound to map layers, with a responsive attribute form, a standardized component catalog, and online/offline persistence. Built on [Terra Draw](https://github.com/JamesLMilner/terra-draw) + the official MapLibre adapter.

- **MIT** — published on npmjs.org
- Requires `@geoleaf/core` loaded before this plugin
- ESM only — no CommonJS/UMD
- Optional integration with `@geoleaf-plugins/offline-ui` for **offline** write-through (IndexedDB sync queue)
- Drawing engine is **lazy-loaded** on first tool activation (kept out of the initial bundle)

---

## Installation

```bash
npm install @geoleaf-plugins/editor
```

Load in your HTML after `@geoleaf/core`:

```html
<script
    type="module"
    src="node_modules/@geoleaf-plugins/editor/dist/geoleaf-editor.plugin.js"
></script>
```

> **Deploy note** — `geoleaf-editor.plugin.js` is a small facade that statically imports a content-hashed **entry chunk** (`geoleaf-editor.entry-*.js`): both load at boot. The drawing engine lives in two more chunks, `geoleaf-editor.terra-draw-*.js` and `geoleaf-editor.modes-*.js`, which the entry chunk requests with `import()` the first time a drawing tool is activated. Five smaller chunks are requested the same way, each on its own occasion: `geoleaf-editor.keyboard-tools-*.js` (a tool run from the keyboard), `geoleaf-editor.local-draft-engine-*.js` (a creation form opens, or an interrupted entry is found), `geoleaf-editor.session-export-file-*.js` (the session export is asked for), `geoleaf-editor.queue-detail-*.js` (with the drawing engine, or at boot when writes wait in the queue) and `geoleaf-editor.conflict-resolution-*.js` (a server answers 409). Deploy **every** `dist/*.js` file, the entry chunk included, **together in the same directory** — the chunks resolve one another by relative URL. If a service worker precaches the plugin for offline use, precache all of them: the on-demand chunks are not requested at boot, save the queue window when writes wait. Chunk names change with their content: after a redeploy that removed the old files, a page opened before it still requests the old names, so unless a cache still holds them it cannot load the engine (if it had not loaded it yet) until it is reloaded.

---

## Quick start

Once loaded, an **"Edit"** button appears in the pill toolbar. Clicking it opens a floating vertical sub-menu (draggable, placed beside the toolbar the first time it opens) with:

1. **Point / Line / Polyline / Polygon** — drawing tools. Click to place vertices; `Enter` or double-click to finish.
2. **Select** — click an editable feature to select it and edit its vertices (drag, add midpoint, delete vertex). On a selected feature, a press within 12 px of a vertex drags that vertex, within 12 px of an edge's midpoint handle inserts a vertex there; anywhere else on the feature drags the whole feature. A feature that carries no identifier (neither `id` nor `properties.id`) is not selected: nothing could be written for it, and a notice says so at the click.
3. **Undo / Redo** — `Ctrl+Z` / `Ctrl+Shift+Z`.
4. **Delete** — removes the selected feature (`Del`).

Finishing a geometry opens an **attribute form**: a centered modal on desktop (≥ 768 px) or a full-screen drawer on mobile, with a **target-layer dropdown** filtered to layers granting `edition.create` or `edition.update`, and a compatible geometry type.

A layer becomes editable in the profile via:

```json
{
    "id": "hebergements",
    "edition": { "create": true, "update": true },
    "editableGeometryTypes": ["Point"],
    "write": {
        "enabled": true,
        "endpoint": "https://backend.example/collections/hebergements",
        "properties": ["name", "description", "website"]
    },
    "attributes": {
        "fields": [
            {
                "field": "properties.name",
                "label": "Name",
                "primitive": "string",
                "widget": "text",
                "display": { "surfaces": ["popup"] },
                "edit": { "required": true }
            },
            {
                "field": "properties.description",
                "label": "Description",
                "primitive": "string",
                "widget": "longtext",
                "edit": {}
            },
            {
                "field": "properties.website",
                "label": "Website",
                "primitive": "string",
                "widget": "url",
                "display": { "surfaces": ["sidepanel"] },
                "edit": {}
            }
        ]
    }
}
```

The form is a **projection** of `attributes.fields[]`: a field is captured when it declares
`edit`, and only then. `widget` serves both projections; `edit.widget` overrides it where
capture and display genuinely differ — a `badge` read as a coloured pill but captured as a
`dropdown`, say.

> **Important** — Declaring `edit` on any field obliges the layer to declare both
> `edition.update: true` and a `write` target. This is rule A14 of profile validation: a profile
> that declares one without the others is rejected.

---

## Public API — `GeoLeaf.Editor`

### `toggleMenu(anchorEl?)`

Opens or closes the floating sub-menu.

```typescript
function toggleMenu(anchorEl?: Element | null): void;
```

### `setActiveTool(tool)`

Syncs the active-tool highlight in the menu UI (or clears it when `null`). This updates the button state only; drawing is initiated through the menu/toolbar interaction flow.

```typescript
function setActiveTool(tool: "point" | "line" | "polyline" | "polygon" | "select" | null): void;
```

### `getActiveTool()`

Returns the currently armed tool identifier, or `null`.

```typescript
function getActiveTool(): string | null;
```

### `cancelDrawing()`

Disarms the armed tool and abandons the shape being traced with it: the vertices already laid
are removed, and a click on the map draws nothing more. Returns `true` when a tool was armed,
`false` when none was. Since 1.6.0.

```typescript
function cancelDrawing(): boolean;
```

It is what closing the menu does. `setActiveTool(null)` does not replace it — it clears the
menu's highlight and leaves the drawing engine armed. Mind the order: "armed" is read off the
tool the menu highlights, so after a `setActiveTool(null)` this call finds none, returns
`false`, and disarms nothing — and neither does `discardDraft()`, which
abandons a shape already finished and waiting for its form: `cancelDrawing()` leaves that one
alone.

### `updateUndoRedoState(canUndo, canRedo)`

Updates the enabled state of the undo/redo buttons (advanced/host integration).

### `destroy()`

Tears down the plugin DOM (menu + modals) and event listeners.

```typescript
function destroy(): void;
```

### `discardDraft(featureId?)`

Abandons the draft awaiting its attribute form — a shape the user just finished drawing, or a
point captured through `AddForm` — as the form's cancel button would, without its
unsaved-changes confirmation. The form closes, the drawn geometry is removed together with its
undo/redo entries, and a placement marker is retired. Nothing is persisted and no event is
emitted.

```typescript
function discardDraft(featureId?: string | number): boolean;
```

- `featureId` — abandon only if the draft is this drawn feature (`detail.feature.id` of
  `geoleaf:editor:feature-created`). Omitted: whatever draft is pending, including an `AddForm`
  capture, which has no id.
- Returns `true` when a draft was abandoned, `false` when none is pending, when it is not
  `featureId`, or while its form is saving — a write in flight is never undone.

It can be called from a `geoleaf:editor:feature-created` listener: the event is dispatched just
before the form opens, and the form then never opens. That is the route for a host that
persists new features by its own means:

```js
document.addEventListener("geoleaf:editor:feature-created", (e) => {
    openMyOwnCreationDialog(e.detail.feature); // the host's persistence
    GeoLeaf.Editor.discardDraft(e.detail.feature.id);
});
```

It does not abandon a shape still being drawn, a geometry edit of an existing feature, or an
armed placement (`GeoLeaf.Editor.PlacementMode.deactivate()` does that).

---

## Configuration (`modules.editor`)

The plugin reads the `modules.editor` block of the profile: either a file of its own,
`config/plugins/editor.json`, declared under `Files.modules.editor`, or a `modules.editor` block
written in `profile.json`. All fields are optional and fall back to the defaults below.

> A root `editorConfig` key — the former place — is no longer read, and it is ignored without
> a message.

```json
{
    "enabled": true,
    "menuPosition": "top-right",
    "enabledTools": ["point", "line", "polyline", "polygon", "select", "undo", "redo", "delete"],
    "api": {
        "baseUrl": "https://api.example.com",
        "timeoutMs": 8000
    },
    "persistence": {
        "mode": "auto",
        "dialect": "rest",
        "conflictResolution": "prompt"
    },
    "modal": { "desktopBreakpointPx": 768, "maxWidthPx": 640 }
}
```

| Field                            | Type                   | Default                                                                        | Description                                                                                                                                                                                                                                                                                           |
| -------------------------------- | ---------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                        | boolean                | `true`                                                                         | Enables / disables the entire plugin.                                                                                                                                                                                                                                                                 |
| `showButton`                     | boolean                | `true`                                                                         | Shows the "Edit" pill toolbar button (alias `ui.showEditor`).                                                                                                                                                                                                                                         |
| `showAddPoi`                     | boolean                | `true`                                                                         | Shows the POI capture button in the mobile pill bar. Replaces `ui.showAddPoi`.                                                                                                                                                                                                                        |
| `poiAddDefaultPosition`          | string                 | `"placement-mode"`                                                             | Where a new POI starts when the add form opens: `"placement-mode"`, or `"geolocation"` for the user's position when it is known.                                                                                                                                                                      |
| `menuPosition`                   | string \| `{top,left}` | `"top-right"`                                                                  | Initial anchor of the floating sub-menu: `"top-left"`, `"top-right"`, `"bottom-left"`, `"bottom-right"`, or explicit `{top,left}` pixels. Defaults to the right so the pill does not sit under the core map toolbar, which owns the top-left column.                                                  |
| `enabledTools`                   | string[]               | `["point", "line", "polyline", "polygon", "select", "undo", "redo", "delete"]` | Subset of tools to display.                                                                                                                                                                                                                                                                           |
| `snapPx`                         | number                 | `12`                                                                           | Snap radius (px) for polygon closure on the first vertex.                                                                                                                                                                                                                                             |
| `poiSnapMeters`                  | number                 | `50`                                                                           | Duplicate-guard radius in **metres** for point capture: tapping within this ground distance of an existing feature on an editable point layer snaps onto it and reports its identity. `0` disables the guard. Not to be confused with `snapPx`, which is a drawing comfort measured in screen pixels. |
| `showExport`                     | boolean                | `true`                                                                         | Show the "export this session" toolbar button. Downloads the features created since page load as GeoJSON. Note that "session" means _until reload_: tracking is in-memory.                                                                                                                            |
| `vertexHandleSize`               | number                 | `8`                                                                            | Radius (px) of draggable vertex handles. Clamped to [4, 24].                                                                                                                                                                                                                                          |
| `midpointHandleSize`             | number                 | `5`                                                                            | Radius (px) of midpoint handles. Clamped to [3, 20].                                                                                                                                                                                                                                                  |
| `minVerticesLineString`          | number                 | `2`                                                                            | Min vertices for a LineString (deletion blocked below).                                                                                                                                                                                                                                               |
| `minVerticesPolygon`             | number                 | `3`                                                                            | Min vertices for a Polygon.                                                                                                                                                                                                                                                                           |
| `api.baseUrl`                    | string                 | —                                                                              | Base URL for persistence requests. Absent: the direct path has no write target and refuses (`no-target`); an explicit `""` is the page\'s own origin.                                                                                                                                                 |
| `api.authHeader`                 | string \| null         | `null`                                                                         | Optional `Authorization` header value.                                                                                                                                                                                                                                                                |
| `api.timeoutMs`                  | number                 | `8000`                                                                         | Network timeout of a DIRECT write (mode `online`, or a layer this device cannot hold). A write the outbox holds is sent by the core's drain, under its own budget.                                                                                                                                    |
| `api.geometryProperty`           | string                 | `"geom"`                                                                       | Geometry property key in the `"collection"` dialect.                                                                                                                                                                                                                                                  |
| `persistence.mode`               | string                 | `"auto"`                                                                       | `"auto"` (the outbox when this device can hold the layer's writes, the direct adapter otherwise), `"online"`, or `"offline"` — see Persistence. Being online or not plays no part.                                                                                                                    |
| `persistence.dialect`            | string                 | `"rest"`                                                                       | `"rest"` (`{feature, layerId}` envelope) or `"collection"` (flat OGC/PostgREST body, create-only).                                                                                                                                                                                                    |
| `persistence.conflictResolution` | string                 | `"prompt"`                                                                     | HTTP 409 strategy of a DIRECT write: `"client-wins"`, `"server-wins"`, `"prompt"`.                                                                                                                                                                                                                    |
| `undoStackSize`                  | number                 | `100`                                                                          | Maximum undo/redo depth per session.                                                                                                                                                                                                                                                                  |
| `modal.desktopBreakpointPx`      | number                 | `768`                                                                          | Width threshold: ≥ value → modal; < value → drawer.                                                                                                                                                                                                                                                   |
| `modal.maxWidthPx`               | number                 | `640`                                                                          | Max width of the desktop modal.                                                                                                                                                                                                                                                                       |
| `confirmDelete`                  | boolean                | `true`                                                                         | Confirmation dialog before deleting.                                                                                                                                                                                                                                                                  |
| `confirmCancelOnDirty`           | boolean                | `true`                                                                         | Confirm when closing a modified form unsaved.                                                                                                                                                                                                                                                         |
| `defaultLayer`                   | string \| null         | `null`                                                                         | Pre-selected target layer. `null`: the only compatible layer when there is one, otherwise the user picks it.                                                                                                                                                                                          |
| `eventNamespace`                 | string                 | `"editor"`                                                                     | Without effect: declared and validated, read by no code — the event names are fixed.                                                                                                                                                                                                                  |

---

## Persistence

| Mode             | Behaviour                                                                                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `online`         | Always the direct adapter (`POST/PUT/DELETE` to `api.baseUrl`, in `persistence.dialect`). A failed write is reported; it is never queued. For a deployment without a local store.                                                         |
| `offline`        | Always the outbox: the core's offline capability holds the write, and its drain sends it to the layer's `write.endpoint`.                                                                                                                 |
| `auto` (default) | The outbox whenever this device can hold the layer's writes (`GeoLeaf.Storage.canQueueWrites`: the offline capability is on and the profile carries the layer) — online or not; the direct adapter otherwise. A write never changes path. |

**What a creation does.** Once its write has left — to the server, or to the outbox — the new
feature enters its layer's store (`GeoLeaf.Layers`) under the identity the write returned: the
server's id, or, for a write the outbox holds, the client key the core minted (`loc:…`), which
the layer keeps for the rest of the session. The layer draws it, `GeoLeaf.Layers.search` and
`getFeatureById` find it, and `geoleaf:editor:feature-saved` carries that identity. A drawn shape
is handed over: it leaves the drawing layer and is selected through its layer like any other
feature, so its later edits reach the outbox or the server under that identity. Drawn by its layer, it
follows the layer's visibility and zoom range. The shape stays in the drawing layer only when the
layer cannot take the feature: a vector-tile layer, a layer the store does not hold, or a backend
answering a creation without an id.

**REST dialect** (`dialect: "rest"`): `POST/PUT/DELETE {baseUrl}/features?layerId=…` with a `{ feature, layerId }` envelope.
**Collection dialect** (`dialect: "collection"`): `POST {baseUrl}/{layerId}` with a flat `{ ...properties, geom: geometry }` body (OGC API Features / PostgREST). Create-only at this time.

⚠️ **Two defaults that differ, for two paths that differ.** `persistence.dialect` defaults to
`"rest"`; a layer's `write.dialect` defaults to `"collection"`. `persistence.dialect` is what the
DIRECT adapter speaks, to `api.baseUrl` — it does not read the layer's `write` block. A write held
by the outbox is sent by the core's drain to the layer's `write.endpoint`, in `collection`,
whatever `persistence.dialect` says. A layer written through both paths needs the two to name
the same server contract.

On HTTP 409, a direct write follows `persistence.conflictResolution`; `"prompt"` opens a merge dialog.
A write held by the outbox is settled by the core (last write wins), which does not read this setting.

---

## An entry kept across a reload

A creation form being filled is not lost by a reload, or by a tab the system closes in the
background. When the page leaves (`pagehide`, or the page going to the background) while a form
is open and holds something typed, the editor keeps the entry — its kind (a drawn shape or a
captured position), its geometry, the target layer and the values — in the browser's
**session** storage, under `gl-editor-draft:<profile id>`, gone with the tab. An entry left
waiting keeps its place: the next one interrupted is kept beside it, under
`gl-editor-draft:<profile id>#2` and so on, and they are offered one after the other.

At the next entry into the editor (its toolbar button, or the "add a point" one) the entry is
**offered**, never reopened on its own: "Resume your entry?".

| Answer                      | Effect                                                                   |
| --------------------------- | ------------------------------------------------------------------------ |
| Resume                      | The geometry is put back, the form reopens on its layer with its values  |
| Discard the entry           | The entry is erased                                                      |
| Dialog dismissed, no answer | Nothing is erased nor started: the question comes back at the next entry |

What to know:

- Text, numbers, booleans and lists of those are kept. A photo is not — the message shown on
  resuming names the fields to fill in again.
- An entry is discarded, with a message, when its layer is no longer editable, when the layer's
  form changed (the ordered `id:type` of its fields), or when it cannot be read.
- The entry is erased when it is saved or abandoned, and by `GeoLeaf.Storage.forgetDevice()` —
  after which a form still open is not kept either. Signing out alone
  (`GeoLeaf.Connector.logout()`) erases nothing: in the same tab, the next user is offered it.
- A profile without an `id` keeps nothing. There is no setting: the entry never leaves the tab.

---

## Internationalisation

Six languages bundled (FR/EN/ES/PT/IT/DE) via `GeoLeaf.I18n`. Unknown locales fall back to French. All UI strings (tools, history, modal, sync, errors, ARIA) are translated; no hardcoded labels.

---

## AddPOI merged in — breaking, no alias

`@geoleaf-plugins/addpoi` **merged into this plugin** in v3. There is one editing plugin now, and
**`GeoLeaf.AddPOI` was removed without an alias**.

| Before                                    | Now                                       |
| ----------------------------------------- | ----------------------------------------- |
| `GeoLeaf.AddPOI.AddForm.openAddForm(ll)`  | `GeoLeaf.Editor.AddForm.openAddForm(ll)`  |
| `GeoLeaf.AddPOI.PlacementMode.activate()` | `GeoLeaf.Editor.PlacementMode.activate()` |
| `ui.showAddPoi`                           | `modules.editor.showAddPoi`               |
| `modules.addpoi.defaultPosition`          | `modules.editor.poiAddDefaultPosition`    |
| `ui.showPoiExport`                        | `modules.editor.showExport`               |

> **Warning** — The two `ui.showPoi*` flags are **not** carried over under those names: neither was
> declared in any profile schema, and `ui.schema.json` is `additionalProperties: false`, so writing
> them fails profile validation. Their replacements live under `modules.editor.*` and are declared.
>
> `ui.showAddPoi` was read by the **core**, which drew the button itself. It now belongs to the
> plugin: the button is a lazy toolbar slot, declared by the host app before the bundle loads.

---

## Security notes (for integrators)

The plugin renders user data via `textContent` / DOM APIs (no `innerHTML` with user input) and whitelists URL protocols (`http`, `https`, `mailto`, `tel`) — `javascript:`/`data:` URIs are blocked. Client-side upload validation checks MIME type and size. **You must, on the server:**

- Re-validate uploaded file MIME type, size and content (reject polyglot/EXIF-injected files; prevent path traversal).
- Serve the host page with a Content-Security-Policy, e.g. `default-src 'self'; script-src 'self'; img-src 'self' data: https:;`.

Further security guidance: [Security](https://www.geoleaf.dev/docs/SECURITY.html), and the
repository policy in
[`.github/SECURITY.md`](https://github.com/geoleaf/geoleaf-js/blob/main/.github/SECURITY.md).

---

## Bundle budget

| Part                                                       | Size (gzip, approx.) | Loaded                           |
| ---------------------------------------------------------- | -------------------- | -------------------------------- |
| Facade `geoleaf-editor.plugin.js` + entry chunk            | ~61 KB               | At boot                          |
| Terra Draw engine chunk (`geoleaf-editor.terra-draw-*.js`) | ~50 KB               | Lazily, on first tool activation |
| Modes chunk (`geoleaf-editor.modes-*.js`)                  | < 1 KB               | Lazily, with the engine          |

Sizes are approximate and move with each release. In the GeoLeaf-JS repository, `npm run size -- --plugins` measures them on the built `dist/`: the boot (the facade plus every chunk it imports statically) and the total of all `dist/*.js` files — the lazy chunks are the difference.

`maplibre-gl` is a peer dependency (host page), excluded from the bundle. `@geoleaf/core` is external.

---

## License

MIT — © 2026 Mattieu Pottier. See [LICENSE](./LICENSE).
