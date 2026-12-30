/**
 * Config-contract Phase C — shared mutation/observation harness (sprint S10+).
 *
 * Two observation surfaces, mirroring how the code actually reads config:
 *
 *  1. Global `GeoLeaf.Config.get(path)` consumers (clustering, poi,
 *     branding…) — `installConfig(partial)` seeds ConfigStore AND exposes
 *     `globalThis.GeoLeaf.Config.get` bound to it, exactly the path the code
 *     reads (e.g. geojson/clustering.ts → `_g.GeoLeaf.Config.get`).
 *
 *  2. `map.*` resolution — observed at the `GeoLeaf.init()` seam in
 *     CoreMapModule/SharedModule/UIModule (formerly orchestrated by the legacy
 *     app/init.ts facade, since removed):
 *     each test file mocks globals/feature-modules/map-container (vi.mock must be
 *     file-local because it is hoisted) and reuses `makeFakeMap()` +
 *     `populateInitGeoLeaf()` from here to drive the module sequence directly,
 *     then asserts on `GeoLeaf.init.mock.calls`.
 *
 * Single source of truth = profiles/_reference (the test-only fixture). Tests
 * import its profile.json / features.json so the fixture and the assertions
 * cannot drift apart.
 */

import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { readFileSync } from "node:fs";

import { vi } from "vitest";
import type { Mock } from "vitest";

import { ConfigStore } from "../../../src/kernel/config/storage.ts";

// _helpers → config → __tests__ → core → packages → <repo root>
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
/** Reads a JSON file of the repository; each caller names the file's own type. */
function readJson<T>(rel: string): T {
    return JSON.parse(readFileSync(resolve(ROOT, rel), "utf8")) as T;
}

/**
 * The reference fixture — written to mirror B1 (root/profile), B2 (features), B3 (ui),
 * B4 (basemaps/themes) and B5 (layers.json + {id}_config.json) leaf by leaf, so the
 * per-value assertions have a value to read for each key.
 *
 * ⚠️ Nothing GUARDS that mirror: a key added to a schema does not land in its fixture on
 * its own. B3 already lacks two keys `ui.schema.json` declares (`ui.syncDocumentLang`,
 * `ui.interactiveShapes`) — "cannot drift apart", as this comment said, was a claim.
 */
export const REFERENCE_PROFILE = readJson<
    typeof import("../../../../../profiles/_reference/profile.json")
>("profiles/_reference/profile.json");
export const REFERENCE_FEATURES = readJson<
    typeof import("../../../../../profiles/_reference/config/core/features.json")
>("profiles/_reference/config/core/features.json");
export const REFERENCE_UI = readJson<
    typeof import("../../../../../profiles/_reference/config/core/ui.json")
>("profiles/_reference/config/core/ui.json");
export const REFERENCE_BASEMAPS = readJson<
    typeof import("../../../../../profiles/_reference/config/core/basemaps.json")
>("profiles/_reference/config/core/basemaps.json");
export const REFERENCE_THEMES = readJson<
    typeof import("../../../../../profiles/_reference/config/core/themes.json")
>("profiles/_reference/config/core/themes.json");
export const REFERENCE_LAYERS = readJson<
    typeof import("../../../../../profiles/_reference/config/core/layers.json")
>("profiles/_reference/config/core/layers.json");
export const REFERENCE_LAYER_CONFIG = readJson<
    typeof import("../../../../../profiles/_reference/layers/reference-points/reference-points_config.json")
>("profiles/_reference/layers/reference-points/reference-points_config.json");
/** B6 style fixtures (sprint S14): defaut = point (label STRING branch), alt = surface/line (label OBJECT branch). */
export const REFERENCE_STYLE = readJson<
    typeof import("../../../../../profiles/_reference/layers/reference-points/styles/defaut.json")
>("profiles/_reference/layers/reference-points/styles/defaut.json");
export const REFERENCE_STYLE_ALT = readJson<
    typeof import("../../../../../profiles/_reference/layers/reference-points/styles/alt.json")
>("profiles/_reference/layers/reference-points/styles/alt.json");
/**
 * B7 plugin/module fixtures (sprint S15). modules.<id> blocks have NO schema
 * (profile.schema.json keeps them additionalProperties:true, validate-profiles
 * skips them, and no plugin reports a key it does not know), so these are plain config-shaped
 * fixtures carrying the keys the CORE reads. REFERENCE_MAPPING IS schema-driven
 * (mapping.schema.json) — it is a multi-source config with one named block
 * `reference` whose `mapping` is flat (string→string), so it drives
 * Normalization.normalizePoiWithMapping deterministically (single block → auto-resolved).
 */
export const REFERENCE_MAPPING = readJson<
    typeof import("../../../../../profiles/_reference/config/core/mapping.json")
>("profiles/_reference/config/core/mapping.json");
export const REFERENCE_MODULE_OFFLINE = readJson<
    typeof import("../../../../../profiles/_reference/config/plugins/offline.json")
>("profiles/_reference/config/plugins/offline.json");
export const REFERENCE_MODULE_LEGEND = readJson<
    typeof import("../../../../../profiles/_reference/config/plugins/legend.json")
>("profiles/_reference/config/plugins/legend.json");

/** The slice of the page's global object the seeding writes. */
interface ConfigHost {
    GeoLeaf?: { Config?: { get?: (path: string, dflt?: unknown) => unknown } };
}

/** Structured deep clone via JSON (config is plain JSON, no functions/dates). */
export function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Recursive deep-merge of plain objects (arrays/scalars replace, not merge). */
export function deepMerge<T extends object>(base: T, override?: unknown): T {
    const merged = clone(base);
    if (!isPlainObject(override)) return merged;
    const out = merged as Record<string, unknown>;
    for (const key of Object.keys(override)) {
        const src = override[key];
        const tgt = out[key];
        if (isPlainObject(src) && isPlainObject(tgt)) {
            out[key] = deepMerge(tgt, src);
        } else {
            out[key] = src === undefined ? tgt : clone(src);
        }
    }
    return merged;
}

/**
 * Seed the consolidated config and expose `globalThis.GeoLeaf.Config.get`
 * bound to ConfigStore (the real read path of global consumers).
 * @returns ConfigStore
 */
export function installConfig(partial: object = {}): typeof ConfigStore {
    ConfigStore.init(clone(partial));
    const g = globalThis as unknown as ConfigHost;
    g.GeoLeaf = g.GeoLeaf || {};
    g.GeoLeaf.Config = g.GeoLeaf.Config || {};
    g.GeoLeaf.Config.get = (path, dflt) => ConfigStore.get(path, dflt);
    return ConfigStore;
}

/**
 * Seed config from the reference features.json (spread at the merged profile
 * root, exactly like the loader) with optional per-test overrides.
 * @returns ConfigStore
 */
export function installFeatures(override: object = {}): typeof ConfigStore {
    return installConfig(deepMerge(REFERENCE_FEATURES, override));
}

/**
 * Seed config from the reference ui.json (its top-level keys — ui,
 * layerManagerConfig, scaleConfig — are spread at the merged profile root by the
 * loader, exactly how the code reads them) with optional per-test overrides.
 * (The legend config moved to modules.legend — see REFERENCE_MODULE_LEGEND, S10 F2.)
 * @returns ConfigStore
 */
export function installUI(override: object = {}): typeof ConfigStore {
    return installConfig(deepMerge(REFERENCE_UI, override));
}

/** Tear down config + the global Config stub. Call from afterEach(). */
export function resetConfig(): void {
    ConfigStore._config = null;
    const g = globalThis as unknown as ConfigHost;
    if (g.GeoLeaf && g.GeoLeaf.Config) delete g.GeoLeaf.Config.get;
}

/** The minimal fake map returned by {@link makeFakeMap}. */
export interface FakeMap {
    fitBounds: Mock;
    on: Mock;
    getNativeMap: Mock<() => { resize: Mock }>;
    options: Record<string, unknown>;
}

/** Minimal fake map matching what app/init.ts expects after GeoLeaf.init(). */
export function makeFakeMap(): FakeMap {
    return {
        fitBounds: vi.fn(),
        on: vi.fn(),
        getNativeMap: vi.fn<() => { resize: Mock }>().mockReturnValue({ resize: vi.fn() }),
        options: {},
    };
}

/** The stubs {@link populateInitGeoLeaf} writes on the GeoLeaf namespace. */
export interface PopulatedInitGeoLeaf {
    init: Mock;
    _SWRegister: { register: Mock };
    setTheme: Mock;
    UI: {
        init: Mock;
        buildFilterPanelFromActiveProfile: Mock;
        initFilterToggle: Mock;
        initProximityFilter: Mock;
        Branding: { init: Mock };
        CoordinatesDisplay: { init: Mock };
        CacheButton: { init: Mock };
    };
    Legend: { init: Mock };
    LayerManager: { init: Mock };
    initScaleControl: Mock;
    Labels: { init: Mock };
    _version: string;
    _UINotifications: { dismiss: Mock; info: Mock };
    Storage: null;
    _OfflineDetector: null;
}

/**
 * Populate the (vi.mock'd) GeoLeaf namespace with the full set of UI/module
 * stubs CoreMapModule/SharedModule/UIModule touch, so the boot module sequence
 * runs all branches without throwing. `GeoLeaf.init` is set to return `fakeMap`
 * (override via opts.init).
 */
export function populateInitGeoLeaf<G extends object, O extends object = Record<never, never>>(
    GeoLeaf: G,
    fakeMap: unknown,
    overrides?: O
): G & Omit<PopulatedInitGeoLeaf, keyof O> & O {
    const stubs: PopulatedInitGeoLeaf = {
        init: vi.fn().mockReturnValue(fakeMap),
        _SWRegister: { register: vi.fn().mockResolvedValue({}) },
        setTheme: vi.fn(),
        UI: {
            init: vi.fn(),
            buildFilterPanelFromActiveProfile: vi.fn(),
            initFilterToggle: vi.fn(),
            initProximityFilter: vi.fn(),
            Branding: { init: vi.fn() },
            CoordinatesDisplay: { init: vi.fn() },
            CacheButton: { init: vi.fn() },
        },
        Legend: { init: vi.fn() },
        LayerManager: { init: vi.fn() },
        initScaleControl: vi.fn(),
        Labels: { init: vi.fn() },
        _version: "1.2.0",
        _UINotifications: { dismiss: vi.fn(), info: vi.fn() },
        Storage: null,
        _OfflineDetector: null,
    };
    return Object.assign(GeoLeaf, stubs, overrides) as G & Omit<PopulatedInitGeoLeaf, keyof O> & O;
}

/**
 * happy-dom's Event constructor calls performance.now(); stub it so event
 * creation inside the boot module sequence does not throw. Call from beforeEach().
 */
export function stubPerformance(): void {
    if (typeof performance !== "undefined") {
        vi.stubGlobal("performance", {
            now: vi.fn(() => 0),
            mark: vi.fn(),
            measure: vi.fn(),
            getEntriesByName: vi.fn().mockReturnValue([{ duration: 100 }]),
        });
    }
}
