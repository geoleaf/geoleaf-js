/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Storage - Resource Enumerator
 * @version 3.0.0
 */

import type { TilePreparationTrace } from "../../../contracts/sync.contract.js";
import { Log } from "../../../utils/log/index.js";
import { fetchBounded } from "../../../utils/general/fetch-bounded.js";
import { layerDataPath } from "../../../utils/general/layer-data-path.js";
import { asObject } from "../../../utils/general/type-guards.js";
import {
    isAbsoluteHttpUrl,
    normalizeProfilesBasePath,
    placeTableInProfile,
    resolveOwnFolderPath,
    resolveProfileDataPath,
} from "../../../utils/general/profiles-base-path.js";
import { coreConfigGet } from "../config-seam.js";
import { parseDataOrigins, prefetchVerdict, pullVerdict } from "../data-origins.js";
import { CacheStorage } from "./storage.js";
import { CacheCalculator } from "./calculator.js";
import { enumerateRasterLayerTiles } from "./raster-layer-tiles.js";
import { StyleResolver, type ResolverZone } from "./style-resolver.js";
import { errorMessage } from "../../../utils/errors/error-message.js";

interface CacheResource {
    url: string;
    type: string;
    priority?: number;
    optional?: boolean;
    layerId?: string;
    [key: string]: unknown;
}
interface LayerSelection {
    layers?: string[];
    /** Layers whose data is not prepared and whose description is: the boot reads it. */
    describedLayers?: string[];
    basemaps?: string[];
    includeTiles?: boolean;
    vectorZone?: ResolverZone;
}
interface BasemapConfig {
    id?: string;
    offline?: boolean;
    type?: string;
    style?: string;
    url?: string;
    [key: string]: unknown;
}
/**
 * The profile object as this enumerator consumes it — i.e. AFTER
 * `CacheStorage.loadProfileConfig` has reconciled it with the v2 layout.
 *
 * ⚠ `layers` and `icons` are NOT keys of the served profile.json: the v2 layout moved
 * them behind the `Files` manifest (`Files.layersFile`, `Files.modules.taxonomy`).
 * `loadProfileConfig` resolves both onto this object, which is why they can be read
 * here. Anything added to this interface must be fed there too — declaring a key the
 * loader never populates is precisely how the sprite went uncached for months.
 */
interface ProfileLike {
    id?: string;
    /**
     * Resolved from `Files.layersFile` by loadProfileConfig — never inlined.
     *
     * ⚠️ `inlineConfig` is carried by `layerTemplates` instances, which have NO
     * `configFile`. It was missing from this type, which made the former test-bench profile's 24 templated
     * layers invisible to this whole file — with no error coming out.
     */
    layers?: Array<{
        id?: string;
        url?: string;
        type?: string;
        configFile?: string;
        inlineConfig?: Record<string, unknown>;
        /** `false` marks a legacy layer whose POIs need the profile's root `mapping.json`. */
        normalized?: boolean;
    }>;
    /** Resolved from `Files.modules.taxonomy` by loadProfileConfig — never inlined. */
    icons?: { spriteUrl?: string };
    Files?: Record<string, unknown>;
    bundleFile?: string;
    /** Profile format version — `>= 1.2` marks a modular profile even without `Files`. */
    version?: unknown;
}

/**
 * Whether the profile is MODULAR — the same rule as `ProfileLoader.isModularProfile`
 * (kernel/config/profile-loader.ts): a `Files` object, or a `version` of 1.2 or later.
 *
 * Restated here because a capability may not import deep under `kernel/**`; the
 * enumerator's test suite locks the two predicates together, case by case.
 */
function _isModularProfile(profile: ProfileLike): boolean {
    if (profile.Files && typeof profile.Files === "object") return true;
    if (!profile.version) return false;
    const match = /^(\d+)\.(\d+)/.exec(String(profile.version));
    if (!match) return false;
    const major = Number.parseInt(match[1] ?? "", 10);
    const minor = Number.parseInt(match[2] ?? "", 10);
    return major > 1 || (major === 1 && minor >= 2);
}

/**
 * Whether the runtime loader would fetch `<profile>/mapping.json` for this profile: only a
 * LEGACY profile with a `normalized: false` layer (kernel/config/profile.ts). A modular
 * profile declares its mapping in `Files.mappingFile`, already cached with the manifest.
 */
function _requiresRootMapping(profile: ProfileLike): boolean {
    if (_isModularProfile(profile) || !Array.isArray(profile.layers)) return false;
    return profile.layers.some((layer) => layer?.normalized === false);
}

/** The zone a preparation trace records — the vector download zone, or `null`. */
function _traceZone(zone: ResolverZone | undefined): TilePreparationTrace["zone"] {
    return zone
        ? { bounds: { ...zone.bounds }, minZoom: zone.cacheMinZoom, maxZoom: zone.cacheMaxZoom }
        : null;
}

/**
 * Should the engine enumerate tiles? — the `enableTileCache` flag, FINALLY READ.
 *
 * 🛑 IT WAS NOT, AND THIS IS THE LIVE HALF OF A "HALF-DEAD" ENTRY. Measured:
 * `modules.offline.cache.enableTileCache` was **written** in four core locations
 * (`cache-manager.ts`, `downloader.ts` ×2, `lifecycle.ts`) and **read nowhere**; its
 * only two readers lived in `offline-ui`. The engine therefore only knew
 * `selection.includeTiles`, a value the **UI** persists — a host calling
 * `CacheManager.cacheProfile()` without a UI had no way to express the setting.
 *
 * ⚠️ AND THE CONSEQUENCE WRITTEN IN THE INVENTORY WAS INVERTED. It announced "a host
 * without the UI downloads tiles even with the flag at `false`". Measured in a
 * browser: with no persisted selection, `selection` is `null`, so `includeTiles` is
 * undefined, so **no tile was enumerated** — the exact opposite. Pre-flight failure
 * mode no. 2, carried on the effect.
 *
 * The flag is a **VETO**, not a default: at `false` it wins over any selection, even
 * one persisted before the profile changed its mind. At `true`, the user's selection
 * decides; absent one, we follow the declaration.
 *
 * @param selection - Selection persisted by the UI, or `null`.
 * @returns `true` when tiles enter the enumeration.
 */
function _tilesRequested(selection: LayerSelection | null | undefined): boolean {
    const declared = coreConfigGet("modules.offline.cache.enableTileCache", true) as boolean;
    if (declared === false) return false;
    return selection?.includeTiles ?? true;
}

/** The page's URL — what resolves a relative resource and defines "own origin". */
function _pageUrl(): string | undefined {
    return typeof location === "undefined" ? undefined : location.href;
}

/**
 * The origin rule's verdict for one URL, as the preparation will render it — for an interface
 * that must say BEFORE the download that a basemap will be skipped, and why.
 *
 * Reads the profile's declarations (`modules.offline.dataOrigins`) and the page's URL, like
 * {@link _keepPrefetchable} does. A tile URL TEMPLATE is judged on the concrete tile the
 * preparation would request — `{s}` read as `a`, like the tile calculator: judging the template
 * as written would compare `https://{s}.tile…` to a declared `https://a.tile…`.
 *
 * ⚠️ It judges ONE url. A vector basemap is judged twice by the preparation — its style, then
 * the tiles, glyphs and sprite the style names, which may live on other origins: a favourable
 * verdict on the style URL does not promise every resource behind it.
 *
 * @param url - A resource URL, a tile URL template, or a style URL.
 * @returns The verdict; `reason` says why on a refusal.
 * @example
 * const verdict = prefetchVerdictOf("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png");
 * if (!verdict.allowed) console.warn(`${verdict.origin}: ${verdict.reason}`);
 */
export function prefetchVerdictOf(url: string): ReturnType<typeof prefetchVerdict> {
    const concrete = url.replace("{s}", "a").replace(/\{[xyz]\}/g, "0");
    return prefetchVerdict(
        concrete,
        parseDataOrigins(coreConfigGet("modules.offline.dataOrigins", [])),
        _pageUrl()
    );
}

/**
 * Keeps the resources the offline preparation may download — the tile-origin rule.
 *
 * 🛑 WHY THIS EXISTS. The deliberate download fetched every resource of a basemap flagged
 * `offline: true`, whatever its origin: the only check on the path was the URL scheme
 * (`url-guard.ts`). A profile following the published guides — an OpenStreetMap raster at
 * `offline: true` — offered a download over `tile.openstreetmap.org`, whose usage policy
 * forbids offline use. The rule itself, and why `prefetch` is not `cacheable`, are written
 * on `prefetchVerdict` (`../data-origins.ts`). `enableTileCache` keeps its default: this rule
 * is what makes that default safe.
 *
 * Refused resources are NAMED, once per origin per call — a preparation that skips a basemap
 * in silence sends a technician out with no background map.
 *
 * And they are KEPT, in the preparation trace: a console on a device in the field is read by
 * nobody, and the download used to end on a success toast.
 *
 * @param resources - Resources enumerated for one basemap or one tiled layer.
 * @param source - What they belong to, for the warning (`basemap street`, `layer l1`).
 * @param trace - The preparation trace, completed in place with what was refused.
 * @returns The resources whose origin allows the preparation.
 */
function _keepPrefetchable<T extends { url: string }>(
    resources: T[],
    source: string,
    trace?: TilePreparationTrace
): T[] {
    if (resources.length === 0) return resources;
    const origins = parseDataOrigins(coreConfigGet("modules.offline.dataOrigins", []));
    const pageUrl = _pageUrl();
    const refused = new Set<string>();
    const kept = resources.filter((resource) => {
        const { allowed, origin } = prefetchVerdict(resource.url, origins, pageUrl);
        if (!allowed) refused.add(origin);
        return allowed;
    });
    for (const origin of refused) {
        if (trace) {
            const list = (trace.refusedOrigins ??= []);
            if (!list.some((r) => r.source === source && r.origin === origin)) {
                list.push({ source, origin });
            }
        }
        Log.warn(
            `[ResourceEnumerator] ${source}: nothing downloaded from ${origin} — the origin is ` +
                "not declared for offline preparation. If its terms allow downloading ahead of " +
                'use, declare it in modules.offline.dataOrigins with "cacheable": true and ' +
                '"prefetch": true.'
        );
    }
    return kept;
}

/**
 * Keeps the resources a profile NAMES one by one — a layer's direct `url`, a field's
 * `fetchOptions` list, the icon sprite — when their origin may be downloaded from.
 *
 * The rule is `pullVerdict` (`../data-origins.ts`), the one a layer's entity source obeys:
 * it bites only in a profile that declares data origins, and then allows a declared origin
 * or the page's own. NOT {@link _keepPrefetchable}: that one asks for `prefetch: true`,
 * which is dropped from an `authenticated` declaration — an option list served by the data
 * API would never be prepared. `pullVerdict` says why at length.
 *
 * Refusals are named and kept exactly as the tile rule's are, in the same trace member: one
 * list tells the interface everything the preparation left out for an origin's sake.
 *
 * @param resources - Resources enumerated for one source.
 * @param source - What they belong to, for the warning (`layer l1`, `icon sprite`).
 * @param trace - The preparation trace, completed in place with what was refused.
 * @returns The resources whose origin the profile allows.
 */
function _keepPullable<T extends { url: string }>(
    resources: T[],
    source: string,
    trace?: TilePreparationTrace
): T[] {
    if (resources.length === 0) return resources;
    const origins = parseDataOrigins(coreConfigGet("modules.offline.dataOrigins", []));
    const pageUrl = _pageUrl();
    const refused = new Set<string>();
    const kept = resources.filter((resource) => {
        const { allowed, origin } = pullVerdict(resource.url, origins, pageUrl);
        if (!allowed) refused.add(origin);
        return allowed;
    });
    for (const origin of refused) {
        if (trace) {
            const list = (trace.refusedOrigins ??= []);
            if (!list.some((r) => r.source === source && r.origin === origin)) {
                list.push({ source, origin });
            }
        }
        Log.warn(
            `[ResourceEnumerator] ${source}: nothing downloaded from ${origin} — the profile ` +
                "declares its data origins and this one is not among them. Declare it in " +
                "modules.offline.dataOrigins."
        );
    }
    return kept;
}

/**
 * The address a join table is read from: the join engine's own rule. With no configured base,
 * the engine's default and this module's differ: a path written from the page is then left as it
 * is, which is the address the engine asks for.
 */
function _tableAddress(url: string, profileRoot: string): string {
    const isPageWritten = url.startsWith("profiles/");
    if (isPageWritten && !coreConfigGet("data.profilesBasePath", null)) return url;
    return placeTableInProfile(url, profileRoot);
}

/**
 * A plugin layer's `data.url` that a plain request reads whole — a FlatGeobuf file. Any other
 * format is left to its plugin: nothing here knows how it is read.
 */
const WHOLE_FILE_PATTERN = /\.fgb(?:[?#]|$)/i;

const ResourceEnumerator = {
    async enumerateAll(
        profile: ProfileLike,
        profileId: string,
        selection?: LayerSelection | null,
        trace?: TilePreparationTrace
    ): Promise<CacheResource[]> {
        const resources: CacheResource[] = [];
        const profilesBasePath = normalizeProfilesBasePath(
            coreConfigGet("data.profilesBasePath", "../profiles"),
            "../profiles"
        );

        // Load user selection if not provided
        if (!selection) {
            selection = await this._loadSelection(profileId);
        }

        Log.debug("[ResourceEnumerator] enumerateAll called with selection:", {
            hasSelection: !!selection,
            selectedLayers: selection?.layers,
            selectedBasemaps: selection?.basemaps,
            includeTiles: (selection as LayerSelection & { includeTiles?: boolean })?.includeTiles,
        });

        // The zone the user asked for, kept with what the preparation leaves out.
        if (trace) trace.zone = _traceZone(selection?.vectorZone);

        // 1. Mandatory resources (config + sprites)
        this._addConfigResources(resources, profile, profileId, profilesBasePath);
        this._addSpriteResources(resources, { profile, profileId }, trace);

        // 2. Selected layers
        await this._addLayerResources(
            resources,
            profile,
            profileId,
            profilesBasePath,
            selection,
            trace
        );

        // 3. Selected offline basemaps
        await this._addBasemapResources(resources, profileId, selection, trace);

        Log.info(`[ResourceEnumerator] Enumerated ${resources.length} resources`);
        return resources;
    },

    /**
     * Loads the user selection from storage
     * @private
     */
    async _loadSelection(profileId: string): Promise<LayerSelection | null> {
        const Storage = CacheStorage;
        const selection = await Storage.loadLayerSelection(profileId);

        Log.info(`[ResourceEnumerator] ===== Layer selection loaded =====`);
        Log.info(`[ResourceEnumerator] Layers: ${JSON.stringify(selection?.layers || [])}`);
        Log.info(`[ResourceEnumerator] Basemaps: ${JSON.stringify(selection?.basemaps || [])}`);
        Log.info(
            `[ResourceEnumerator] includeTiles: ${(selection as LayerSelection)?.includeTiles}`
        );

        return selection;
    },

    /**
     * Adds configuration resources: profile.json, the pre-built bundle when
     * declared, and every file referenced by the Files manifest (sections +
     * plugin configs, profile layout v2). Paths are never assumed — they come
     * from the manifest, so legacy and v2 layouts are both covered. The root
     * `mapping.json` is added only when the runtime loader would fetch it: a
     * legacy profile with a `normalized: false` layer.
     * @private
     */
    _addConfigResources(
        resources: CacheResource[],
        profile: ProfileLike,
        profileId: string,
        basePath: string
    ) {
        const pushConfig = (relPath: string, optional: boolean) =>
            resources.push({
                url: `${basePath}/${profileId}/${relPath}`,
                type: "config",
                priority: 1,
                ...(optional && { optional: true }),
            });

        pushConfig("profile.json", false);

        // Pre-built bundle (deploy) — cached so the offline boot single-fetch works.
        if (typeof profile.bundleFile === "string" && profile.bundleFile) {
            pushConfig(profile.bundleFile, true);
        }

        // Section + plugin config files from the Files manifest.
        const files = profile.Files;
        if (files && typeof files === "object") {
            for (const [key, value] of Object.entries(files)) {
                if (key === "modules" && value && typeof value === "object") {
                    for (const filePath of Object.values(value as Record<string, unknown>)) {
                        if (typeof filePath === "string" && filePath) pushConfig(filePath, true);
                    }
                } else if (typeof value === "string" && value) {
                    pushConfig(value, true);
                }
            }
        }

        // Root mapping.json: only where the runtime loader asks for it (legacy profile with
        // a `normalized: false` layer). Requested unconditionally, it cost every modular
        // profile a retried 404 and console errors on each preparation.
        if (_requiresRootMapping(profile)) pushConfig("mapping.json", true);
    },

    /**
     * Adds the profile's SVG sprite.
     *
     * `profile.icons` is NOT a key of the served profile.json — since taxonomy v3 the
     * block lives in the file behind `Files.modules.taxonomy`. It is reconciled onto the
     * profile object by `CacheStorage.loadProfileConfig`, the same place `layers` is
     * resolved; this method only reads the result.
     *
     * The address is the one the runtime loader requests (`_getSpriteUrl`,
     * utils/loaders/profile-sprite-loader.ts), given by the same `resolveOwnFolderPath`:
     * another one would be stored under a key nobody looks up — a cache that never hits.
     *
     * It can name any host: it is judged on its origin ({@link _keepPullable}).
     * @private
     */
    _addSpriteResources(
        resources: CacheResource[],
        { profile, profileId }: { profile: ProfileLike; profileId: string },
        trace?: TilePreparationTrace
    ) {
        const spriteUrl = profile.icons?.spriteUrl;
        if (typeof spriteUrl !== "string" || !spriteUrl) return;

        const url = resolveOwnFolderPath(
            spriteUrl,
            coreConfigGet("data.profilesBasePath", null),
            profileId
        );
        resources.push(
            ..._keepPullable([{ url, type: "icon", priority: 2 }], "icon sprite", trace)
        );
    },

    /**
     * Adds resources for selected layers
     * @private
     */
    async _addLayerResources(
        resources: CacheResource[],
        profile: ProfileLike,
        profileId: string,
        basePath: string,
        selection: LayerSelection | null,
        trace?: TilePreparationTrace
    ) {
        if (!profile.layers || !Array.isArray(profile.layers)) return;

        Log.debug(
            "[ResourceEnumerator] _addLayerResources: checking",
            profile.layers.length,
            "layers"
        );

        for (const layer of profile.layers) {
            // Filter by selection
            if (selection?.layers && layer.id != null && !selection.layers.includes(layer.id)) {
                Log.debug(`[ResourceEnumerator] Skipping layer: ${layer.id} (not selected)`);
                if (selection.describedLayers?.includes(layer.id) && !profile.bundleFile) {
                    resources.push(...(await this._layerDescription(layer, profileId, basePath)));
                }
                continue;
            }

            Log.debug(`[ResourceEnumerator] Adding layer: ${layer.id}`);

            // Object part computed ONCE: the three `resources.push` below must omit
            // `layerId` when the layer carries none — resources travel through the
            // persisted manifest, where a key present with value `undefined` is not
            // equivalent to its absence. Hoisted out of the pushes to avoid adding
            // three branches to this method's complexity (ESLint ceiling: 20).
            const layerIdPart = layer.id !== undefined ? { layerId: layer.id } : {};
            // The layer's config, read below by the raster tiles: inline, or fetched.
            let layerConfig: unknown = layer.inlineConfig;

            // If the layer has a configFile, load it to obtain the dataFile
            if (layer.configFile) {
                layerConfig = await this._addConfigFileResources(
                    resources,
                    layer,
                    profileId,
                    basePath,
                    layerIdPart,
                    trace
                );
            }
            // 🛑 THE MISSING BRANCH, AND THE DOWNSTREAM HALF OF THE DEFECT.
            //
            // A `layerTemplates` instance carries its config INLINE and therefore has
            // NO `configFile`. The `if` above skipped it, the `else if (layer.url)`
            // too — it crossed the enumerator without producing a single resource. On
            // the former test-bench profile, that made **24 layers out of 42** cache nothing, silently.
            //
            // ⚠️ Fixing `resolveProfileLayers` alone would NOT have sufficed: the
            // layers would have appeared in the selector, the user would have checked
            // them, and the download would have pulled nothing. A defect worse than
            // absence, because it promises.
            //
            // Nothing to refetch here: the config is already in `layers.json`, itself
            // enumerated with the profile. The directory is `layers/<id>` — the
            // convention `profile-loader.ts` applies to these same layers, and
            // reusing it rather than inventing one is what keeps the two paths from
            // diverging. The filename derivation goes through `layerDataPath`, as
            // above.
            else if (layer.inlineConfig) {
                // Extracted into a method for the same reason as `layerIdPart` just
                // above: inline, this branch pushed `_addLayerResources`' complexity
                // to 24 for an ESLint ceiling of 20. Seen red, not assumed.
                this._addInlineConfigResource(
                    resources,
                    layer,
                    profileId,
                    basePath,
                    layerIdPart,
                    trace
                );
            }
            // Add data file if direct URL
            else if (layer.url) {
                const direct = {
                    url: this._resolveUrl(layer.url, basePath, profileId),
                    type: layer.type || "data",
                    priority: 3,
                    ...layerIdPart,
                };
                // Judged on its origin — a direct `url` can name any host. A TILED layer's
                // `url` is a template, not a file: its tiles are judged just below, by the
                // tile rule, and the template itself would not even parse here.
                resources.push(
                    ...(layer.type === "tile"
                        ? [direct]
                        : _keepPullable([direct], `layer ${layer.id}`, trace))
                );
            }

            // Add tiles if tiled layer — only those of an origin that allows the preparation
            if (layer.type === "tile" && _tilesRequested(selection)) {
                const tiles = _keepPrefetchable(
                    await this._enumerateTiles(layer, profileId, trace),
                    `layer ${layer.id}`,
                    trace
                );
                Log.info(`[ResourceEnumerator] Layer ${layer.id}: ${tiles.length} tiles`);
                resources.push(...tiles);
            }
            await this._addRasterLayerTiles(resources, layerConfig, layer.id, selection, trace);
        }
    },

    /**
     * Lists the configuration and the styles of a layer, and none of its data.
     *
     * For a layer that is read online only: nothing of it is prepared, but the boot asks for its
     * configuration once. Without a bundle to answer, a start off the network left the layer
     * out of the application, and out of it still once the network was back.
     * @private
     */
    async _layerDescription(
        layer: { id?: string; configFile?: string },
        profileId: string,
        basePath: string
    ): Promise<CacheResource[]> {
        const all: CacheResource[] = [];
        const idPart = layer.id === undefined ? {} : { layerId: layer.id };
        await this._addConfigFileResources(all, layer, profileId, basePath, idPart);
        return all.filter((resource) => resource.type === "config");
    },

    /**
     * Pushes the tiles of a raster layer whose `data.raster` sets `offline: true` — only those of
     * an origin that allows the preparation, and only when the preparation asks for tiles.
     *
     * @param resources - The resource accumulator.
     * @param layerConfig - The layer's config, inline or fetched; `undefined` when unreadable.
     * @param layerId - Layer identifier, for the trace and the log.
     * @param selection - The user's selection; tiles are left out unless it asks for them.
     * @param trace - The preparation trace.
     */
    async _addRasterLayerTiles(
        resources: CacheResource[],
        layerConfig: unknown,
        layerId: string | undefined,
        selection: LayerSelection | null,
        trace?: TilePreparationTrace
    ): Promise<void> {
        if (!_tilesRequested(selection)) return;
        const tiles = _keepPrefetchable(
            await enumerateRasterLayerTiles(layerConfig, layerId, trace),
            `layer ${layerId}`,
            trace
        );
        if (tiles.length === 0) return;
        Log.info(`[ResourceEnumerator] Raster layer ${layerId}: ${tiles.length} tiles`);
        resources.push(...tiles);
    },

    /**
     * Enumerates a layer's config AND the data it declares.
     *
     * ⚠️ Extracted from `_addLayerResources` for the SAME reason as `layerIdPart` and
     * `_addInlineConfigResource`: adding the templated-layers branch pushed the
     * caller's complexity to 24 for an ESLint ceiling of 20. Seen red twice — at 24,
     * then at 21 after the first extraction.
     *
     * @param resources - List under construction, mutated.
     * @param layer - Layer descriptor carrying `configFile`.
     * @param profileId - Identifier of the active profile.
     * @param basePath - Profiles URL base, the caller's convention.
     * @param layerIdPart - `{layerId}` object part, or empty.
     * @param trace - The preparation trace, completed with the option lists refused.
     * @returns The layer's config as fetched, for the raster tiles; `undefined` when unreadable.
     * @private
     */
    async _addConfigFileResources(
        resources: CacheResource[],
        layer: { id?: string; configFile?: string },
        profileId: string,
        basePath: string,
        layerIdPart: { layerId?: string },
        trace?: TilePreparationTrace
    ): Promise<unknown> {
        if (!layer.configFile) return undefined;

        const configUrl = `${basePath}/${profileId}/${layer.configFile}`;

        // Add the config file
        resources.push({
            url: configUrl,
            type: "config",
            priority: 2,
            ...layerIdPart,
        });

        // 🛑 THIS BLOCK READ A KEY THAT EXISTS IN NO FILE.
        //
        // It typed the response `{ dataFile?, type? }` and tested
        // `layerConfig.dataFile`. But `dataFile` is the NORMALISED form, produced by
        // `profile-loader.ts` when hydrating a profile — and this path never goes
        // through it: `CacheStorage.loadProfileConfig` fetches the RAW `profile.json`,
        // then each layer config is refetched RAW here. Measured on the repo: **46 of
        // the 48 layer configs carry `data.file`, and 0 carry `dataFile`**.
        //
        // Consequence: the condition was false for every layer, the data was never
        // enumerated, hence never cached. A layer "downloaded for offline" came back
        // empty — and nothing said so, because a resource not enumerated is not a
        // resource in failure.
        //
        // ⚠️ The derivation lives in `layerDataPath`, not here: `profile-loader.ts`
        // needs it TOO, and redoing it in place would have given two places free to
        // diverge — the very defect removed elsewhere.
        try {
            const response = await fetchBounded(configUrl);
            if (response.ok) {
                // Not an object → nothing to enumerate from it; the layer is then counted
                // with the ones whose config did not load, below.
                const layerConfig = asObject(await response.json());
                if (!layerConfig) throw new Error("the layer config is not an object");
                const dataPath = layerDataPath(layerConfig);
                this._addOptionListResources(resources, layerConfig, layerIdPart, trace);
                this._addCompanionResources(
                    resources,
                    layerConfig,
                    `${basePath}/${profileId}`,
                    layerIdPart,
                    trace
                );

                if (dataPath && layer.configFile) {
                    const configDir = layer.configFile.substring(
                        0,
                        layer.configFile.lastIndexOf("/")
                    );
                    // The boot loader's rule, so the cached key is the address the map asks.
                    const dataUrl = resolveProfileDataPath(
                        dataPath,
                        basePath,
                        profileId,
                        configDir
                    );
                    resources.push({
                        url: dataUrl,
                        type:
                            typeof layerConfig.type === "string" && layerConfig.type
                                ? layerConfig.type
                                : "geojson",
                        priority: 3,
                        ...layerIdPart,
                    });
                    Log.debug(
                        `[ResourceEnumerator] Layer ${layer.id}: added data file ${dataPath}`
                    );
                } else if (!dataPath) {
                    // Legitimate for a tiled or direct-`url` layer — but silent until
                    // now, which made the bug above indistinguishable from the normal
                    // case.
                    Log.debug(`[ResourceEnumerator] Layer ${layer.id}: no data file declared`);
                }

                if (layer.configFile) {
                    const layerDir = layer.configFile.substring(
                        0,
                        layer.configFile.lastIndexOf("/")
                    );
                    this._addStyleResources(
                        resources,
                        (layerConfig as { styles?: unknown }).styles,
                        `${basePath}/${profileId}/${layerDir}`,
                        layer.id,
                        layerIdPart
                    );
                }
                return layerConfig;
            }
        } catch (error) {
            Log.warn(
                `[ResourceEnumerator] Failed to load config for ${layer.id}: ${errorMessage(error)}`
            );
        }
        return undefined;
    },

    /**
     * Pushes a layer's style files into the offline resources.
     *
     * 🛑 **Called from BOTH branches, and that is the point.** `configFile` layers and
     * `layerTemplates` instances are enumerated through two distinct paths; adding
     * styles to only one of them leaves the other family without offline styles —
     * exactly the defect recorded above in this file for the data, reproduced
     * identically.
     *
     * ⚠️ The path prefix is passed by the caller, never recomputed here. The repo's
     * three default `profilesBasePath` values diverge deliberately (`"profiles"` in
     * the style loader, `"profiles"` in the legend, `"../profiles"` here): a
     * well-meaning "harmonisation" would cache the resource under a key nobody looks
     * up.
     *
     * @param resources - The resource accumulator.
     * @param styles - The layer config's `styles` block, whatever its origin.
     * @param layerDirUrl - URL prefix of the layer directory, no trailing slash.
     * @param layerId - Layer identifier, for logging.
     * @param layerIdPart - The `{layerId}` fragment all resources carry.
     */
    _addStyleResources(
        resources: CacheResource[],
        styles: unknown,
        layerDirUrl: string,
        layerId: string | undefined,
        layerIdPart: { layerId?: string }
    ): void {
        if (!styles || typeof styles !== "object") return;
        const block = styles as {
            directory?: string;
            default?: string;
            available?: { file?: string }[];
        };
        const dir = typeof block.directory === "string" ? block.directory : "styles";
        const files = new Set<string>();
        for (const entry of Array.isArray(block.available) ? block.available : []) {
            if (entry && typeof entry.file === "string") files.add(entry.file);
        }
        if (typeof block.default === "string") files.add(block.default);
        if (files.size === 0) return;

        for (const file of [...files].sort()) {
            resources.push({
                url: `${layerDirUrl}/${dir}/${file}`,
                type: "config",
                priority: 3,
                ...layerIdPart,
            });
        }
        Log.debug(
            `[ResourceEnumerator] Layer ${layerId}: added ${files.size} style file(s) from ${dir}/`
        );
    },

    /**
     * Enumerates the data of a layer whose config sits INLINE in `layers.json` — a
     * `layerTemplates` instance.
     *
     * 🛑 These layers have NO `configFile`, so they crossed `_addLayerResources`
     * without producing a single resource: on the former test-bench profile, 24 layers out of 42 were
     * checkable in the offline selector and pulled nothing, silently — a layer not
     * enumerated is not a layer in failure.
     *
     * No fetch: the config is already in `layers.json`, itself enumerated with the
     * profile. The directory is `layers/<id>`, the convention `profile-loader.ts`
     * applies to these same layers — reusing it rather than inventing one is what
     * keeps the offline path and the boot path from diverging. The filename
     * derivation goes through `layerDataPath`, like the `configFile` branch.
     *
     * @param resources - List under construction, mutated.
     * @param layer - Layer descriptor carrying `inlineConfig`.
     * @param profileId - Identifier of the active profile.
     * @param basePath - Profiles URL base, the caller's convention.
     * @param layerIdPart - `{layerId}` object part or empty — see its computation in the caller.
     * @param trace - The preparation trace, completed with the option lists refused.
     * @private
     */
    _addInlineConfigResource(
        resources: CacheResource[],
        layer: { id?: string; inlineConfig?: Record<string, unknown> },
        profileId: string,
        basePath: string,
        layerIdPart: { layerId?: string },
        trace?: TilePreparationTrace
    ): void {
        // Before the early return below: a template without a data file may still declare lists.
        this._addOptionListResources(resources, layer.inlineConfig, layerIdPart, trace);
        this._addCompanionResources(
            resources,
            layer.inlineConfig,
            `${basePath}/${profileId}`,
            layerIdPart,
            trace
        );
        const dataPath = layerDataPath(layer.inlineConfig);
        if (!dataPath || !layer.id) {
            Log.debug(
                `[ResourceEnumerator] Layer ${layer.id}: inline config declares no data file`
            );
            return;
        }
        resources.push({
            url: resolveProfileDataPath(dataPath, basePath, profileId, `layers/${layer.id}`),
            type: (layer.inlineConfig?.["type"] as string) || "geojson",
            priority: 3,
            ...layerIdPart,
        });
        Log.debug(
            `[ResourceEnumerator] Layer ${layer.id}: inline config, added data file ${dataPath}`
        );
        this._addStyleResources(
            resources,
            layer.inlineConfig?.["styles"],
            `${basePath}/${profileId}/layers/${layer.id}`,
            layer.id,
            layerIdPart
        );
    },

    /**
     * Pushes the option lists a layer's fields declare by URL (`fetchOptions`), typed
     * `optionList` — `CacheManager.cacheProfile` routes them to `options/option-lists.ts`,
     * which keeps them where the cache budget does not evict.
     *
     * 🛑 **Called from BOTH branches**, for the reason `_addStyleResources` is. And it reads
     * BOTH keys: a field's own `options.fetchOptions`, and `edit.options.fetchOptions`, which
     * the editor's projection substitutes for the field's bag.
     *
     * A list's URL is whatever the field says, any host included: each one is judged on its
     * origin ({@link _keepPullable}) before it is pushed.
     *
     * @param resources - List under construction, mutated.
     * @param layerConfig - The layer's configuration, raw.
     * @param layerIdPart - `{layerId}` object part, or empty.
     * @param trace - The preparation trace, completed with the lists refused.
     * @private
     */
    _addOptionListResources(
        resources: CacheResource[],
        layerConfig: unknown,
        layerIdPart: { layerId?: string },
        trace?: TilePreparationTrace
    ): void {
        const fields = (layerConfig as { attributes?: { fields?: unknown } } | null | undefined)
            ?.attributes?.fields;
        if (!Array.isArray(fields)) return;
        type Bag = { fetchOptions?: unknown } | undefined;
        const lists: CacheResource[] = [];
        for (const field of fields as Array<{ options?: Bag; edit?: { options?: Bag } }>) {
            for (const url of [field?.options?.fetchOptions, field?.edit?.options?.fetchOptions]) {
                if (typeof url === "string" && url.length > 0) {
                    lists.push({ url, type: "optionList", priority: 2, ...layerIdPart });
                }
            }
        }
        resources.push(
            ..._keepPullable(lists, `layer ${layerIdPart.layerId ?? "(unnamed)"}`, trace)
        );
    },

    /**
     * Pushes the files a layer reads BESIDE its `data.file`, which the data path above does not
     * see: the tables of its `join` (the joined one and its `recode` correspondence), and the
     * FlatGeobuf file a plugin layer names in `data.url`.
     *
     * 🛑 A layer was listed as prepared and came back without them: neither file was ever
     * enumerated, and a resource not enumerated is not a resource in failure.
     *
     * Only what a plain request reads WHOLE is pushed — that is what a copy can answer off the
     * network. A file read by byte ranges (a `data.bbox` on the layer, a cloud-optimised image)
     * is left out: a whole copy does not answer a ranged read.
     *
     * A table's URL is placed in the profile folder, as the join reads it (a path beginning with
     * `profiles/` stays relative to the page, unless it names this very profile); the plugin file is resolved against the profile
     * folder, as `data.url` is documented. Each is judged on its origin ({@link _keepPullable}).
     *
     * 🛑 **Called from BOTH branches**, for the reason `_addStyleResources` is.
     *
     * @param resources - List under construction, mutated.
     * @param layerConfig - The layer's configuration, raw.
     * @param profileRoot - URL prefix of the profile folder, no trailing slash.
     * @param layerIdPart - `{layerId}` object part, or empty.
     * @param trace - The preparation trace, completed with what was refused.
     * @private
     */
    _addCompanionResources(
        resources: CacheResource[],
        layerConfig: unknown,
        profileRoot: string,
        layerIdPart: { layerId?: string },
        trace?: TilePreparationTrace
    ): void {
        if (!layerConfig || typeof layerConfig !== "object") return;
        type Table = { table?: { url?: unknown } } | undefined;
        const config = layerConfig as {
            plugin?: unknown;
            data?: { url?: unknown; bbox?: unknown };
            join?: Table & { recode?: Table };
        };
        const files: CacheResource[] = [];
        for (const url of [config.join?.table?.url, config.join?.recode?.table?.url]) {
            if (typeof url === "string" && url.length > 0) {
                files.push({
                    url: _tableAddress(url, profileRoot),
                    type: "data",
                    priority: 3,
                    ...layerIdPart,
                });
            }
        }
        const file = config.data?.url;
        if (
            typeof config.plugin === "string" &&
            typeof file === "string" &&
            WHOLE_FILE_PATTERN.test(file) &&
            !config.data?.bbox
        ) {
            const rooted = isAbsoluteHttpUrl(file) || file.startsWith("/");
            files.push({
                url: rooted ? file : `${profileRoot}/${file}`,
                type: "binary",
                priority: 3,
                ...layerIdPart,
            });
        }
        resources.push(
            ..._keepPullable(files, `layer ${layerIdPart.layerId ?? "(unnamed)"}`, trace)
        );
    },

    /**
     * Adds resources for selected offline basemaps
     * @private
     */
    async _addBasemapResources(
        resources: CacheResource[],
        profileId: string,
        selection: LayerSelection | null,
        trace?: TilePreparationTrace
    ) {
        if (!_tilesRequested(selection)) return;

        const basemaps = coreConfigGet("basemaps", {}) as Record<string, BasemapConfig>;
        const offlineBasemaps = Object.values(basemaps).filter((bm) => bm.offline === true);

        for (const basemap of offlineBasemaps) {
            // Filter by selection.
            //
            // ⚠️ `selection?.` AND NOT `selection.` — `_tilesRequested()` can return
            // `true` WITHOUT a selection (the UI-less host, which persists none). The
            // old guard `if (!selection?.includeTiles) return;` implicitly guaranteed
            // `selection` was non-null here; that is no longer true, and a test
            // brought it down (`Cannot read properties of null`).
            if (
                selection?.basemaps &&
                basemap.id != null &&
                !selection.basemaps.includes(basemap.id)
            ) {
                Log.debug(`[ResourceEnumerator] Skipping basemap: ${basemap.id} (not selected)`);
                continue;
            }

            // Vector (MapLibre style) basemap → resolve style/tiles/glyphs/sprite (S3).
            // Raster basemap → enumerate XYZ tiles from the URL template.
            const isVector = basemap.type === "maplibre" || (!!basemap.style && !basemap.url);
            // A style on an origin that refuses the preparation is not even fetched: resolving
            // it is already a request to that origin, made only to prepare what is refused.
            if (
                isVector &&
                basemap.style &&
                !_keepPrefetchable(
                    [{ url: basemap.style, type: "style" }],
                    `basemap ${basemap.id}`,
                    trace
                ).length
            ) {
                continue;
            }
            const tiles = _keepPrefetchable(
                isVector
                    ? await this._addVectorBasemapResources(basemap, selection, trace)
                    : await this._enumerateTiles(basemap, profileId, trace),
                `basemap ${basemap.id}`,
                trace
            );

            Log.info(`[ResourceEnumerator] Basemap ${basemap.id}: ${tiles.length} resources`);
            resources.push(...tiles);
        }
    },

    /**
     * Resolves a MapLibre vector basemap into offline resources via StyleResolver.
     * Uses the user-selected download zone (bbox + zoom ceiling); without a zone
     * the style/glyphs/sprite are still cached but vector tiles are skipped.
     * @private
     */
    async _addVectorBasemapResources(
        basemap: BasemapConfig,
        selection: LayerSelection | null,
        trace?: TilePreparationTrace
    ): Promise<CacheResource[]> {
        if (!basemap.style) {
            Log.warn(`[ResourceEnumerator] Vector basemap ${basemap.id} has no style URL`);
            return [];
        }

        const zone = selection?.vectorZone ?? null;
        if (!zone) {
            Log.warn(
                `[ResourceEnumerator] No download zone for ${basemap.id} — vector tiles skipped`
            );
        }

        return (await StyleResolver.enumerate(basemap.style, zone, trace)) as CacheResource[];
    },

    /**
     * Resolves a relative or absolute URL
     * @private
     */
    _resolveUrl(url: string, basePath: string, profileId: string): string {
        if (url.startsWith("http://") || url.startsWith("https://")) {
            return url;
        } else if (url.startsWith("../")) {
            return url;
        } else {
            return `${basePath}/${profileId}/${url.replace("./", "")}`;
        }
    },

    /**
     * Enumerates tiles for a layer or basemap
     * @private
     */
    async _enumerateTiles(
        layerOrBasemap: {
            bounds?: unknown;
            offlineBounds?: unknown;
            url?: string;
            [key: string]: unknown;
        },
        profileId: string,
        trace?: TilePreparationTrace
    ): Promise<CacheResource[]> {
        try {
            return await CacheCalculator.enumerateTiles(
                layerOrBasemap as Parameters<typeof CacheCalculator.enumerateTiles>[0],
                profileId,
                trace
            );
        } catch (error) {
            Log.error(`[ResourceEnumerator] Failed to enumerate tiles: ${errorMessage(error)}`);
            return [];
        }
    },
};

Log.info("[ResourceEnumerator] Module loaded");

export { ResourceEnumerator };
