/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @fileoverview Modular profile loader for GeoLeaf
 */

import { Log } from "../../utils/log/index.js";
import { ConfigLoader } from "./loader.js";
import { seedStyleDocuments } from "../../utils/loaders/style-cache.js";
import { isUnsafeKey } from "../../utils/general/object-path-guard.js";
import { asObject } from "../../utils/general/type-guards.js";
import { layerDataPath } from "../../utils/general/layer-data-path.js";
import { recordProfileFailure } from "./profile-load-report.js";
import { confineProfileFiles, isConfinedProfilePath } from "./profile-authority.js";
import { setSearchIndexSource } from "./search-index-source.js";
import {
    validateFiles as _validateFiles,
    validateBasemaps as _validateBasemaps,
    validateMapCenter as _validateMapCenter,
    mergeModuleBags as _mergeModuleBags,
    extractRawLayers as _extractRawLayers,
    expandLayerTemplates as _expandLayerTemplates,
} from "./profile-loader-helpers.js";
import type {
    ProfileWithFiles,
    LayerRef,
    LayerConfigResult,
    EnrichedProfileParams,
} from "./profile-loader-helpers.js";
import type { LoadUrlOptions } from "./geoleaf-config/config-types.js";

/**
 * Resolves layer configs for a bundled profile using the bundle's pre-fetched
 * config map: inline template configs win; static layers read the map by id.
 */
/**
 * One section of a profile bundle, read as a JSON object.
 *
 * @returns The section, or `null` when it is absent — or present and not an object, in which
 *   case a warning names it.
 */
function _bundleSection(
    bundle: Record<string, unknown>,
    name: string,
    profileId: string
): Record<string, unknown> | null {
    const value = bundle[name];
    if (value === undefined || value === null) return null;
    const section = asObject(value);
    if (!section) {
        Log.warn(
            `[ProfileLoader] ${profileId} — bundle section "${name}" is not a JSON object ` +
                `(${Array.isArray(value) ? "array" : typeof value}): ignored.`
        );
    }
    return section;
}

/** The bundled layer configurations, keeping only the entries that are JSON objects. */
function _bundleLayerConfigs(
    section: Record<string, unknown> | null,
    profileId: string
): Record<string, Record<string, unknown>> {
    const configs: Record<string, Record<string, unknown>> = {};
    for (const [layerId, value] of Object.entries(section ?? {})) {
        if (isUnsafeKey(layerId)) continue;
        const config = asObject(value);
        if (config) configs[layerId] = config;
        else {
            Log.warn(
                `[ProfileLoader] ${profileId} — bundled configuration of layer "${layerId}" ` +
                    `is not a JSON object: ignored.`
            );
        }
    }
    return configs;
}

/** `{ [key]: section }` when the section is there, nothing otherwise — never a key set to `null`. */
function _present<K extends string>(
    key: K,
    section: Record<string, unknown> | null
): Partial<Record<K, Record<string, unknown>>> {
    if (!section) return {};
    return { [key]: section } as Partial<Record<K, Record<string, unknown>>>;
}

/**
 * The layer entries that are JSON objects. A `null`, a string or a number in `layers` is not
 * a layer: it is dropped here, once, so that no reader downstream meets it.
 */
function _keepLayerEntries(layers: LayerRef[], profileId: string): LayerRef[] {
    if (!Array.isArray(layers)) {
        Log.warn(`[ProfileLoader] ${profileId} — "layers" is not an array: ignored.`);
        return [];
    }
    const kept = layers.filter((entry: unknown) => asObject(entry) !== null);
    if (kept.length !== layers.length) {
        Log.warn(
            `[ProfileLoader] ${profileId} — ${layers.length - kept.length} entry(ies) of ` +
                `"layers" are not JSON objects: ignored.`
        );
    }
    return kept;
}

function _resolveBundledLayerConfigs(
    expandedLayers: LayerRef[],
    layerConfigsMap: Record<string, Record<string, unknown>>
): LayerConfigResult[] {
    return expandedLayers.map((layerRef) => {
        if (layerRef.inlineConfig) {
            return {
                id: layerRef.id,
                config: layerRef.inlineConfig,
                layerDirectory: `layers/${layerRef.id}`,
                layerManagerId: layerRef.layerManagerId ?? null,
            };
        }
        // A `configFile` that leaves the profile names no directory of this profile: the layer
        // keeps its own, so its data is resolved under the profile and nowhere else.
        const layerDirectory = isConfinedProfilePath(layerRef.configFile)
            ? layerRef.configFile.replace(/\/[^/]+$/, "")
            : `layers/${layerRef.id}`;
        return {
            id: layerRef.id,
            config: layerConfigsMap[layerRef.id] ?? null,
            layerDirectory,
            layerManagerId: layerRef.layerManagerId ?? null,
        };
    });
}

/**
 * Bundle format this loader understands. Compared with the `_bundleVersion` the build writes
 * into every bundle.
 *
 * 🛑 **The field existed for months and NOTHING read it** — the comment beside the writer even
 * asserted that it was read, which is why it survived a purge that removed its neighbour for
 * exactly the reason it should itself have been removed. Either the field gains the reader its
 * comment promises, or it goes; this is the first branch.
 *
 * ⚠️ **A stale bundle is not hypothetical here, and that is what settles the choice.** The
 * bundle is PRE-CACHED by the service worker — it is the file that collapses thirty-odd
 * requests into one — so a browser can legitimately hold one produced by an older build long
 * after the deployment changed. Without a version, a format change would be read as data and
 * produce a profile silently missing sections.
 *
 * 📌 **Module-private on purpose.** Hung on the loader object it would enter the published API
 * surface, where a name stays for good. And a test reading it back would be asserting the loader
 * against its own constant — the confrontation that matters is with the BUILD, which writes the
 * field.
 */
const BUNDLE_FORMAT = "1.0";

const ProfileLoader = {
    /**
     * Loads and hydrates a modular GeoLeaf profile by fetching the themes, layers, basemaps,
     * ui, features and mapping files, the per-module files, and the individual layer configs.
     *
     * ⚠️ Taxonomy is NOT one of them: it is a module since the removal of 11/07/2026 and
     * travels through `Files.modules.taxonomy` like any other plugin block. The manifest has no
     * dedicated taxonomy path entry any more, and never had an icons one; icons live under the
     * taxonomy module's own `icons.spriteUrl`. The retired manifest key is a banned token in
     * `extracted-features.guard.test.ts` — deliberately not spelled out here.
     *
     * @param profile - The base profile object (Files manifest, or inline themes/layers properties).
     * @param baseUrl - Base URL for resolving relative file paths.
     * @param profileId - Identifier used for logging and the enriched profile metadata.
     * @param timestamp - Opaque cache token appended to every fetched URL, percent-encoded by
     *   the caller. NOT necessarily a date: nominally a content fingerprint, so that the token
     *   changes when the profile changes and only then. Defaults to `Date.now()`.
     * @param fetchOptions - Optional fetch configuration (headers, strictContentType).
     * @param skipBundle - When true (debug mode), ignores `profile.bundleFile` and loads the
     *   modular cascade — section edits in a deployed profile are picked up without a rebuild.
     * @returns The enriched profile record with resolved themes, mapping, and layer configs.
     */
    async loadModularProfile(
        profile: ProfileWithFiles,
        baseUrl: string,
        profileId: string,
        timestamp: string | number = Date.now(),
        fetchOptions: LoadUrlOptions = {},
        skipBundle: boolean = false
    ): Promise<Record<string, unknown>> {
        if (!ConfigLoader) throw new Error("GeoLeaf._ConfigLoader not available");
        Log.info(`[ProfileLoader] ${profileId}`);
        // Every path the profile declares is bounded to its own directory before anything is
        // requested: the two load paths below read `Files` and `bundleFile` from this copy.
        profile = confineProfileFiles(profile);
        const { bundleFile, searchIndexFile: index } = profile as ProfileWithFiles & {
            bundleFile?: string;
            searchIndexFile?: string;
        };
        setSearchIndexSource(index ? `${baseUrl}/${index}?t=${timestamp}` : null, fetchOptions);
        // If a pre-built bundle is declared, use it instead of the request cascade
        if (bundleFile && skipBundle) {
            Log.info(`[ProfileLoader] ${profileId} — debug mode, bundle ignored (cascade)`);
        }
        if (bundleFile && !skipBundle) {
            return this._loadBundledProfile(
                profile,
                baseUrl,
                profileId,
                bundleFile,
                timestamp,
                fetchOptions
            );
        }
        try {
            return await this._loadModularProfileCascade(
                profile,
                baseUrl,
                profileId,
                timestamp,
                fetchOptions
            );
        } catch (error) {
            Log.error("[ProfileLoader] Error loading modular profile:", error);
            throw error;
        }
    },

    /**
     * Fetches the themes file or returns the inline themes from the profile.
     * @param profile - The profile object.
     * @param baseUrl - Base URL for resolving the themes file path.
     * @param timestamp - Opaque cache token appended to fetch URLs. Not necessarily a date.
     * @param fetchOptions - Optional fetch configuration.
     * @returns The themes record, or null if unavailable.
     */
    async _loadThemes(
        profile: ProfileWithFiles,
        baseUrl: string,
        timestamp: string | number,
        fetchOptions: LoadUrlOptions
    ): Promise<Record<string, unknown> | null> {
        const Loader = ConfigLoader;
        const themesFile = profile.Files?.themesFile;
        if (themesFile) {
            try {
                return (
                    (await Loader.fetchJson(
                        `${baseUrl}/${themesFile}?t=${timestamp}`,
                        fetchOptions
                    )) ?? null
                );
            } catch (err) {
                Log.warn("[ProfileLoader] Error loading themes.json:", err);
                recordProfileFailure({
                    resource: "Files.themesFile",
                    url: `${baseUrl}/${themesFile}?t=${timestamp}`,
                    required: true,
                    error: err,
                });
                return null;
            }
        }
        return (profile.themes as Record<string, unknown>) ?? null;
    },

    /**
     * Fetches the layers index file defined in `profile.Files.layersFile`.
     * @param profile - The profile object.
     * @param baseUrl - Base URL for resolving the layers file path.
     * @param timestamp - Opaque cache token appended to fetch URLs. Not necessarily a date.
     * @param fetchOptions - Optional fetch configuration.
     * @returns The layers file record, or null if no `layersFile` is defined.
     */
    async _loadLayersFile(
        profile: ProfileWithFiles,
        baseUrl: string,
        timestamp: string | number,
        fetchOptions: LoadUrlOptions
    ): Promise<Record<string, unknown> | null> {
        const Loader = ConfigLoader;
        const layersFile = profile.Files?.layersFile;
        if (layersFile) {
            try {
                return (
                    (await Loader.fetchJson(
                        `${baseUrl}/${layersFile}?t=${timestamp}`,
                        fetchOptions
                    )) ?? null
                );
            } catch (err) {
                Log.warn("[ProfileLoader] Error loading layers.json:", err);
                recordProfileFailure({
                    resource: "Files.layersFile",
                    url: `${baseUrl}/${layersFile}?t=${timestamp}`,
                    required: true,
                    error: err,
                });
                return null;
            }
        }
        return null;
    },

    /**
     * Fetches an optional section file referenced in `profile.Files` (e.g. basemapsFile, uiFile).
     * Returns null when the file is not declared, or when it fails to load — a failure that is
     * then recorded in the profile load report (`profile-load-report.ts`).
     * @param profile - The profile object.
     * @param fileKey - Key in `profile.Files` pointing to the section file name.
     * @param baseUrl - Base URL for resolving the file path.
     * @param timestamp - Opaque cache token appended to fetch URLs. Not necessarily a date.
     * @param fetchOptions - Optional fetch configuration.
     * @returns The section record, or null if unavailable.
     */
    async _loadSectionFile(
        profile: ProfileWithFiles,
        fileKey: keyof NonNullable<ProfileWithFiles["Files"]>,
        baseUrl: string,
        timestamp: string | number,
        fetchOptions: LoadUrlOptions
    ): Promise<Record<string, unknown> | null> {
        const Loader = ConfigLoader;
        const fileName = profile.Files?.[fileKey];
        if (!fileName) return null;
        try {
            return (
                (await Loader.fetchJson(`${baseUrl}/${fileName}?t=${timestamp}`, fetchOptions)) ??
                null
            );
        } catch (err) {
            Log.warn(`[ProfileLoader] Error loading ${String(fileKey)} (${fileName}):`, err);
            recordProfileFailure({
                resource: `Files.${String(fileKey)}`,
                url: `${baseUrl}/${fileName}?t=${timestamp}`,
                // The profile contract requires `basemaps` and `ui`; `features`, `mapping` and `menu` are
                // optional — declared, they are still reported, and flagged as optional.
                required: fileKey === "basemapsFile" || fileKey === "uiFile",
                error: err,
            });
            return null;
        }
    },

    /**
     * Fetches every plugin config file declared in `Files.modules` (profile
     * layout v2) and returns the resulting bag `{ moduleId: config }`.
     * Files are fetched in parallel; a missing or invalid file logs a warning, is recorded in
     * the profile load report, and is skipped (the module simply has no file-based config).
     * @param profile - The profile object.
     * @param baseUrl - Base URL for resolving plugin config file paths.
     * @param timestamp - Opaque cache token appended to fetch URLs. Not necessarily a date.
     * @param fetchOptions - Optional fetch configuration.
     * @returns The module config bag, or null when `Files.modules` is absent/empty.
     */
    async _loadModuleFiles(
        profile: ProfileWithFiles,
        baseUrl: string,
        timestamp: string | number,
        fetchOptions: LoadUrlOptions
    ): Promise<Record<string, unknown> | null> {
        const Loader = ConfigLoader;
        const modulesMap = profile.Files?.modules;
        if (!modulesMap || typeof modulesMap !== "object") return null;
        const entries = Object.entries(modulesMap).filter(
            ([, filePath]) => typeof filePath === "string" && filePath.length > 0
        );
        if (entries.length === 0) return null;
        const results = await Promise.all(
            entries.map(async ([moduleId, filePath]) => {
                try {
                    const config = await Loader.fetchJson(
                        `${baseUrl}/${filePath}?t=${timestamp}`,
                        fetchOptions
                    );
                    return [moduleId, config ?? null] as const;
                } catch (err) {
                    Log.warn(`[ProfileLoader] Error loading Files.modules.${moduleId}:`, err);
                    recordProfileFailure({
                        resource: `Files.modules.${moduleId}`,
                        url: `${baseUrl}/${filePath}?t=${timestamp}`,
                        required: false,
                        error: err,
                    });
                    return [moduleId, null] as const;
                }
            })
        );
        const bag: Record<string, unknown> = {};
        for (const [moduleId, config] of results) {
            // @security `moduleId` comes from the keys of the profile's `Files.modules`
            // block — untrusted JSON, so it can be `__proto__` and would re-parent the
            // bag through the inherited setter. Same guard as `mergeModulesBag`.
            if (isUnsafeKey(moduleId)) continue;
            if (config && typeof config === "object") bag[moduleId] = config;
        }
        return Object.keys(bag).length > 0 ? bag : null;
    },

    /**
     * Fetches individual layer configuration files for each layer reference.
     * Supports inline configs generated from template expansion (no HTTP fetch).
     * A `configFile` that leaves the profile's directory — climbing, absolute, on another host —
     * is not fetched: it is reported in the profile load report and its layer has no config.
     * @param layersSource - Array of layer references with optional `configFile` or `inlineConfig`.
     * @param baseUrl - Base URL for resolving layer config file paths.
     * @param timestamp - Opaque cache token appended to fetch URLs. Not necessarily a date.
     * @param fetchOptions - Optional fetch configuration.
     * @returns Array of layer config results with resolved config objects and layer directories.
     */
    async _loadLayerConfigs(
        layersSource: LayerRef[],
        baseUrl: string,
        timestamp: string | number,
        fetchOptions: LoadUrlOptions
    ): Promise<LayerConfigResult[]> {
        const Loader = ConfigLoader;
        if (!Array.isArray(layersSource) || layersSource.length === 0) return [];
        const promises = layersSource.map(async (layerRef) => {
            // Inline config from template expansion — no HTTP fetch needed
            if (layerRef.inlineConfig) {
                return {
                    id: layerRef.id,
                    config: layerRef.inlineConfig,
                    layerDirectory: `layers/${layerRef.id}`,
                    layerManagerId: layerRef.layerManagerId ?? null,
                };
            }
            if (!layerRef.configFile) {
                return {
                    id: layerRef.id,
                    config: null,
                    layerDirectory: null,
                    layerManagerId: layerRef.layerManagerId ?? null,
                };
            }
            // 🛑 A `configFile` stays under the profile's directory, like `Files.*` and
            // `bundleFile`. Joined as written, a path climbing two levels was fetched from outside
            // the profile. Refused the way a file the server does not have is reported: nothing
            // is requested, the layer goes without its configuration.
            if (!isConfinedProfilePath(layerRef.configFile)) {
                recordProfileFailure({
                    resource: layerRef.configFile,
                    url: "",
                    required: true,
                    error: new Error("Path outside the profile's directory"),
                });
                return {
                    id: layerRef.id,
                    config: null,
                    layerDirectory: null,
                    layerManagerId: layerRef.layerManagerId ?? null,
                };
            }
            const layerDirectory = layerRef.configFile.replace(/\/[^/]+$/, "");
            try {
                const layerConfig = await Loader.fetchJson(
                    `${baseUrl}/${layerRef.configFile}?t=${timestamp}`,
                    fetchOptions
                );
                return {
                    id: layerRef.id,
                    config: layerConfig,
                    layerDirectory,
                    layerManagerId: layerRef.layerManagerId ?? null,
                };
            } catch (err) {
                Log.error(`[ProfileLoader] Error loading ${layerRef.configFile}:`, err);
                recordProfileFailure({
                    resource: layerRef.configFile ?? layerRef.id,
                    url: `${baseUrl}/${layerRef.configFile}?t=${timestamp}`,
                    required: true,
                    error: err,
                });
                return {
                    id: layerRef.id,
                    config: null,
                    layerDirectory,
                    layerManagerId: layerRef.layerManagerId ?? null,
                };
            }
        });
        return Promise.all(promises);
    },

    /**
     * Loads and hydrates a profile from a pre-built bundle file, replacing the
     * ~19-request cascade with a single HTTP fetch.
     *
     * Called automatically by `loadModularProfile()` when `profile.bundleFile` is set.
     * The bundle must have been generated at build time by `scripts/lib/bundle-profiles.cjs`.
     *
     * @param profile     - The base profile object (already loaded from profile.json).
     * @param baseUrl     - Base URL for resolving the bundle file path.
     * @param profileId   - Identifier used for logging and metadata.
     * @param bundleFile  - Filename of the bundle (e.g. `"profile-bundle.json"`).
     * @param timestamp   - Opaque cache token appended to the bundle URL, and handed to the
     *   cascade if the bundle fails to load.
     * @param fetchOptions - Optional fetch configuration.
     * @returns The enriched profile record, equivalent to the result of `loadModularProfile()`.
     */
    async _loadBundledProfile(
        profile: ProfileWithFiles,
        baseUrl: string,
        profileId: string,
        bundleFile: string,
        timestamp: string | number,
        fetchOptions: LoadUrlOptions
    ): Promise<Record<string, unknown>> {
        if (!ConfigLoader) throw new Error("GeoLeaf._ConfigLoader not available");
        Log.info(`[ProfileLoader] ${profileId} — loading bundle: ${bundleFile}`);
        try {
            const bundle = (await ConfigLoader.fetchJson(
                `${baseUrl}/${bundleFile}?t=${timestamp}`,
                fetchOptions
            )) as Record<string, unknown>;
            return this._processBundle(bundle, profile, baseUrl, profileId);
        } catch (error) {
            Log.error("[ProfileLoader] Error loading bundle, falling back to cascade:", error);
            // Fall back to cascade on bundle load failure, WITH THE SAME TOKEN. This line
            // used to invent a `Date.now()`, which ignored both the debug mode and the
            // caller's token: outside debug the code produced `0` everywhere except here,
            // so a 404 on the bundle silently defeated the service worker's profile cache
            // on every load. One token, one source.
            return this._loadModularProfileCascade(
                profile,
                baseUrl,
                profileId,
                timestamp,
                fetchOptions
            );
        }
    },

    /**
     * Records every resource the profile DECLARES that the bundle does not carry.
     *
     * The bundle compiler skips a declared file it cannot read, without a word
     * (`scripts/lib/bundle-profiles.cjs`), and `_processBundle` merges whatever is there — so on
     * the production path a missing section was not even an error. The cascade records its
     * failures where they happen; this is the bundle path's equivalent.
     *
     * @param profile - The base profile (`profile.json`), which declares the files.
     * @param bundle - The bundle payload.
     * @param expandedLayers - The layers after template expansion.
     * @param layerConfigsMap - The bundle's layer configurations, by layer id.
     * @param baseUrl - The profile's base URL, for the reported URLs.
     */
    _recordBundleGaps(
        profile: ProfileWithFiles,
        bundle: Record<string, unknown>,
        expandedLayers: LayerRef[],
        layerConfigsMap: Record<string, Record<string, unknown>>,
        baseUrl: string
    ): void {
        const files = profile.Files;
        if (!files) return;
        const absent = (resource: string, file: string, required: boolean): void =>
            recordProfileFailure({
                resource,
                url: `${baseUrl}/${file}`,
                required,
                error: "declared, but absent from the profile bundle",
            });
        const sections = [
            ["themesFile", "themes", true],
            ["layersFile", "layersFile", true],
            ["basemapsFile", "basemaps", true],
            ["uiFile", "ui", true],
            ["menuFile", "menu", false],
            ["featuresFile", "features", false],
            ["mappingFile", "mapping", false],
        ] as const;
        for (const [key, section, required] of sections) {
            const file = files[key];
            if (file && bundle[section] === undefined) absent(`Files.${key}`, file, required);
        }
        const bundledModules = (bundle.modules ?? {}) as Record<string, unknown>;
        for (const [moduleId, file] of Object.entries(files.modules ?? {})) {
            if (isUnsafeKey(moduleId) || !file) continue;
            if (!Object.hasOwn(bundledModules, moduleId)) {
                absent(`Files.modules.${moduleId}`, file, false);
            }
        }
        for (const layer of expandedLayers) {
            if (layer.inlineConfig || !layer.configFile) continue;
            if (!Object.hasOwn(layerConfigsMap, layer.id)) {
                absent(layer.configFile, layer.configFile, true);
            }
        }
    },

    /** Assembles the enriched profile from an already-fetched bundle payload. */
    _processBundle(
        bundle: Record<string, unknown>,
        profile: ProfileWithFiles,
        baseUrl: string,
        profileId: string
    ): Record<string, unknown> {
        // The version confrontation. It WARNS and continues, deliberately: refusing an
        // unknown format would turn a cached bundle into a blank map, which is worse than a
        // profile assembled from a format we half-understand — and the cascade fallback below
        // is not reachable from here, the payload is already fetched. What matters is that a
        // mismatch stops being invisible.
        const seen = bundle._bundleVersion;
        if (seen !== undefined && seen !== BUNDLE_FORMAT) {
            Log.warn(
                `[ProfileLoader] ${profileId} — bundle format ${String(seen)} where ` +
                    `${BUNDLE_FORMAT} is expected. It is most likely a bundle held by the ` +
                    `service worker from an earlier deployment: sections this loader does not ` +
                    `know are ignored, and sections it expects may be absent.`
            );
        }

        // Every section is READ, not asserted: the bundle is a file a server hands over, and
        // the profile schema that refuses a malformed section runs at build time, not here.
        // A section that is not a JSON object is dropped with a warning — the profile then
        // loads without it, as it does for a section its files never declared.
        const section = (name: string): Record<string, unknown> | null =>
            _bundleSection(bundle, name, profileId);
        // `layersFile` alone may be an array: a bare list of layers is a valid layers file,
        // read as the `layers` of one.
        const rawLayersFile: unknown = bundle.layersFile;
        const layersFileData = Array.isArray(rawLayersFile)
            ? { layers: rawLayersFile as unknown[] }
            : section("layersFile");
        const layerConfigsMap = _bundleLayerConfigs(section("layerConfigs"), profileId);

        // Style documents travel with the bundle since S3: seeding them here is what turns
        // "the bundle collapses 32 requests into one" into a statement that also covers the
        // styles. Seeded BEFORE the merge, because a layer's style can be requested as soon
        // as the theme applies — the seeding must not be racing the first render.
        seedStyleDocuments(profileId, bundle.layerStyleDocuments);

        // Mirror the same merge/expand logic as the cascade (basemaps/ui/features + modules).
        // Conditional insertion on all four sections: they feed the profile MERGE. A
        // section present with value `undefined` would overwrite the cascaded value
        // there, where an absent section leaves it intact — precisely the
        // distinction `exactOptionalPropertyTypes` makes visible, and the kernel's
        // only place where it bears on the configuration delivered to the
        // integrator.
        const { mergedProfile, expandedLayers } = this._mergeAndExpand(profile, profileId, {
            ..._present("basemaps", section("basemaps")),
            ..._present("ui", section("ui")),
            ..._present("features", section("features")),
            ..._present("modulesBag", section("modules")),
            layersFileData,
        });

        // Resolve configs: bundled map for static layers, inlineConfig for templates
        const layersConfigs = _resolveBundledLayerConfigs(expandedLayers, layerConfigsMap);

        const enrichedProfile = this._buildEnrichedProfile({
            profile: mergedProfile,
            baseUrl,
            profileId,
            themes: section("themes"),
            mapping: section("mapping"),
            menu: section("menu"),
            layersSource: expandedLayers,
            layersConfigs,
        });
        // Recorded LAST: a throw above sends `_loadBundledProfile` to the cascade, which
        // reports its own failures — gaps recorded before it would describe a bundle not used.
        this._recordBundleGaps(profile, bundle, expandedLayers, layerConfigsMap, baseUrl);
        Log.info("[ProfileLoader] bundle loaded", {
            profileId,
            hasThemes: !!enrichedProfile.themes,
            layersCount: (enrichedProfile.layers as unknown[] | undefined)?.length ?? 0,
        });
        return enrichedProfile;
    },

    /**
     * Core cascade implementation of `loadModularProfile` — used as fallback when bundle loading fails.
     * @internal
     */
    async _loadModularProfileCascade(
        profile: ProfileWithFiles,
        baseUrl: string,
        profileId: string,
        timestamp: string | number,
        fetchOptions: LoadUrlOptions
    ): Promise<Record<string, unknown>> {
        const [
            themesData,
            layersFileData,
            basemapsData,
            uiData,
            featuresData,
            mappingData,
            menuData,
            moduleFilesBag,
        ] = await Promise.all([
            this._loadThemes(profile, baseUrl, timestamp, fetchOptions),
            this._loadLayersFile(profile, baseUrl, timestamp, fetchOptions),
            this._loadSectionFile(profile, "basemapsFile", baseUrl, timestamp, fetchOptions),
            this._loadSectionFile(profile, "uiFile", baseUrl, timestamp, fetchOptions),
            this._loadSectionFile(profile, "featuresFile", baseUrl, timestamp, fetchOptions),
            this._loadSectionFile(profile, "mappingFile", baseUrl, timestamp, fetchOptions),
            this._loadSectionFile(profile, "menuFile", baseUrl, timestamp, fetchOptions),
            this._loadModuleFiles(profile, baseUrl, timestamp, fetchOptions),
        ]);
        const { mergedProfile, expandedLayers } = this._mergeAndExpand(profile, profileId, {
            basemaps: basemapsData,
            ui: uiData,
            features: featuresData,
            modulesBag: moduleFilesBag,
            layersFileData,
        });
        const layersConfigs = await this._loadLayerConfigs(
            expandedLayers,
            baseUrl,
            timestamp,
            fetchOptions
        );
        return this._buildEnrichedProfile({
            profile: mergedProfile,
            baseUrl,
            profileId,
            themes: themesData,
            mapping: mappingData,
            menu: menuData,
            layersSource: expandedLayers,
            layersConfigs,
        });
    },

    /**
     * Shared assembly tail for both load paths: spreads section-file data into the
     * profile, merges the plugin-config bag, validates, then expands layer templates.
     */
    _mergeAndExpand(
        profile: ProfileWithFiles,
        profileId: string,
        parts: {
            basemaps?: Record<string, unknown> | null;
            ui?: Record<string, unknown> | null;
            features?: Record<string, unknown> | null;
            modulesBag?: Record<string, unknown> | null;
            layersFileData: Record<string, unknown> | null;
        }
    ): { mergedProfile: ProfileWithFiles; expandedLayers: LayerRef[] } {
        const mergedProfile: ProfileWithFiles = {
            ...profile,
            ...(parts.basemaps ?? undefined),
            ...(parts.ui ?? undefined),
            ...(parts.features ?? undefined),
        };
        // Plugin config bag: files first, inline modules block overrides per module.
        const mergedModules = _mergeModuleBags(parts.modulesBag, profile.modules);
        if (mergedModules) mergedProfile.modules = mergedModules;
        this._validateProfile(mergedProfile, profileId);
        const layersSource = _extractRawLayers(parts.layersFileData) || mergedProfile.layers || [];
        const expandedLayers = _keepLayerEntries(
            _expandLayerTemplates(layersSource, parts.layersFileData),
            profileId
        );
        return { mergedProfile, expandedLayers };
    },

    /**
     * Assembles the final enriched profile from all fetched sub-resources.
     *
     * ⚠️ The keys it sets are exactly: `basePath`, `_profileId`, `themes`, `mapping`, `menu`,
     * `layers` (plus the spread of the base profile). Notably NOT `taxonomy` and NOT `icons` — readers
     * expecting either on the active profile get `undefined`, silently. That was bug C-8
     * (AddPOI category lists, fixed 16/07): consume the capability
     * (`GeoLeaf.Taxonomy.getLayerCategories`) or the offline seam
     * (`CacheStorage.loadProfileConfig`, which hydrates `icons` from `Files.modules.taxonomy`).
     * Adding a key here means feeding it too — declaring one the loader never populates is
     * precisely how the sprite went uncached for months (C-7).
     *
     * Each layer is its config file plus two keys of its `layers.json` entry: `layerManagerId`
     * and, when the entry sets one, `label`, which overrides the config's. An entry whose config
     * could not be obtained (none declared, or a failed fetch) is returned as the layer itself.
     *
     * @param params - Object containing the base profile, themes, mapping, menu, layersSource, and layersConfigs.
     * @returns The enriched profile record with resolved layers, themes, mapping, and metadata.
     */
    _buildEnrichedProfile(params: EnrichedProfileParams): Record<string, unknown> {
        const { profile, baseUrl, profileId, themes, mapping, menu, layersSource, layersConfigs } =
            params;
        const enrichedProfile: Record<string, unknown> = { ...profile, ...(menu && { menu }) };
        enrichedProfile.basePath = baseUrl;
        enrichedProfile._profileId = profileId;
        if (themes) enrichedProfile.themes = themes;
        if (mapping) enrichedProfile.mapping = mapping;
        if (layersConfigs?.length > 0) {
            // First entry wins on a duplicated id, as the `find` this map replaces did.
            const refs = new Map<string, LayerRef>();
            for (const ref of layersSource as LayerRef[]) {
                if (!refs.has(ref.id)) refs.set(ref.id, ref);
            }
            enrichedProfile.layers = layersConfigs.map((layerData) => {
                if (layerData.config) {
                    // The index entry's `label` overrides the config's, as `layers.schema.json`
                    // promises. It used to be dropped here: only `layerManagerId` crossed over.
                    const indexLabel = refs.get(layerData.id)?.label;
                    const normalized = {
                        ...layerData.config,
                        ...(typeof indexLabel === "string" && { label: indexLabel }),
                        _layerDirectory: layerData.layerDirectory,
                        _profileId: profileId,
                        layerManagerId:
                            layerData.layerManagerId ||
                            layerData.config.layerManagerId ||
                            "geojson-default",
                    } as Record<string, unknown>;
                    // ⚠️ The derivation lives in `layerDataPath`, no longer here:
                    // the offline cache path needed it TOO, and redoing it there
                    // would have made two places free to diverge. The helper returns
                    // `dataFile` as-is when already set, so the old
                    // `!normalized.dataFile` guard is carried by it.
                    const derived = layerDataPath(normalized);
                    if (derived) normalized.dataFile = derived;
                    return normalized;
                }
                return (
                    refs.get(layerData.id) ?? { id: layerData.id, error: "Failed to load config" }
                );
            });
        }
        return enrichedProfile;
    },

    /**
     * Validates a loaded profile object against minimum structural requirements.
     * Logs warnings for each violation — non-blocking, does not throw.
     *
     * Checks: required `id`, `map.bounds` recommended, `Files` keys are strings,
     * `layers` is an array if present.
     *
     * @param profile - The raw profile object to validate.
     * @param profileId - Identifier used in warning messages.
     */
    _validateProfile(profile: Record<string, unknown>, profileId: string): void {
        const warn = (msg: string) =>
            Log.warn(`[ProfileLoader] Schema warning (${profileId}): ${msg}`);

        if (!profile.id) warn('"id" is required in profile.json');

        const map = profile.map as Record<string, unknown> | undefined;
        if (map && !map.bounds && !map.center) {
            warn('"map.bounds" or "map.center" is recommended');
        }
        if (map) _validateMapCenter(map, warn);

        const files = profile.Files as Record<string, unknown> | undefined;
        if (files) _validateFiles(files, warn);

        if (profile.layers !== undefined && !Array.isArray(profile.layers)) {
            warn('"layers" must be an array');
        }

        const basemaps = profile.basemaps as Record<string, unknown> | undefined;
        if (basemaps) _validateBasemaps(basemaps, warn);
    },

    /**
     * Determines whether a profile uses the modular format (has `Files` object or version ≥ 1.2).
     * @param profile - The profile object to inspect.
     * @returns `true` if the profile is modular, `false` otherwise.
     */
    isModularProfile(profile: unknown): boolean {
        if (!profile || typeof profile !== "object") return false;
        const p = profile as ProfileWithFiles;
        if (p.Files && typeof p.Files === "object") return true;
        if (p.version) {
            const versionMatch = /^(\d+)\.(\d+)/.exec(String(p.version));
            if (versionMatch) {
                const major = Number.parseInt(versionMatch[1] ?? "", 10);
                const minor = Number.parseInt(versionMatch[2] ?? "", 10);
                return major > 1 || (major === 1 && minor >= 2);
            }
        }
        return false;
    },
};

export { ProfileLoader };
