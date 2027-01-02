# @geoleaf-plugins/geocoding

GeoLeaf plugin that adds **address search (geocoding)** to an interactive map. The user types an address or place name in the search field of the interface; the plugin queries a geocoding provider, shows the matches in a panel, and recenters the map on the chosen result. All in the browser — no server, no API key for the built-in providers.

- **MIT License** — public registry (npmjs.org)
- Requires `@geoleaf/core` loaded before this plugin
- ESM only — no CommonJS/UMD
- **Zero runtime npm dependencies** (native `fetch`)
- Providers: **Addok / BAN** (France, default), **Nominatim** (worldwide), **Photon** (worldwide), a **custom HTTPS endpoint**, **`layers` — the map's own features, found by reference with no network** (1.1.0), or one you register
- An ordered **list** of providers (1.1.0): `["layers", "nominatim"]` shows the map's features before any address, and asks no address service while the browser is offline

> **Extracted from `@geoleaf/core`.** Address search used to be part of the core and configured via the root `geocodingConfig` profile key. It is now this plugin, configured under `modules.geocoding.*`. See [Migration from core](#migration-from-core) — this is a breaking change.

---

## Installation

```bash
npm install @geoleaf-plugins/geocoding
```

Load in your HTML **after** `@geoleaf/core` and **before** `GeoLeaf.boot()`:

```html
<script
    type="module"
    src="node_modules/@geoleaf-plugins/geocoding/dist/geoleaf-geocoding.plugin.js"
></script>
```

The plugin mounts the `GeoLeaf.Geocoding` namespace at load and, when enabled, gives the interface a search field. The profile's menu places it (`geocoding.search`): by default in the ribbon, and over the map on a phone.

---

## Quick start

Enable geocoding in the active profile under `modules.geocoding` (file `config/plugins/geocoding.json`, referenced by `Files.modules.geocoding`):

```json
{
    "enabled": true,
    "provider": "nominatim",
    "countrycodes": "fr"
}
```

That is all the UI needs — the field appears and works on its own. You can also drive geocoding programmatically, without the UI:

```html
<script type="module">
    // Programmatic search — no UI required
    const results = await GeoLeaf.Geocoding.search("10 rue de Rivoli, Paris", 5);
    if (results.length) {
        GeoLeaf.Geocoding.selectResult(results[0]); // recenters the map + emits the event
    }

    // React to any selection (field or programmatic)
    document.addEventListener("geoleaf:geocoding:result", (e) => {
        const { label, lat, lng, bounds } = e.detail;
        console.log("Selected:", label, lat, lng, bounds);
    });
</script>
```

---

## Providers

| `provider`             | Service                                                  | Coverage    | API key                  | Geographic filters                      |
| ---------------------- | -------------------------------------------------------- | ----------- | ------------------------ | --------------------------------------- |
| `"addok"` _(default)_  | Addok / BAN (Base Adresse Nationale)                     | France      | No                       | `bbox` → proximity bias (centroid)      |
| `"nominatim"`          | OpenStreetMap Nominatim                                  | Worldwide   | No                       | `bbox` (strict viewbox), `countrycodes` |
| `"photon"`             | Photon (Komoot)                                          | Worldwide   | No                       | `bbox` (strict)                         |
| `"https://…"` (string) | Custom HTTPS endpoint                                    | Your own    | Your own                 | depends on the endpoint                 |
| `"layers"` _(1.1.0)_   | The features of every theme (`GeoLeaf.Layers.searchAll`) | Your layers | No — answers off-network | the layers declaring `searchable`       |

- **`"layers"`** searches the layers whose configuration declares `searchable: { fields: [...] }`, on each feature's id and those fields — in every theme of the profile (2.1.0, with `@geoleaf/core` 4.3.0 and a profile built with its search index), and off-network in the layers the map holds. A result of another theme says which one; selecting it opens that theme, frames the feature and selects it (`GeoLeaf.Layers.reveal`). A core from 3.10.0 searches the map shown only; an older one answers nothing.
- **A list** — `"provider": ["layers", "nominatim"]` — is asked in order, its results kept in that order within `resultLimit`. While the browser is offline, the providers that need the network are not asked at all.
- ⚠️ **An unknown `provider`**, or a custom URL that does not start with `https://`, **is refused** — alone or inside a list, nothing is asked for it — and a warning names it with the known ones. Until 1.2.x a single one fell back to Addok, which sent the search to that service (1.3.0).
- **Nominatim** is the only provider that honours `countrycodes`; it enforces a max of **1 request/second** (the plugin sends an identifying `User-Agent`).
- **Addok** has no strict `bbox` filter — the box centroid is used as a proximity bias.
- **Addok** is asked at `https://data.geopf.fr/geocodage/search`, the geocoding service of the French Géoplateforme, limited to **50 requests/second** from one IP address. Until 1.3.2 it was asked at `api-adresse.data.gouv.fr`, which its operator has announced as decommissioned (1.3.3): a Content-Security-Policy that names its hosts must allow `https://data.geopf.fr` in `connect-src`.
- A custom endpoint is called with `?q=<query>&limit=<n>` and must return a GeoJSON `FeatureCollection`.
- **Every provider is asked with `cache: "no-store"`** (1.3.4): the address of a search carries what the user types, and the core's service worker keeps the answers it lets through. Addok was asked that way since 1.3.3; Nominatim, Photon and a custom endpoint now are too.

---

## Configuration (`modules.geocoding.*`)

| Key            | Type                                                                                                                  | Default   | Description                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `enabled`      | `boolean`                                                                                                             | `false`   | Enables the search field (it is built only when `true`).                                                                     |
| `provider`     | `"addok" \| "nominatim" \| "photon" \| "layers" \| string` (https URL or registered name), or an ordered list of them | `"addok"` | Provider(s) asked (see above).                                                                                               |
| `debounceMs`   | `number`                                                                                                              | `300`     | Debounce delay before firing a search (ms).                                                                                  |
| `minChars`     | `number`                                                                                                              | `3`       | Minimum characters before a search is triggered.                                                                             |
| `resultLimit`  | `number`                                                                                                              | `5`       | Maximum number of results.                                                                                                   |
| `placeholder`  | `string`                                                                                                              | —         | Input placeholder text. Left unset, the label `geocoding.control.placeholder` is used, translated in the interface language. |
| `flyToZoom`    | `number`                                                                                                              | `15`      | Zoom level when flying to a point result.                                                                                    |
| `bbox`         | `[west, south, east, north]` (WGS-84)                                                                                 | —         | Restrict results to an area. Nominatim/Photon: strict filter; Addok: proximity bias.                                         |
| `countrycodes` | `string` (ISO 3166-1 alpha-2, comma-separated)                                                                        | —         | Restrict results to countries — **Nominatim only**.                                                                          |

```json
{
    "enabled": true,
    "provider": "photon",
    "bbox": [-5.2, 41.3, 9.6, 51.1],
    "resultLimit": 8,
    "flyToZoom": 14
}
```

---

## Public API (`GeoLeaf.Geocoding`)

### `isEnabled()`

Returns `true` when `modules.geocoding.enabled` is set in the active profile.

```typescript
function isEnabled(): boolean;
```

### `search(query, limit?)`

Searches programmatically — no UI required — across the configured provider(s). Resolves to an array of results (empty on no match or network error; never rejects). Each service has 8 seconds to answer: past them, the results of the others are returned. An answer over 5 MiB from a built-in service or a custom endpoint is set aside. A result whose position does not exist (a latitude over 90 degrees) is left out. `limit` defaults to `resultLimit`.

```typescript
interface GeocodingResult {
    label: string; // display label
    lat: number; // WGS-84 latitude
    lng: number; // WGS-84 longitude
    bounds?: { north: number; south: number; east: number; west: number };
    layerId?: string; // set by "layers": the feature's layer
    layerLabel?: string; // …and its display label
    featureId?: string | null; // …and its id (null: framed, not selected)
    themeId?: string; // …and the theme to open, when it is on another one (2.1.0)
}

function search(query: string, limit?: number): Promise<GeocodingResult[]>;
```

### `selectResult(result)`

Recenters the map on a result and emits `geoleaf:geocoding:result`. A feature found by `"layers"` is shown on its theme and selected through `GeoLeaf.Layers.reveal`; any other result uses `fitBounds` when it has a `bounds`, `flyTo` (at `flyToZoom`) otherwise.

```typescript
function selectResult(result: GeocodingResult): void;
```

### `registerProvider(name, factory)` _(1.1.0)_

Makes a search service available under `name`, for `modules.geocoding.provider` to list. Registering an existing name replaces it. A provider's `search(query, limit, signal)` resolves to results shaped like `GeocodingResult`, within 8 seconds: past them, or when it rejects, its answer is empty. Hand `signal` to `fetch`: it is aborted when the time is over, and when the user types something else; `network: false` lets it be asked off-network. Throws when `name` is empty or `factory` is not a function.

```typescript
interface GeocodingProvider {
    search(query: string, limit: number, signal?: AbortSignal): Promise<GeocodingResult[]>;
    readonly network?: boolean;
}

function registerProvider(name: string, factory: (config: object) => GeocodingProvider): void;
```

### `open()`

Puts the cursor in the search field. No-op until the field is built.

```typescript
function open(): void;
```

### `destroy()`

Unmounts the control and releases all DOM listeners (useful on a hot profile change — it re-mounts on the next `geoleaf:map:ready` if still enabled).

```typescript
function destroy(): void;
```

---

## Event

`geoleaf:geocoding:result` is dispatched on `document` (bubbling) whenever a result is selected — from the field or via `selectResult()`.

```typescript
document.addEventListener("geoleaf:geocoding:result", (e) => {
    // `geoleaf:geocoding:result` is not in `GeoLeafEventMap`, so the listener receives an
    // `Event` — hence the cast. Same shape as the TSDoc of `public-api.ts`.
    const { label, lat, lng, bounds } = (e as CustomEvent).detail; // bounds is null for a point
});
```

---

## Migration from core

Before the extraction (`@geoleaf/core` ≤ v3), geocoding was part of the core: `GeoLeaf.Geocoding` was provided by the core and configured via the **root** `geocodingConfig` profile key. Now the core no longer ships geocoding — this plugin does.

**There is no compatibility shim.** To migrate:

1. Move the `geocodingConfig` block out of the profile root into `config/plugins/geocoding.json`.
2. Declare it in the profile manifest under `Files.modules.geocoding`.
3. Load this plugin's script on the page, after `@geoleaf/core`.

| Before (core)                                    | After (plugin)                                              |
| ------------------------------------------------ | ----------------------------------------------------------- |
| `geocodingConfig` at the profile root            | `modules.geocoding` (`config/plugins/geocoding.json`)       |
| `GeoLeaf.Config.get("geocodingConfig")` → object | `GeoLeaf.Config.get("geocodingConfig")` → **`undefined`**   |
| `GeoLeaf.Geocoding` present with the core        | requires this plugin's script loaded after `geoleaf.esm.js` |

---

## Limitations

- **Nominatim** is the only provider honouring `countrycodes`; **Addok** maps `bbox` to a proximity bias, not a strict filter.
- A **custom endpoint must be HTTPS** (anything else is refused with a warning, and nothing is asked) and must return a GeoJSON `FeatureCollection` answering `?q=` and `&limit=`.
- **`"layers"` finds the other themes through the index written at build time**: without it, off-network, or for a layer read from an address, only the themes already opened are searched. A vector-tile layer never is. A search that finds nothing says so ("No results").
- The field drives the map returned by `GeoLeaf.Core.getMap()` — one map at a time (no per-`mapId` scoping yet).

---

## Bundle budget

| Part          | Size (gzip)               |
| ------------- | ------------------------- |
| Plugin bundle | budget 8.6 KB (warn 7 KB) |

No third-party runtime dependency is bundled (native `fetch`). `@geoleaf/core` is accessed via `globalThis.GeoLeaf`; `maplibre-gl` is a peer dependency provided by the host page.

---

## MIT License

Copyright © 2026 Mattieu Pottier. See [LICENSE](./LICENSE) for details.
