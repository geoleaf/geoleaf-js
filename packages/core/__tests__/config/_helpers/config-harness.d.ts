/**
 * Types for the config-contract harness (`config-harness.js`), for the suites written in
 * TypeScript. Without this file, a `.ts` suite importing the harness earns a `TS7016` (a JS
 * module with no declaration). Each declaration mirrors what the JS function actually does:
 * the reference fixtures are typed by their JSON files, the `install*` helpers return the real
 * `ConfigStore`, and the fake map / GeoLeaf stubs are `vi.fn()` doubles.
 */
import type { Mock } from "vitest";
import type { ConfigStore } from "../../../src/kernel/config/storage.ts";

/**
 * The reference fixtures, typed by the JSON files the harness reads (`profiles/_reference/`,
 * repo root) — so a suite reads the fixture's real shape, not a copy of it.
 */
export declare const REFERENCE_PROFILE: typeof import("../../../../../profiles/_reference/profile.json");
export declare const REFERENCE_FEATURES: typeof import("../../../../../profiles/_reference/config/core/features.json");
export declare const REFERENCE_UI: typeof import("../../../../../profiles/_reference/config/core/ui.json");
export declare const REFERENCE_BASEMAPS: typeof import("../../../../../profiles/_reference/config/core/basemaps.json");
export declare const REFERENCE_THEMES: typeof import("../../../../../profiles/_reference/config/core/themes.json");
export declare const REFERENCE_LAYERS: typeof import("../../../../../profiles/_reference/config/core/layers.json");
export declare const REFERENCE_LAYER_CONFIG: typeof import("../../../../../profiles/_reference/layers/reference-points/reference-points_config.json");
export declare const REFERENCE_STYLE: typeof import("../../../../../profiles/_reference/layers/reference-points/styles/defaut.json");
export declare const REFERENCE_STYLE_ALT: typeof import("../../../../../profiles/_reference/layers/reference-points/styles/alt.json");
export declare const REFERENCE_MAPPING: typeof import("../../../../../profiles/_reference/config/core/mapping.json");
export declare const REFERENCE_MODULE_OFFLINE: typeof import("../../../../../profiles/_reference/config/plugins/offline.json");
export declare const REFERENCE_MODULE_LEGEND: typeof import("../../../../../profiles/_reference/config/plugins/legend.json");

/** Structured deep clone via JSON: same shape as the input. */
export declare function clone<T>(value: T): T;

/**
 * Recursive deep-merge of plain objects on a clone of `base` (arrays/scalars replace).
 * A non-object `override` returns the clone untouched.
 */
export declare function deepMerge<T extends object>(base: T, override?: unknown): T;

/** Seed ConfigStore with a clone of `partial` and expose `globalThis.GeoLeaf.Config.get`. */
export declare function installConfig(partial?: object): typeof ConfigStore;

/** Seed ConfigStore from the reference features.json merged with `override`. */
export declare function installFeatures(override?: object): typeof ConfigStore;

/** Seed ConfigStore from the reference ui.json merged with `override`. */
export declare function installUI(override?: object): typeof ConfigStore;

/** Tear down config + the global Config stub. */
export declare function resetConfig(): void;

/** The minimal fake map returned by {@link makeFakeMap}. */
export interface FakeMap {
    fitBounds: Mock;
    on: Mock;
    getNativeMap: Mock<() => { resize: Mock }>;
    options: Record<string, unknown>;
}

/** Minimal fake map matching what the boot modules expect after `GeoLeaf.init()`. */
export declare function makeFakeMap(): FakeMap;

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
 * Populate the GeoLeaf namespace (mutated in place and returned) with the UI/module stubs
 * the boot modules touch; `GeoLeaf.init` returns `fakeMap`. `overrides` is assigned last.
 */
export declare function populateInitGeoLeaf<
    G extends object,
    O extends object = Record<never, never>,
>(GeoLeaf: G, fakeMap: unknown, overrides?: O): G & Omit<PopulatedInitGeoLeaf, keyof O> & O;

/** Stub `performance` (now/mark/measure/getEntriesByName) when it exists. */
export declare function stubPerformance(): void;
