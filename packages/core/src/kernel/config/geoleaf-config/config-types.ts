/*!
 * GeoLeaf Core – Config / Types
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map configuration section
 */
export interface MapConfig {
    /** HTML element ID for the map container. */
    target?: string;
    /** Alias for target (legacy). */
    id?: string;
    /** Geographic bounds: [[south, west], [north, east]]. Required. */
    bounds?: [[number, number], [number, number]];
    /** Initial map center [lat, lng]. */
    center?: [number, number];
    /** Initial zoom level. */
    zoom?: number;
    /** Maximum zoom level. */
    maxZoom?: number;
    /** Minimum zoom level. */
    minZoom?: number;
    /**
     * Ceiling on the zoom of the INITIAL framing: a map that starts on an extent — `bounds`, or
     * the `view.bounds` of the start theme — never frames closer. Only a declared key caps;
     * it caps neither the user's zoom nor a later theme switch. Also the zoom the map is
     * created at, a moment before that framing (absent: `maxZoom`, then 12).
     */
    initialMaxZoom?: number;
    /**
     * Room in pixels kept around an extent the map frames — at start and for a theme's view.
     *
     * - An array reads `[horizontal, vertical]`: left and right, then top and bottom; an entry
     *   that is not a number gives 50.
     * - An object gives each edge it names, and `0` to the edges it omits.
     *
     * Absent, every edge gets 50. The profile schema also admits an array of three or four
     * numbers, but only the first two are read — this type refuses the longer forms.
     */
    padding?: [number, number] | { top?: number; right?: number; bottom?: number; left?: number };
    /** When true, restricts panning/zooming to bounds. */
    positionFixed?: boolean;
    /** Degree by which bounds are padded when positionFixed is true. Default 0.3. */
    boundsMargin?: number;
    /**
     * Not read. The profile key is the ROOT `mapOptions` block (the profile's core features file),
     * whose one key, `preserveDrawingBuffer`, the boot forwards to the engine; the profile
     * schema refuses `map.mapOptions`. To pass options yourself, use `mapOptions` of
     * `GeoLeaf.init()`.
     */
    mapOptions?: Record<string, unknown>;
    /**
     * The sky, the horizon and the fog drawn behind and over a tilted map: the default of every
     * basemap. A basemap's own `sky` replaces it; `sky: false` on a basemap draws none there.
     *
     * Declared, it replaces the `sky` the basemap's style may carry, and it is put back each
     * time the engine rebuilds the style — a basemap switch drops it. Absent, and absent from
     * the basemap too, the style keeps its own sky and nothing is written.
     */
    sky?: SkyConfig;
}

/**
 * Data configuration section (profiles, mapping, etc.)
 */
export interface DataConfig {
    /** Name of the active profile to load. */
    activeProfile?: string;
    /**
     * Base path to the profiles directory. Default `"profiles"`.
     *
     * A path relative to the page, or an absolute `http(s)` URL when the profiles live on
     * another server — the profile folder is then copied there as-is, its layers keeping their
     * relative paths. The active profile is read at `<profilesBasePath>/<activeProfile>/profile.json`;
     * blanks and a trailing slash are ignored. A remote server must answer over HTTPS, with CORS
     * and `application/json` (§10 of the server contract the deploy writes next to the application).
     */
    profilesBasePath?: string;
    /**
     * Content fingerprint of the profile, appended to every profile resource request.
     *
     * **Opaque, and never a date.** The value is not read, compared or ordered — it is
     * percent-encoded and interpolated into the `?t=` parameter of each configuration URL.
     * What matters is only that it CHANGES when the profile's content changes: a hash, a
     * revision counter, a deployment id. A clock defeats the purpose, since it changes on
     * every load and makes the browser and the service worker re-fetch resources that did
     * not move.
     *
     * Supplied by the embedding application, which alone knows when its profile changed —
     * either in `geoleaf.config.json` or pushed into the store before boot. Writing it in
     * `profile.json` is too late to have any effect: the token is resolved before that file
     * is requested.
     *
     * Absent ⟹ the token is `0`, a fixed URL. That is the historical behaviour, and it is
     * kept as the default — but a server sending a long `max-age` then pins the profile and
     * all its sections for the lifetime of that header, which no cache flush on the server
     * side can undo.
     */
    profileVersion?: string | number;
    /** Enable POI mapping from active profile. */
    enableProfilePoiMapping?: boolean;
    /**
     * The active profile, handed over in memory instead of being fetched.
     *
     * Carries BOTH on-disk artefacts, mirrored one to one — `profile.json` under `profile`,
     * `profile-bundle.json` under `bundle`. They are two payloads because the bundle does not
     * contain the profile: the compiler writes `_bundleVersion` plus the sections, and the
     * assembly takes the profile as a separate argument. Handing over the bundle alone would
     * leave the `profile.json` request in place.
     *
     * Present ⟹ no HTTP request is issued for the profile's configuration. Absent ⟹ nothing
     * changes: the cascade stays the default path. Data paths are still resolved from
     * `profilesBasePath`; this removes configuration requests, not data ones.
     *
     * ⚠️ The bundle format is confronted but NOT enforced: a `_bundleVersion` other than the
     * expected one produces a warning and the assembly continues. Sections the loader does not
     * know are ignored, and sections it expects may be absent — so an injected bundle built by
     * another version passes, quietly degraded rather than rejected.
     */
    profileBundle?: {
        /** The `profile.json` payload. */
        profile: Record<string, unknown>;
        /** The `profile-bundle.json` payload. */
        bundle: Record<string, unknown>;
    };
    /**
     * Profiles offered by the `profile-switcher` capability.
     *
     * **Generated at deploy time** by `scripts/build-deploy.cjs`, which harvests
     * `{id, displayLabel, icon}` from every `profiles/<id>/profile.json` — never
     * written by hand. A browser cannot enumerate a server directory, so the list
     * has to be baked in; harvesting it from the same loop that copies the profiles
     * is what keeps it from drifting.
     *
     * Absent when the app runs straight from sources (no deploy step): the switcher
     * then renders nothing, which is the intended degradation.
     */
    availableProfiles?: AvailableProfileEntry[];
}

/** One entry of {@link DataConfig.availableProfiles}. */
export interface AvailableProfileEntry {
    /** Profile id — matches the directory name under `profiles/`. */
    id: string;
    /** Short label for the selector (`displayLabel` ?? `label` ?? `id` at harvest time). */
    displayLabel: string;
    /** Optional emoji rendered before the label. */
    icon?: string;
}

/**
 * UI configuration section
 * All flags come from profile.json → ui (or the root geoleaf.config.json → ui).
 */
export interface UIConfig {
    /**
     * Active colour theme.
     * - "light" / "dark": explicit, persisted in localStorage.
     * - "auto": follows prefers-color-scheme; user toggle overrides until localStorage is cleared.
     * Default "auto".
     */
    theme?: "light" | "dark" | "auto" | string;
    /** UI language code (e.g. "fr", "en"). */
    language?: string;
    /**
     * Publish the resolved language to the page's `<html lang>` attribute. Default true (opt-out).
     *
     * Set `false` when GeoLeaf is embedded in a host that owns `<html lang>` for its own session:
     * the attribute is page-wide, so a map mounted inside such a host would otherwise rewrite the
     * locale of everything around it. Suppresses only the write — the language still resolves from
     * `?lang=`, the stored preference and {@link UIConfig.language} exactly as before.
     */
    syncDocumentLang?: boolean;
    /** Show the basemap switcher control. Default true. */
    showBaseLayerControls?: boolean;
    /** Show the layer manager panel. Default true. */
    showLayerManager?: boolean;
    /** Show the credential/login button (injected by @geoleaf-plugins/connector plugin). Default false. */
    showCredentialButton?: boolean;
    /**
     * Show the print/export button (requires @geoleaf-plugins/print). Default true.
     *
     * Alias of `modules.print.showButton`, the canonical key: read only when that key is absent.
     */
    showPrint?: boolean;
    /**
     * Show the measure & annotation button (requires @geoleaf-plugins/measure). Default true.
     *
     * Alias of `modules.measure.showButton`, the canonical key: read only when that key is absent.
     */
    showMeasure?: boolean;
    /**
     * Show the geocoding search (requires @geoleaf-plugins/geocoding).
     * Default true.
     *
     * Alias of `modules.geocoding.showButton`, the canonical key: read only when that key is
     * absent.
     */
    showGeocoding?: boolean;
    /** Show the geometry editor button (requires @geoleaf-plugins/editor). Default false. */
    showEditor?: boolean;
    /**
     * Panel open when the application starts, on a wide screen: `"filters"`, `"layers"`,
     * `"legend"`, or the id of a panel a plugin registers. Default: none.
     */
    openPanel?: string;
    /**
     * `false`: the map without header, ribbon nor status bar, for a page that opens the panels
     * itself. Default `true`.
     */
    showBars?: boolean;
    // `showAddPoi`, `showPoiExport` and `showPoiSubmit` are removed. The last two
    // were declared in NO schema while `ui.schema.json` is
    // `additionalProperties: false`: they were unreachable, so their buttons could
    // be neither hidden nor shown. The export has its own under `modules.editor.*`,
    // declared — `showExport`; a point is drawn with the drawing tool.
    [key: string]: unknown;
}

/**
 * `modules.permalink` — URL Permalink / Deep Linking configuration (S13).
 *
 * Serializes the current map state (centre, zoom, visible layers, active filter,
 * theme) into the browser URL so the exact view can be restored on reload or shared.
 * In-core capability, **opt-out** (active unless `enabled: false`). Migrated from the
 * former `ui.permalink` block.
 *
 * @example
 * // config/plugins/permalink.json (or omit entirely to keep the defaults):
 * { "enabled": true, "mode": "hash" }
 */
export interface PermalinkConfig {
    /** Enable URL permalink synchronisation. Opt-out — default `true`. */
    enabled?: boolean;
    /**
     * URL encoding strategy.
     * - `"hash"` (default): state in `window.location.hash` — no server request.
     * - `"query"`: state in `window.location.search` — requires server-side pass-through.
     * - `"compact"`: base64-encoded state in hash — shorter URL, not human-readable.
     */
    mode?: "hash" | "query" | "compact";
    /**
     * Optional facets to include in the serialized state. Default: all of them
     * (layers, taxonomy/tag/rating facets, text filter, theme, basemap).
     *
     * Four of the names gate the filter, by the KIND of its fields: `filter` the `text`
     * fields, `categories` the `taxonomy` ones, `tags` the `tag` ones, `rating` the `range`
     * ones. Since 3.15.0 a link carries one parameter per filter field (`gl_f.<id>`), and
     * each is written — and restored — only when the name of its field's kind is listed.
     *
     * ⚠️ The **view state is mandatory** and is not listable here: `lat` / `lng` / `zoom`
     * are always written by `buildUrl` and always required by the parser (a permalink
     * without a view carries nothing to restore), and the rotation and tilt of the map are
     * written with them when it has any. They were part of this union until
     * v2.x but were inert — removing them from the list changed nothing. The whitelist
     * now only holds what it actually gates, and it is enforced on **both** the verbose
     * and the compact (`gl=<base64>`) encodings.
     */
    fields?: Array<
        "layers" | "shownLayers" | "categories" | "tags" | "rating" | "filter" | "theme" | "basemap"
    >;
    /**
     * Share-view sub-feature (copy-link modal + QR code). Opt-out — the share button is
     * shown unless `enabled: false` (S13 F7 — share is a sub-feature of permalink).
     */
    share?: {
        /** Enable the share button + modal. Opt-out — default `true`. */
        enabled?: boolean;
    };
}

/**
 * 3D terrain configuration of a basemap: a raster-dem elevation source the map is draped over.
 * Read whatever the basemap type.
 */
export interface TerrainConfig {
    /** Enables 3D terrain rendering for this basemap. Default: false. */
    enabled: boolean;
    /**
     * URL template for the raster-dem tile source (MNT/DTM tiles).
     * Required when enabled is true.
     * Examples:
     *   - "https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"
     *   - "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
     */
    demUrl?: string;
    /** Tile encoding format. Default: "terrarium". */
    demEncoding?: "terrarium" | "mapbox";
    /** Maximum zoom level available for DEM tiles. Default: 15. */
    demMaxZoom?: number;
    /**
     * Credit of the elevation tiles (HTML allowed: inline formatting and links). It belongs to
     * them, not to the basemap: shown by the map's credit control while they are drawn, beside the
     * basemap's own `attribution`. Without it the elevation is drawn uncredited.
     */
    demAttribution?: string;
    /** Vertical exaggeration factor. Default: 1.5. Recommended range: 1.0–3.0. */
    exaggeration?: number;
    /**
     * What puts the terrain on.
     *
     * - `"basemap"` (default): selecting the basemap does, when `default3D` is true. The camera
     *   is then posted to `pitch` and `bearing`, and eased back flat when the basemap is left.
     * - `"pitch"`: the terrain follows the tilt of the camera. It is absent while the map is
     *   flat — no elevation tile is requested —, put on once the camera comes to rest tilted to
     *   `activateFromPitch` or more, and removed once it comes to rest under
     *   `deactivateBelowPitch`. Between the two it stays as it was. The decision is taken when
     *   a movement ENDS, never during it, and the camera is never moved: `default3D`, `pitch`
     *   and `bearing` have no role in this mode, and the profile schema refuses them there.
     */
    activation?: "basemap" | "pitch";
    /**
     * `activation: "pitch"` only: tilt, in degrees, from which the terrain is put on.
     * Above 0, at most 85 — and no higher than the map's `maxPitch`, or the terrain can never
     * show. Default: 12.
     */
    activateFromPitch?: number;
    /**
     * `activation: "pitch"` only: tilt, in degrees, under which the terrain is removed. Must be
     * lower than `activateFromPitch`: one threshold for both would put the terrain on and off
     * between two movements that end around it. Default: half of `activateFromPitch`.
     */
    deactivateBelowPitch?: number;
    /**
     * When true, the 3D terrain is activated when this basemap is selected, and deactivated when
     * another one is. Without it — and without `activation: "pitch"`, the only other thing that
     * activates a terrain — an `enabled` terrain is never drawn: no control lets the user turn
     * it on or off. Not read with `activation: "pitch"`. Default: false.
     */
    default3D?: boolean;
    /**
     * Camera pitch in degrees, posted when the terrain is activated by the selection of the
     * basemap. Not read with `activation: "pitch"`, which never moves the camera. Default: 45.
     */
    pitch?: number;
    /**
     * Camera bearing in degrees, posted when the terrain is activated by the selection of the
     * basemap. Not read with `activation: "pitch"`, which never moves the camera. Default: 0.
     */
    bearing?: number;
}

/**
 * Sky, horizon and fog of the map, written to the engine's root `sky` block. Seven flat keys,
 * each translated to its engine property (`skyColor` → `sky-color`). A key left out keeps the
 * engine's default, given below. Constant values only: a zoom expression is not accepted.
 *
 * ⚠️ With a sky, the engine also draws a fog over the ground, even without a 3D terrain:
 * `fogGroundBlend: 1` keeps the ground clear of it.
 */
export interface SkyConfig {
    /** Color of the sky, as `#rrggbb`. Engine default: `#88C6FC`. */
    skyColor?: string;
    /** Color of the horizon, as `#rrggbb`. Engine default: `#ffffff`. */
    horizonColor?: string;
    /** Color of the fog, as `#rrggbb`. Engine default: `#ffffff`. */
    fogColor?: string;
    /**
     * Where the fog starts on the ground, from 0 (at the camera, the whole ground fogged) to 1
     * (at the horizon, no fog on the ground). Engine default: 0.5.
     */
    fogGroundBlend?: number;
    /** Blend of the fog into the horizon, from 0 (none) to 1 (all of it). Engine default: 0.8. */
    horizonFogBlend?: number;
    /** Blend of the sky into the horizon, from 0 (none) to 1 (all of it). Engine default: 0.8. */
    skyHorizonBlend?: number;
    /**
     * Blend of the atmosphere seen from far out, from 0 (none) to 1 (full). Engine default: 0.8.
     */
    atmosphereBlend?: number;
}

/**
 * Static image overlay configuration for basemaps with `type: "image"`.
 * The image is rendered at fixed geographic coordinates (georeferenced).
 */
export interface ImageSourceConfig {
    /** URL of the image (raster, not tiled). Supports http/https/data URIs. */
    url: string;
    /**
     * Corner coordinates of the image in geographic [lng, lat] order:
     * `[topLeft, topRight, bottomRight, bottomLeft]`.
     * Defaults to world bounds if omitted or invalid.
     */
    coordinates?: [[number, number], [number, number], [number, number], [number, number]];
    /** Raster opacity (0–1). Default: 1. */
    opacity?: number;
}

/**
 * Relief shading (hillshade) of a basemap: a `raster-dem` source drawn by a MapLibre `hillshade`
 * render layer.
 *
 * Read in two ways. On a basemap of `type: "hillshade"` the shading IS the basemap. On a basemap
 * of any other type it is read only when `overlay` is true, and is then drawn OVER that basemap,
 * which stays what it is.
 */
export interface HillshadeConfig {
    /**
     * Draws the shading as an overlay of this basemap: just above the basemap's layer when it is
     * an image (tiles, WMS, WMTS), inside the style when it is vector — see `beforeLayer`.
     * Without it, a `hillshade` block on a basemap that is not of `type: "hillshade"` is
     * ignored. Ignored on `type: "hillshade"`, whose shading is the basemap itself.
     *
     * The overlay reads a `raster-dem` source of its own, apart from the one of `terrain`: with
     * both on one basemap the same `demUrl` is requested twice, for a shading one zoom level
     * finer. Default: false.
     */
    overlay?: boolean;
    /**
     * Overlay only: the shading is shown only while a 3D terrain is on the map, and hidden the
     * rest of the time. Hidden, it requests no elevation tile. With a `terrain` block whose
     * `activation` is `"pitch"`, a flat map then stays exactly what it is without either block.
     * A basemap that declares it without a `terrain` block never shows its overlay. Without
     * it the overlay is always drawn, flat map included. Ignored without `overlay`.
     * Default: false.
     */
    onlyWithTerrain?: boolean;
    /**
     * Vector basemap only: id of the layer of the basemap's style the overlay is inserted
     * before — typically its first water or road layer, so that the shading covers the land
     * fills and stays under water, roads and labels.
     *
     * Absent, or naming a layer the style does not have (a warning is then logged): the overlay
     * goes before the first `symbol` layer of the style, which keeps the labels readable but
     * shades whatever is drawn under them, water and roads included.
     */
    beforeLayer?: string;
    /** DEM tile URL template. Required. E.g. `"https://tiles.example.com/{z}/{x}/{y}.png"`. */
    demUrl: string;
    /** Tile encoding format for the DEM source. Default: `"terrarium"`. */
    demEncoding?: "terrarium" | "mapbox";
    /** Maximum zoom level available for DEM tiles. Default: 15. */
    demMaxZoom?: number;
    /**
     * Credit of the elevation tiles (HTML allowed: inline formatting and links). It belongs to
     * them, not to the basemap: shown by the map's credit control while they are drawn, beside the
     * basemap's own `attribution`. Without it the elevation is drawn uncredited.
     */
    demAttribution?: string;
    /** Hillshade shadow color (CSS color string). Default: MapLibre default. */
    shadowColor?: string;
    /** Hillshade highlight color (CSS color string). Default: MapLibre default. */
    highlightColor?: string;
    /** Hillshade accent color (CSS color string). Default: MapLibre default. */
    accentColor?: string;
    /** Vertical exaggeration intensity (0–1). Default: MapLibre default (0.5). */
    exaggeration?: number;
    /** Sun illumination direction in degrees clockwise from north. Default: 335. */
    illuminationDirection?: number;
    /** Whether illumination is relative to the viewport or fixed to the map. Default: `"viewport"`. */
    illuminationAnchor?: "viewport" | "map";
}

/**
 * WMTS (Web Map Tile Service) configuration for basemaps with `type: "wmts"`.
 * GeoLeaf fetches the GetCapabilities XML, parses it, and builds an XYZ tile URL.
 * The resolved URL is cached in memory for subsequent basemap activations.
 */
export interface WmtsConfig {
    /** Full URL to the WMTS GetCapabilities XML document. Required. */
    getCapabilitiesUrl: string;
    /**
     * Target WMTS layer identifier (value of `<ows:Identifier>`).
     * Uses the first available layer when omitted.
     */
    layer?: string;
    /**
     * Target TileMatrixSet identifier (e.g. `"PM"`, `"GoogleMapsCompatible"`).
     * Uses the first available TileMatrixSet when omitted.
     */
    tileMatrixSet?: string;
    /** Tile image MIME type (e.g. `"image/png"`, `"image/jpeg"`). Default: `"image/png"`. */
    format?: string;
}

/**
 * WMS (Web Map Service) configuration for basemaps with `type: "wms"`.
 * GeoLeaf builds a MapLibre raster source URL using `{bbox-epsg-3857}` templating.
 * No network request is made at registration time.
 */
export interface WmsConfig {
    /** WMS service base URL (without query string). Required. */
    url: string;
    /** Comma-separated WMS layer names. Required. */
    layers: string;
    /** WMS version string. Default: `"1.3.0"`. */
    version?: string;
    /** Coordinate reference system. Default: `"EPSG:3857"`. */
    crs?: string;
    /** Tile image MIME type. Default: `"image/png"`. */
    format?: string;
    /** Tile size in pixels. Default: 256. */
    tileSize?: number;
    /** Request transparent background. Default: `true`. */
    transparent?: boolean;
    /** Comma-separated style names. Default: `""`. */
    styles?: string;
}

/**
 * A date as a profile writes it: `YYYY`, `YYYY-MM`, `YYYY-MM-DD`, an ISO 8601 date and time, a year,
 * or a date from now (`now`, `now-P7D`, `now+PT6H`).
 */
type ProfileDate = string | number;

/** Dates of a source: a list, or a regular step (`P1Y`, `P1M`, `P1D`, `PT6H`), both ends included. */
type ProfileDates = ProfileDate[] | { from: ProfileDate; to: ProfileDate; step: string };

/**
 * Dates of a basemap, read by `@geoleaf-plugins/timeline`: one period (`from`, `to`), or the dates
 * its address accepts (`dates`, with `{time}` in the address or `param`).
 */
interface BasemapTimeConfig {
    /** First date of the period. */
    from?: ProfileDate;
    /** Last date of the period, included. */
    to?: ProfileDate;
    /** Dates the address accepts. */
    dates?: ProfileDates;
    /** Query parameter that carries the date; without it, the address holds `{time}`. */
    param?: string;
    /** Whether a date lasts until the next one. Default true. */
    hold?: boolean;
}

/**
 * Dates of a layer, read by `@geoleaf-plugins/timeline`. One form at a time: `field`, or `start`
 * and `end`; `from` and `to`; `columns` and `as`; `dates` alone.
 */
interface LayerTimeConfig extends BasemapTimeConfig {
    /** Property that holds each feature's date. */
    field?: string;
    /** Property that holds the date a feature appears. */
    start?: string;
    /** Property that holds the date a feature disappears. */
    end?: string;
    /** One property per date, keyed by the date. */
    columns?: Record<string, string>;
    /** Name under which the style and the card read the value of the shown date. */
    as?: string;
    /** Whether what appeared stays shown. Default false. */
    cumulative?: boolean;
}

/**
 * Basemap (tile or vector) configuration entry.
 * Used as values in GeoLeafConfig.basemaps record.
 */
export interface BasemapConfig {
    /** Unique basemap key (mirrors the record key). */
    id?: string;
    /** Display label shown in the basemap switcher. */
    label?: string;
    /**
     * Basemap rendering type.
     * - `"tile"` / `"raster"`: XYZ raster tiles (default when `url` or `tiles` are set).
     * - `"maplibre"`: MapLibre GL vector style (requires `style`).
     * - `"image"`: Static georeferenced image overlay (requires `imageSource`).
     * - `"hillshade"`: Hillshade terrain shading (requires `hillshade.demUrl`).
     * - `"wmts"`: WMTS tile service via GetCapabilities (requires `wmts.getCapabilitiesUrl`).
     * - `"wms"`: WMS tile service (requires `wms.url` and `wms.layers`).
     */
    type?: "tile" | "maplibre" | "image" | "hillshade" | "wmts" | "wms" | string;
    /** Tile URL template, e.g. "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png". */
    url?: string;
    /** Fallback tile URL when MapLibre GL is unavailable. */
    fallbackUrl?: string;
    /** Map attribution string (HTML allowed). */
    attribution?: string;
    /** Minimum zoom level. */
    minZoom?: number;
    /** Maximum zoom level. */
    maxZoom?: number;
    /** MapLibre GL style URL (only for type: 'maplibre'). */
    style?: string;
    /** Tile subdomains, e.g. "abc" or ["a", "b", "c"]. */
    subdomains?: string | string[];
    /** Explicit tiles array for MapLibre raster sources (overrides {s} subdomain template). */
    tiles?: string[];
    /** Tile size in pixels. Default 256. */
    tileSize?: number;
    /** When true, this basemap is active on startup. */
    defaultBasemap?: boolean;
    /** When true, this basemap supports offline tile caching. */
    offline?: boolean;
    /** Geographic bounds for offline caching. */
    offlineBounds?: { north: number; south: number; east: number; west: number };
    /** Minimum zoom level to cache offline. */
    cacheMinZoom?: number;
    /** Maximum zoom level to cache offline. */
    cacheMaxZoom?: number;
    /** 3D terrain / raster-dem configuration for this basemap. */
    terrain?: TerrainConfig;
    /** Static image overlay configuration. Required when `type: "image"`. */
    imageSource?: ImageSourceConfig;
    /**
     * Relief shading: the basemap itself when `type: "hillshade"` (the block is then required),
     * an overlay of any other basemap when `hillshade.overlay` is true.
     */
    hillshade?: HillshadeConfig;
    /** WMTS service configuration. Required when `type: "wmts"`. */
    wmts?: WmtsConfig;
    /** WMS service configuration. Required when `type: "wms"`. */
    wms?: WmsConfig;
    /**
     * The sky of this basemap: replaces the map's `sky` while the basemap is active, and the
     * `sky` its style may carry. `false` draws no sky at all on it — neither the map's nor the
     * style's. Absent: the map's `sky`, or else the style's own.
     */
    sky?: SkyConfig | false;
    /** Dates of this basemap — `@geoleaf-plugins/timeline`. */
    time?: BasemapTimeConfig;
}

/**
 * Layer reference entry in the profile layers array.
 * Points to a per-layer JSON config file loaded at runtime.
 */
export interface LayerConfig {
    /** Unique layer ID used throughout the app. */
    id?: string;
    /** Direct GeoJSON / tile URL (alternative to configFile). */
    url?: string;
    /** Internal name (legacy). Prefer label. */
    name?: string;
    /** Display label shown in the layer manager. */
    label?: string;
    /** Relative path to the layer's JSON config file. */
    configFile?: string;
    /** Layer manager group/panel ID this layer belongs to. */
    layerManagerId?: string;
    /** `false` keeps the layer out of the layer manager, and out of it only. Default true. */
    showInLayerManager?: boolean;
    /** `false` puts the layer out of the themes' reach. Default true. */
    themeable?: boolean;
    /** Makes the layer findable by `GeoLeaf.Layers.search`, on its id and these fields. */
    searchable?: { fields: string[] };
    /** Whether the layer is visible on startup. Default true. */
    visible?: boolean;
    /** Active style ID applied to this layer. */
    style?: string;
    /** Dates of this layer — `@geoleaf-plugins/timeline`. */
    time?: LayerTimeConfig;
    [key: string]: unknown;
}

/**
 * Profile.json structure (metadata for a business profile)
 */
export interface ProfileConfig {
    id: string;
    name?: string;
    layers?: LayerConfig[] | string[];
    /** Path to a pre-bundled JSON file containing all profile resources (layers, styles, taxonomy, etc.). */
    bundleFile?: string;
    [key: string]: unknown;
}

// `SecurityConfig` removed. It declared a root-level `security.httpsOnly` key that nothing
// read: the JSON schemas had already dropped it as a 0-consumer key, and the type went on
// offering it to autocompletion — a setting that read like a hardening and hardened nothing.
// `httpsOnly` is a CALL-SITE option of `validateUrl()` (`kernel/security/validators.ts`) and
// stays one; no internal caller passes it. Refusing `http:` for a whole deployment belongs to
// the deployment layer (CSP `upgrade-insecure-requests`, HSTS) — `packages/core/docs/SECURITY.md`.

/** Logging / verbosity configuration. */
export interface LoggingConfig {
    /** Minimum log level. Default "info". */
    level?: "debug" | "info" | "warn" | "error" | "production";
}

// `PwaConfig` removed in S5 (optimisation KERNEL). It described a root-level `pwa` block
// that `GeoLeafConfig` stopped declaring when the config moved to `modules.pwa` (commit
// 56a6e260, S14 Phase A) — the interface outlived its only field and was referenced by
// nothing. The PWA config FORM is very much alive (`profiles/geoleaf.config.json` →
// `modules.pwa`); its authoritative schema is now the capability's own declaration in
// `capabilities/pwa/pwa-capability.ts`.

/**
 * Root GeoLeaf configuration object (JSON shape)
 */
export interface GeoLeafConfig {
    map?: MapConfig;
    data?: DataConfig;
    ui?: UIConfig;
    /** Logging verbosity. */
    logging?: LoggingConfig;
    /** Named basemap definitions, keyed by basemap ID. */
    basemaps?: Record<string, BasemapConfig>;
    /** GeoJSON / vector layer references loaded from configFile paths. */
    layers?: LayerConfig[];
    /**
     * Per-plugin configuration blocks, keyed by module id (Plugin Contract
     * v1, INV-CONFIG) — e.g. `modules.offline`, `modules.editor`,
     * `modules.print`. The keys inside each block belong to the owning
     * plugin/capability; the core treats them as opaque.
     *
     * ⚠️ This example cited `modules.addpoi` until 17/08/2026: that plugin MERGED
     * into `editor`, and the key it named can no longer be read by anyone. A
     * canonical example designating a vanished module gets copied around.
     */
    modules?: Record<string, Record<string, unknown>>;
    /** Layer manager panel configuration (e.g. title). */
    layerManagerConfig?: Record<string, unknown>;
    /** Menu file of the profile, as written — read it through `readMenu`, never key by key. */
    menu?: unknown;
    /** Performance tuning options. */
    performance?: Record<string, unknown>;
    /** Enable verbose debug logging. */
    debug?: boolean;
    /** Runtime cache of loaded profile payloads, keyed by profileId. Populated by ProfileModule. */
    profiles?: Record<string, unknown>;
    // `routes?: unknown[]` removed in S5 (optimisation KERNEL): nothing read or wrote
    // `config.routes`, and its TSDoc ("Populated at runtime by ProfileModule") pointed at a
    // homonym on a DIFFERENT type — `ProfileDataPayload.routes` in profile.ts. The top-level
    // `routes[]` array was already announced as removed to integrators (guide de configuration,
    // §BREAKING); only the declaration had survived.
}

/**
 * Options for Config.init()
 */
export interface ConfigInitOptions {
    config?: GeoLeafConfig;
    url?: string;
    headers?: Record<string, string>;
    strictContentType?: boolean;
    autoEvent?: boolean;
    onLoaded?: (config: GeoLeafConfig) => void;
    onError?: (err: Error) => void;
    profileId?: string;
}

/**
 * Options for loadUrl / fetch
 */
export interface LoadUrlOptions {
    headers?: Record<string, string>;
    strictContentType?: boolean;
}

/**
 * The COMPLETE `GeoLeaf.Config` façade — single source of truth for its shape.
 *
 * ⚠️ The singleton is assembled in two stages, which is why this type exists.
 * `config-core.ts` builds an object literal carrying only the lifecycle core; three sibling
 * modules then graft the rest onto it at import time, as side effects
 * (`globals.config.ts` imports them for that purpose alone):
 *
 * | Module                 | Grafts                                                    |
 * | ---------------------- | --------------------------------------------------------- |
 * | `config-accessors.ts`  | `getAll` `get` `getModuleConfig` `set` `getSection` `getActiveProfile*` `isProfilePoiMappingEnabled` |
 * | `config-loaders.ts`    | `loadUrl` `loadActiveProfileResources`                    |
 * | `config-validation.ts` | `_validateConfig`                                         |
 *
 * Before S5 each grafting module redeclared its own partial interface and reached the
 * singleton through an `as unknown as` cast — four declarations that ignored one another,
 * two of them redeclaring `_config`, and no type anywhere describing a complete `Config`.
 * They now all target this one. The single remaining widening cast lives in
 * `config-core.ts`, where the two-stage assembly actually happens.
 */
export interface ConfigFacade {
    // ─── Lifecycle core — implemented by the config-core.ts literal ───
    _config: GeoLeafConfig;
    _isLoaded: boolean;
    _subModulesInitialized: boolean;
    _source: string | null;
    _options: { autoEvent: boolean };
    /**
     * Loads the configuration and brings the sub-modules up.
     *
     * Three paths, in this order of precedence: an inline `config` is applied synchronously; a
     * `url` is fetched; neither yields an empty configuration rather than an error — a map can
     * boot with defaults. `onLoaded` fires on all three, and the DOM event only when
     * `autoEvent` is left on.
     *
     * @example
     * ```ts
     * await GeoLeaf.Config.init({
     *     url: "../data/geoleaf.config.json",
     *     autoEvent: true,
     *     onLoaded: (config) => {
     *         console.log("Config loaded:", config);
     *     },
     * });
     * ```
     */
    init(options?: ConfigInitOptions): Promise<GeoLeafConfig>;
    isLoaded(): boolean;
    getSource(): string | null;
    _initSubModules(): void;
    _applyConfig(cfg: Record<string, unknown> | null, source: string): void;
    _maybeFireLoadedEvent(): void;

    // ─── Grafted by config-accessors.ts ───
    /**
     * The complete configuration currently loaded.
     *
     * ⚠️ Through the ambient global, this returns a loose record: `GeoLeafGlobal.Config` is
     * hand-typed and declares `getAll(): Record<string, unknown>`, not {@link GeoLeafConfig}.
     * To read a field with its real type, use {@link ConfigFacade.get} — which is generic — or
     * import `Config` from `@geoleaf/core/kernel`. Typing the ambient member from this
     * interface only ever shrinks — never widened back.
     *
     * @example
     * ```ts
     * const config = GeoLeaf.Config.getAll();
     * console.log(Object.keys(config));
     * ```
     */
    getAll(): GeoLeafConfig;
    /**
     * Reads one field by dotted path, with a fallback when it is absent.
     *
     * @example
     * ```ts
     * const theme = GeoLeaf.Config.get("ui.theme", "light");
     * const zoom = GeoLeaf.Config.get("map.zoom", 10);
     * ```
     */
    get<T = unknown>(path: string, defaultValue?: T): T;
    getModuleConfig<T = unknown>(moduleId: string, key?: string, defaultValue?: T): T;
    /**
     * Writes one field by dotted path, creating the intermediate objects.
     *
     * ⚠️ Before `boot()`, a value set here is not final. The boot then loads the application
     * configuration, which is merged over it key by key. Then it loads the active profile. A
     * modular profile (the kind the repository ships) REPLACES, whole, each top-level section
     * it carries (`ui` among them). Two exceptions: `layers`, `themes` and `mapping` stay on
     * the profile, and the `modules` bag is merged module by module — each `modules.<id>` block
     * deep-merged, the profile's keys winning (since 3.20.6; before, it replaced the application's
     * block whole). So a value that the profile also declares does not survive the boot.
     *
     * To override a value that the profile declares, call `set` from the `beforeBoot` hook.
     * It runs after both loads, and before any module reads the configuration.
     *
     * @example
     * ```ts
     * GeoLeaf.boot({
     *     beforeBoot: () => {
     *         // The profile declares "fr"; this host's user reads English.
     *         GeoLeaf.Config.set("ui.language", "en");
     *     },
     * });
     * ```
     */
    set(path: string, value: unknown): void;
    getSection(sectionName: string, defaultValue?: unknown): unknown;
    getActiveProfileId(): string | null;
    /**
     * The active profile object, as resolved by `ProfileManager`, or `null` when none is active.
     *
     * @example
     * ```ts
     * const profile = GeoLeaf.Config.getActiveProfile();
     * if (profile) {
     *     console.log("active profile loaded");
     * }
     * ```
     */
    getActiveProfile(): Record<string, unknown> | null;
    getActiveProfileMapping(): Record<string, unknown> | null;
    isProfilePoiMappingEnabled(): boolean;

    // ─── Grafted by config-loaders.ts ───
    /**
     * Fetches a JSON configuration and applies it.
     *
     * 🔻 **Failure REJECTS, since 20/08/2026 — and this sentence said the exact opposite.**
     * It read « Failure is contained, not thrown: […] a bad fetch degrades the map rather than
     * breaking its boot ». That was true until the loader's `catch` was changed to re-throw, and
     * the sentence was not updated with it: for a few hours a published `.d.ts` promised an
     * integrator the inverse of what the runtime did. No gate can catch that — nothing checks
     * whether a sentence is still true.
     *
     * An unreachable URL, invalid JSON, or a response that is not `application/json` when
     * `strictContentType` is set: the cause is logged, then the promise REJECTS. The boot stops
     * instead of continuing on an empty configuration and rendering a blank map under a
     * "Configuration loaded successfully" message.
     *
     * ⚠️ **Breaking for a caller that relied on the degradation** — even without knowing it.
     * If the configuration is already in memory, `GeoLeaf.boot({ config })` removes the request
     * entirely and the question does not arise.
     *
     * @throws When the fetch fails, the payload is not valid JSON, or `strictContentType`
     *   rejects the response's content type.
     * @example
     * ```ts
     * await GeoLeaf.Config.loadUrl("../data/config.json", {
     *     headers: { Authorization: "Bearer token" },
     * });
     * ```
     */
    loadUrl(url: string, options?: LoadUrlOptions): Promise<GeoLeafConfig>;
    loadActiveProfileResources(options?: {
        headers?: Record<string, string>;
        strictContentType?: boolean;
    }): Promise<GeoLeafConfig>;

    // ─── Grafted by config-validation.ts (optional: absent until that module is imported) ───
    _validateConfig?: (cfg: GeoLeafConfig | null | undefined) => void;
}

/** What the `config-core.ts` literal implements on its own — the rest is grafted. */
export type ConfigCoreShape = Omit<
    ConfigFacade,
    | "getAll"
    | "get"
    | "getModuleConfig"
    | "set"
    | "getSection"
    | "getActiveProfileId"
    | "getActiveProfile"
    | "getActiveProfileMapping"
    | "isProfilePoiMappingEnabled"
    | "loadUrl"
    | "loadActiveProfileResources"
>;
