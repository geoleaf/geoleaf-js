/*!
 * @geoleaf/host-runtime — typed access to the global `GeoLeaf` namespace
 * © 2026 Mattieu Pottier — MIT License
 *
 * Plugins reach the host application through the global `GeoLeaf` namespace assembled
 * at boot by `@geoleaf/core`. Historically each plugin did `const _g = globalThis as any`
 * (reintroducing `any`) and re-declared its own partial namespace shape, which drifted.
 * This module provides ONE typed accessor + ONE shared shape so plugins stop casting.
 * https://geoleaf.dev
 */

/**
 * Options accepted by `GeoLeaf.plugins.register`, per Plugin Contract v1.
 *
 * Consolidated at PLUGINS S1 from the seven private `GeoLeafPluginAPI` interfaces that
 * each `entry.ts` re-declared. They had already drifted: two omitted `requires`, two
 * omitted `isLoaded`, and five still carried the `type` field the contract dropped.
 *
 * The tail stays open — `registerLayerLoader` and friends are plugin-registry
 * extensions that only some consumers narrow.
 */
export interface PluginRegisterOptions {
    /** Plugin version, normally the build-time injected `__GEOLEAF_VERSION__`. */
    version?: string;
    /** Plugin ids that must already be loaded. */
    requires?: string[];
    /** Plugin ids used when present, tolerated when absent. */
    optional?: string[];
    /** Human-readable name for diagnostics. */
    label?: string;
    /** Returns false when the plugin is loaded but not operational. */
    healthCheck?: () => boolean;
    [key: string]: unknown;
}

/**
 * A map adapter as plugins reach it through `GeoLeaf.Core.getMap()` — the members they call.
 *
 * Mirrors the core's `IMapAdapter` loosely, like the rest of this file: optional members and a
 * permissive tail, since an older core may lack a member and a plugin must degrade, not throw.
 */
export interface HostMapAdapter {
    /** The engine map behind the adapter. */
    getNativeMap?(): unknown;
    /**
     * Declares engine layers and sources placed outside the adapter, so a basemap switch
     * replacing the style carries them (core ≥ 3.10.0). `null` withdraws.
     */
    declareOwnedStyleIds?(owner: string, ids: HostDeclaredStyleIds | null): void;
    /**
     * Re-ranks a GeoJSON layer in place (core ≥ 3.15.0). `false` means nothing moved and the
     * caller rebuilds the layer at the rank it wants; an older core has no such member, so
     * call it as `adapter.setLayerZIndex?.(id, zIndex) === true`.
     */
    setLayerZIndex?(id: string, zIndex: number): boolean;
    /**
     * Enters exclusive mode (core ≥ 3.17.0): the core opens no popup on click and leaves the
     * cursor alone until {@link HostMapAdapter.exitExclusiveMode}. `cursor` is painted on the
     * canvas when given. No token: the last entry wins, any exit releases.
     */
    enterExclusiveMode?(cursor?: string): void;
    /** Exits exclusive mode, restoring a cursor the entry painted (core ≥ 3.17.0). */
    exitExclusiveMode?(): void;
    /** Whether a tool holds exclusive mode (core ≥ 3.17.0). */
    isExclusiveMode?(): boolean;
    [key: string]: unknown;
}

/**
 * Engine ids a plugin placed on the map itself, as {@link HostMapAdapter.declareOwnedStyleIds}
 * takes them.
 */
export interface HostDeclaredStyleIds {
    /** Layer ids; they keep their order in the live style. */
    readonly layerIds?: readonly string[];
    /** Source ids carried with them. */
    readonly sourceIds?: readonly string[];
}

/**
 * Structural shape of the global `GeoLeaf` namespace, as consumed by plugins.
 *
 * All members are optional (the namespace is assembled incrementally at boot and
 * varies by bundle) and every member tolerates extra keys. Cross-plugin façades
 * (`Measure`, `Print`, `Editor`, …) live in the `[key: string]: unknown`
 * tail and are narrowed locally by their consumers.
 *
 * @remarks The client-side subset plugins use of the core's own description,
 * `GeoLeafGlobal` (`packages/core/src/global.d.ts`). Nothing links the two in this file — it
 * may not import from the core, not even a type — so two instruments hold them together from
 * outside: `scripts/verify-host-contract-sync.cjs` for the NAMES of the namespace members, and
 * a compile-time witness in the core's consumer fixture (`extension-contract.ts`) for the
 * SHAPE of every member named under them. A member declared here as a bag
 * (`Record<string, unknown>`) or with `(...args: unknown[])` is compared to nothing.
 */
export interface GeoLeafHost {
    /** Configuration façade (`GeoLeaf.Config`). */
    Config?: {
        get(key: string, def?: unknown): unknown;
        getAll?(): Record<string, unknown>;
        getActiveProfile?(): unknown;
        [key: string]: unknown;
    };
    /** Core map façade (`GeoLeaf.Core`). */
    Core?: {
        /** A map's adapter by id; without one, the first active map's. */
        getMap?(mapId?: string): HostMapAdapter | null | undefined;
        /** Ids of every active map (core ≥ 3.0). */
        listMaps?(): string[];
        [key: string]: unknown;
    };
    /** Plugin registry / lifecycle façade (`GeoLeaf.plugins`). */
    plugins?: {
        /**
         * Registers a plugin against Plugin Contract v1.
         *
         * ⚠️ There is no `type` option, and no classification of any kind: every
         * plugin registers through the same shape. A `type` field existed until
         * 19/07/2026 and was removed from the contract by ARCHI S2 (RFC-002, spec
         * 1.3.0 → 1.4.0); nothing read it. Do not reintroduce one.
         */
        register?(name: string, opts: PluginRegisterOptions): void;
        isLoaded?(name: string): boolean;
        /**
         * Registers a per-layer loader so the core profile loader can serve
         * `"plugin": "<id>"` layers declared in a profile, with no imperative code. The loader
         * answers with the features it read (`{ data }`, which the core loads as a layer of
         * its own) or with the id of a layer it drew by itself.
         * Core side: `kernel/api/plugin-registry.ts`.
         */
        registerLayerLoader?(
            pluginId: string,
            loader: (def: Record<string, unknown>) => Promise<string | { data: unknown }>
        ): void;
        [key: string]: unknown;
    };
    /** Legacy registration entry point (`GeoLeaf.registry`). */
    // `isInitialized` is named rather than left to the trailing `[key: string]: unknown`, because
    // a plugin has a real decision to make with it: declaring a menu entry is honoured before
    // `boot()` and inert after it, and nothing else in the page tells the two paths apart. Under
    // the tail it typed as `unknown`, so calling it was a TS2349 — the seam described a member
    // that could be read and not used.
    registry?: {
        register?(...args: unknown[]): unknown;
        isInitialized?(): boolean;
        [key: string]: unknown;
    };
    /** Internationalization façade (`GeoLeaf.I18n`). */
    I18n?: {
        registerDict?(...args: unknown[]): unknown;
        registerLang?(
            name: string,
            langs: import("./i18n-seam.js").LangLoaders,
            sharedWords?: Readonly<Record<string, string>>
        ): Promise<void>;
        loadLang?(): Promise<boolean>;
        getLabel?(key: string, fallback?: string): string;
        t?(key: string, ...args: unknown[]): string;
        [key: string]: unknown;
    };
    /** UI façade (`GeoLeaf.UI`) — notifications, controls, flags. */
    UI?: Record<string, unknown>;
    /** Offline storage façade (`GeoLeaf.Storage`). */
    Storage?: { DB?: Record<string, unknown>; [key: string]: unknown };
    /** Security helpers façade (`GeoLeaf.Security`). */
    Security?: {
        escapeHtml?(s: unknown): string;
        [key: string]: unknown;
    };
    /** Legend façade (`GeoLeaf.Legend`). */
    Legend?: Record<string, unknown>;

    // ── Public API review — the 6 members plugins call the most ─────────────────────────
    //
    // They all fell into the `[key: string]: unknown` tail below, so
    // `GeoLeaf.GeoJSON.getLayerById(id)` returned `unknown` at every
    // consumer. The public-API audit measured the gap: `GeoJSON` is the
    // host's MOST called member (87 calls across the plugins) and was not in
    // the contract, while `POI`, long dissolved, still sat there — since
    // removed. The drift was by construction (host-runtime must import
    // nothing from the core), and nothing watched it; that is now
    // `scripts/verify-host-contract-sync.cjs`.
    //
    // Purely ADDITIVE additions: the tail already absorbed them, no consumer
    // breaks. The signatures are collected from the real calls, not guessed;
    // each member keeps its own tail so uncollected methods stay reachable.

    /**
     * GeoJSON layer façade (`GeoLeaf.GeoJSON`) — the host's most called member.
     *
     * ⚠️ Distinct from `Layers`: this one is the GeoJSON subsystem's historic
     * facade, `Layers` is the per-layer data seam (`LayerDataApi`).
     */
    GeoJSON?: {
        getLayerById?(id: string): unknown;
        getAllLayers?(): unknown;
        getLayerData?(id: string): unknown;
        /** Removes a layer from the map and the layer store; an unknown id does nothing. */
        removeLayer?(layerId: string): void;
        /**
         * Restyles a layer in place. Takes a FLAT style — paint keys at the root, `styleRules`
         * alongside — not a style document, and does not resolve a `classes` block. `false`
         * when the layer is unknown or no map adapter can apply the style.
         */
        setLayerStyle?(layerId: string, style: Record<string, unknown>): boolean;
        // `addData` was named here and the façade never carried it: the core withdrew it
        // from its own declaration on 09/08/2026, this copy kept it. A contract member for a
        // thing the runtime does not mount — writing data goes through `Layers.setData`.
        [key: string]: unknown;
    };

    /** Shared utilities façade (`GeoLeaf.Utils`). */
    Utils?: {
        createElement?(
            tag: string,
            props: Record<string, unknown>,
            ...children: unknown[]
        ): HTMLElement;
        applyCssText?(el: HTMLElement, css: string): void;
        // Returns the URL resolved, or `null` when its protocol is refused — NOT a boolean,
        // which is what this line declared until the compiler compared the two contracts.
        validateUrl?(url: string | null | undefined, allowedProtocols?: string[]): string | null;
        getDistance?(...args: unknown[]): number;
        Formatters?: Record<string, unknown>;
        DOMSecurity?: Record<string, unknown>;
        events?: Record<string, unknown>;
        [key: string]: unknown;
    };

    /** Logger façade (`GeoLeaf.Log`). */
    Log?: {
        error?(...args: unknown[]): void;
        warn?(...args: unknown[]): void;
        info?(...args: unknown[]): void;
        debug?(...args: unknown[]): void;
        [key: string]: unknown;
    };

    /**
     * Offline sync-handler registry (`GeoLeaf.Sync`) — a public API of fact: it is how a
     * data plugin pushes its offline sync handler into the core (`editor` calls
     * `GeoLeaf.Sync.registerHandler("poi", …)` in its own `entry.ts`).
     *
     * `handler` stays `unknown` here rather than mirroring the core's `SyncHandler`:
     * copying that shape is what this file must stop doing. Consumers narrow.
     */
    Sync?: {
        registerHandler?(id: string, handler: unknown): void;
        getHandler?(id: string): unknown;
        /** Whether the host lets the page send something to this address (core ≥ 3.33.0). */
        isWriteOriginAllowed?(address: string): boolean;
        [key: string]: unknown;
    };

    /** Toast/notification façade (`GeoLeaf.Notifications`). */
    Notifications?: {
        show?(message: string, typeOrOptions?: unknown, duration?: number): unknown;
        [key: string]: unknown;
    };

    /** Per-layer data seam (`GeoLeaf.Layers`) — the core's `LayerDataApi`. */
    Layers?: {
        getFeatures?(layerId: string): unknown[];
        getFeatureById?(layerId: string, id: string | number): unknown;
        getFeatureCount?(layerId: string): number;
        listLayerIds?(): string[];
        hasLayer?(layerId: string): boolean;
        /**
         * Finds features by reference in the `searchable` layers the map holds. The results
         * are the core's `FeatureMatch` — kept `unknown[]` here, which imports nothing of the
         * core: the caller narrows with the type the core publishes.
         */
        search?(query: string, opts?: { limit?: number; layerIds?: readonly string[] }): unknown[];
        /** The same in every map of the profile; absent from a core older than 4.3.0. */
        searchAll?(
            query: string,
            opts?: { limit?: number; layerIds?: readonly string[] }
        ): Promise<unknown[]>;
        /** Frames one feature and selects it; `false` when the layer does not hold it. */
        focus?(layerId: string, id: string | number, opts?: { zoom?: number }): boolean;
        /** Upserts features into the layer's store, by id — store AND source. */
        mergeFeatures?(layerId: string, features: readonly unknown[]): void;
        /** Removes one feature from the layer's store AND source; `true` when one went. */
        removeFeature?(layerId: string, id: string | number): boolean;
        /**
         * Hides the listed features from the map, without touching the store or the filter;
         * `null` shows them again. Absent from a core older than 3.12.0 — callers test for it.
         */
        hideFeatures?(layerId: string, ids: readonly (string | number)[] | null): void;
        [key: string]: unknown;
    };

    /**
     * Long tail — plugin façades (`Measure`, `Print`, `Editor`, …) and
     * other boot-assembled members, not (yet) precisely typed. Consumers narrow.
     */
    [key: string]: unknown;
}

/** Minimal carrier used to read/write `GeoLeaf` off `globalThis` / `window`. */
type HostCarrier = { GeoLeaf?: GeoLeafHost };

/**
 * Returns the global `GeoLeaf` namespace, or `undefined` before boot completes.
 *
 * Typed replacement for the `const _g = globalThis as any` accessor blocks
 * scattered across plugins. Mirrors `@geoleaf/core`'s internal `getGeoLeaf`
 * (`packages/core/src/utils/general/geoleaf-global.ts`) — a pair now PINNED in
 * `scripts/verify-seam-drift.cjs` under `host-global (core ↔ host-runtime)`, because
 * `verify-plugin-shared-fork` exempts both sides and confronted neither.
 *
 * ⚠️ This path used to announce `packages/core/src/modules/utils/general/…`
 * — `src/modules/` has since been deleted. A wrong path in a comment turns no
 * gate red; this one pointed at the very file this module copies.
 */
export function getGeoLeaf(): GeoLeafHost | undefined {
    if (typeof globalThis !== "undefined") {
        const g = (globalThis as HostCarrier).GeoLeaf;
        if (g) return g;
    }
    if (typeof window !== "undefined") {
        const w = (window as unknown as HostCarrier).GeoLeaf;
        if (w) return w;
    }
    return undefined;
}

/**
 * Returns the global `GeoLeaf` namespace, creating an empty one if absent.
 * Use when a plugin must assign its façade onto the namespace (e.g. `GeoLeaf.Measure = …`).
 */
export function ensureGeoLeaf(): GeoLeafHost {
    const carrier: HostCarrier =
        typeof globalThis !== "undefined"
            ? (globalThis as HostCarrier)
            : typeof window !== "undefined"
              ? (window as unknown as HostCarrier)
              : // No assertion: the destination is already declared
                // `HostCarrier`, so the empty literal contextualises there.
                // The assertion typed nothing more.
                {};
    carrier.GeoLeaf = carrier.GeoLeaf ?? {};
    return carrier.GeoLeaf;
}

/**
 * Reads a core configuration value through `GeoLeaf.Config.get`, returning
 * `fallback` when the namespace or `Config` is not (yet) available.
 *
 * Consolidates the `coreConfigGet` helper previously duplicated in each plugin's
 * `src/utils/core-config.ts` — no plugin carries that file any more. The
 * core's copy lives in `src/capabilities/offline/config-seam.ts`, pinned with
 * this file in the `host-global` seam.
 *
 * A key the profile sets to `null` reads as ABSENT: the fallback is returned, exactly as
 * for a missing key. `Config.get` itself only substitutes its default for `undefined`, so
 * a `null` used to come through typed `T` — and a caller reading a property of it threw.
 * Without a fallback the result is `T | undefined`, never `null`.
 *
 * @typeParam T - Expected value type (caller-asserted; the namespace is untyped).
 * @param key - Dotted config path (e.g. `"data.activeProfile"`).
 * @param fallback - Returned when the namespace, `Config` or the value is absent or `null`.
 * @returns The config value, or `fallback` when it is absent or `null`.
 */
export function coreConfigGet<T = unknown>(key: string, fallback: T): T;
export function coreConfigGet<T = unknown>(key: string): T | undefined;
export function coreConfigGet<T = unknown>(key: string, fallback?: T): T | undefined {
    const cfg = getGeoLeaf()?.Config;
    if (cfg && typeof cfg.get === "function") {
        const value = cfg.get(key, fallback);
        return value == null ? fallback : (value as T);
    }
    return fallback;
}
