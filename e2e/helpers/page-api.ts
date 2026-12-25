// Typing what a spec reads on `window`, inside `page.evaluate`.
//
// A spec declares the members of `GeoLeaf` IT calls, in a local interface, and reads them
// through `geoleafOf<T>()` — never through `any`. The interface is the spec's own statement of
// what it depends on: a member that leaves the public surface then fails where it is named,
// not in a cast nobody reads.
//
// ⚠️ TYPES ONLY, PLUS ONE FUNCTION THAT IS NEVER CALLED IN NODE. `page.evaluate` serialises the
// callback's SOURCE and runs it in the page, where nothing of this module exists: a callback
// cannot call a helper imported here. `Win<T>` is erased at compile time, which is why it is
// the form to use inside a callback:
//
//     const gl = (window as Win<MyApi>).GeoLeaf;

import type { Map as MapLibreMap } from "maplibre-gl";

/** The engine map, as MapLibre types it. */
export type EngineMap = MapLibreMap;

/** `window` with the members of `GeoLeaf` a spec declares. */
export type Win<Api> = Window & typeof globalThis & { GeoLeaf: Api };

/** `window` before the boot: the namespace may not be there yet. */
export type EarlyWin<Api> = Window & typeof globalThis & { GeoLeaf?: Api };

/** The path every spec takes to the engine map. */
export interface CoreMapApi {
    Core: { getMap(): { getNativeMap(): EngineMap } };
}

/** The same path, on a page that may not have booted. */
export interface EarlyCoreMapApi {
    Core?: { getMap?: () => { getNativeMap?: () => EngineMap | null } | null };
}

/** A GeoJSON feature as the layer store hands it to a spec. */
export interface StoredFeature {
    id?: string | number | null;
    geometry: { type: string; coordinates: unknown };
    properties: Record<string, unknown> | null;
}

/** The members of `GeoLeaf.Layers` most specs read. */
export interface LayersApi {
    Layers: {
        getFeatures(layerId: string): StoredFeature[];
        getFeatureCount(layerId: string): number;
        getFeatureById(layerId: string, featureId: string | number): StoredFeature | null;
    };
}

/** The members of `GeoLeaf.ThemeSelector` most specs call. */
export interface ThemeSelectorApi {
    ThemeSelector: {
        isInitialized(): boolean;
        getCurrentTheme(): string | null;
        setTheme(themeId: string, options?: { keepView?: boolean }): Promise<void>;
    };
}

/** The lazy plugin loader. */
export interface PluginsApi {
    plugins: { load(id: string): Promise<unknown> };
}
