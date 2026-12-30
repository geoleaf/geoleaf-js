# @geoleaf-plugins/offline-ui — API Reference

**Package:** `@geoleaf-plugins/offline-ui`  
**Namespace:** none — see below

---

## This plugin has no namespace of its own

`@geoleaf-plugins/offline-ui` mounts **no namespace**. It is an interface: loading it registers
a menu function, a panel and the dictionaries of six languages. It adds a single public member to the core's
`UI` façade.

### `GeoLeaf.UI.CacheButton.openModal(options?)`

Opens the offline preparation panel: the same call as the menu function, for a host that
offers its own button.

| Option | Type                   | Default  | Effect                                                   |
| ------ | ---------------------- | -------- | -------------------------------------------------------- |
| `mode` | `"simple"` \| `"full"` | `"full"` | `"simple"`: the field panel, without what administers it |

`{ mode: "simple" }` (since 1.8.0) opens the field panel instead: the choice of zone, the
download with its progress and its stop, the state in one line (« Zone ready for offline use,
updated: 14:32 » / « No zone prepared ») and, when the browser may erase the data or refuses the
storage, a warning. Quota, layer configuration, zoom ceiling, the two tabs (« Preparation » and « Entered data ») and purge stay in the
full panel, which is the default (`"full"`) and is unchanged. Since 1.8.2, when the saved layer
list is short, a line says so (« Layers to prepare: 12 of 43 ») with a button that ticks every
layer, and no basemap. In both panels, a download over an empty layer list asks first (« No
layer is selected… Download anyway? ») only when the profile offers a layer to prepare; a profile
with none downloads without the question (1.8.4). Since 1.8.5, in both panels,
the button of the saved zone (current view or profile area) is marked as chosen
(`aria-pressed="true"`) — never the route corridor, which estimates and does not choose —
« Stop » leaves as soon as the gesture ends, and the zone line and its estimate are written in the
active language (« Zone : … · z14 », « ~860 ko »). An unknown mode is warned about
and opens the full panel. Switching mode between two openings rebuilds the panel's body.

```js
document.querySelector("#my-offline-button").addEventListener("click", () => {
    GeoLeaf.UI.CacheButton.openModal({ mode: "simple" });
});
```

The other members of `GeoLeaf.UI.CacheButton` (`init`, `closeModal`, `Modules`) are wiring for
the core and are not part of the contract.

`GeoLeaf.Storage`, which earlier versions of this page documented as the plugin's namespace, is a
facade of **`@geoleaf/core`**. It exists without this plugin, and its reference is the core's:

- [the core's API reference](../../../core/docs/API_REFERENCE.md) — what erases what, the log;
- [the offline write cycle](../../../core/docs/OFFLINE_WRITE_CYCLE.md) — the write queue, the
  entries set aside and their exits, the pre-departure check.

What follows is the **list of what the panel calls**, so that an integrator who wants the same
information in an interface of their own knows where it comes from. The signatures are the
core's; they are not repeated here, where they would drift.

---

## What the panel reads

| The panel shows                            | It reads                                                      |
| ------------------------------------------ | ------------------------------------------------------------- |
| Whether the engine is ready                | `GeoLeaf.Storage.isAvailable()`, `whenReady()`                |
| A profile's cache: state, size             | `GeoLeaf.Storage.CacheManager.getCacheStatus(profileId)`      |
| The browser's quota                        | `GeoLeaf.Storage.CacheManager.getStorageQuota()`              |
| The layers and basemaps chosen last time   | `GeoLeaf.Storage.Cache.Storage.loadLayerSelection(profileId)` |
| Whether a basemap can be prepared at all   | `GeoLeaf.Storage.prefetchVerdict(url)` (core ≥ 3.15.0)        |
| Network, captures owed, captures set aside | `GeoLeaf.Storage.getSyncStatus()`                             |
| The captures set aside, with their motive  | `GeoLeaf.Storage.DB.listPendingEdits()`                       |
| Which motives a retry can lift             | `GeoLeaf.Storage.requeueableReasons()`                        |
| "Can I leave?"                             | `GeoLeaf.Storage.preflight()` (core ≥ 3.10.0)                 |
| The tallies of « Entered data »            | `GeoLeaf.Storage.getStats()`                                  |
| The application's journal                  | `GeoLeaf.Log.exportDiagnostic()`                              |
| Whether an update of the application waits | `GeoLeaf.PWA.isUpdateWaiting()` (core ≥ 3.15.0)               |

## What the panel does

| The gesture                            | It calls                                                           |
| -------------------------------------- | ------------------------------------------------------------------ |
| Save the selection of layers           | `GeoLeaf.Storage.Cache.Storage.saveLayerSelection(profileId, sel)` |
| Download the profile                   | `GeoLeaf.Storage.CacheManager.cacheProfile(profileId, options)`    |
| Stop a download                        | `GeoLeaf.Storage.CacheManager.cancelDownload()`                    |
| Delete a profile's cache               | `GeoLeaf.Storage.CacheManager.clearCache(profileId)`               |
| Retry the captures of one motive       | `GeoLeaf.Storage.requeueAll(motive)`                               |
| Discard a capture set aside, confirmed | `GeoLeaf.Storage.discardQuarantined(entryId, localId)`             |

⚠️ **A discard takes the entry's `localId` as it was LISTED.** That is the core's rule, not a
detail of this panel: a capture cannot be destroyed by something that never enumerated it.

⚠️ **Deleting a cache does not delete field work.** `clearCache(profileId)` removes what can be
downloaded again. The captures still owed to the server are in the write queue, which deleting
a cache never touches.

---

## Events the panel follows

All are dispatched on `document`, by the core.

| Event                               | The panel then                                           |
| ----------------------------------- | -------------------------------------------------------- |
| `geoleaf:cache:progress`            | Moves the progress bar                                   |
| `geoleaf:offline:pull-progress`     | Says which layer's entities are being pulled             |
| `geoleaf:cache:completed`           | Refreshes the cache state                                |
| `geoleaf:cache:cancelled`           | Shows the download as stopped, and hands the button back |
| `geoleaf:cache:cleared`             | Refreshes the cache state and the "Can I leave?" block   |
| `geoleaf:offline:outbox-queued`     | Re-reads the write queue                                 |
| `geoleaf:offline:outbox-drained`    | Re-reads the write queue                                 |
| `geoleaf:offline:quarantine-exited` | Re-reads the captures set aside                          |
| `geoleaf:storage:quota-exceeded`    | Raises a notice — whether the panel is open or not       |

The "Can I leave?" block also follows the session, when `@geoleaf-plugins/connector` is
loaded: it re-reads its state on `geoleaf:connector:authenticated`, `:token-refreshed`,
`:signed-out` and `:auth-error`, which the connector dispatches — by name, without importing it.

It also listens to the browser's own `online` and `offline` events, not to `geoleaf:online` /
`geoleaf:offline`: those come from the core's connectivity detector, which a profile may switch
off (see [offline-detector.md](offline-detector.md)).

Outside the panel, the « A new version is ready » banner follows three more:

| Event                       | The banner then                                                                                                                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf:sw:update-waiting` | Appears — again, even after « Later »: it is another update. Already shown, its **Reload** is enabled again: the core says an applied update once more when it took the page too late to reload it (core 3.20.5) |
| `geoleaf:app:ready`         | Appears if an update still waits and « Later » was not answered                                                                                                                                                  |
| `geoleaf:sw:updated`        | Leaves, unless the update was applied from another tab and still waits                                                                                                                                           |

Its **Reload** button calls `GeoLeaf.PWA.applyUpdate()`; the core reloads the page.

---

## Published types

The package's entry re-exports types only: `StorageContractShape` and its members — the view
this plugin takes of the core's `GeoLeaf.Storage` facade. They describe what the plugin READS of
the core, not an API it offers.

---

## See also

- [OVERVIEW.md](OVERVIEW.md) — What the plugin is, and is not
- [CONFIGURATION.md](CONFIGURATION.md) — Profile keys
- [EXAMPLES.md](EXAMPLES.md) — Practical recipes
