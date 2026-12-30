/*!
 * @geoleaf-plugins/timeline — A map for the tests
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { vi } from "vitest";
import type { EngineLayer, EngineMap, EngineSource } from "../engine.js";

/** The engine as the plugin sees it, in memory: a render comes a moment after it is asked for. */
export class FakeMap implements EngineMap {
    readonly layers: EngineLayer[] = [];
    readonly sources = new Map<string, Record<string, unknown>>();
    /** Sources that never finish loading. */
    readonly stuck = new Set<string>();
    private readonly listeners = new Map<string, Set<(event: unknown) => void>>();
    readonly container = document.createElement("div");
    private isAsked = false;

    getContainer(): HTMLElement {
        return this.container;
    }

    getLayer(id: string) {
        const layer = this.layers.find((l) => l.id === id);
        return layer && { serialize: () => structuredClone(layer) };
    }

    getLayersOrder(): string[] {
        return this.layers.map((l) => l.id);
    }

    addLayer(layer: EngineLayer, beforeId?: string): void {
        if (this.getLayer(layer.id)) throw new Error(`Layer ${layer.id} is already there`);
        if (!this.sources.has(layer.source)) throw new Error(`No source ${layer.source}`);
        const at = beforeId === undefined ? this.layers.length : this.indexOf(beforeId);
        this.layers.splice(at, 0, structuredClone(layer));
    }

    private indexOf(id: string): number {
        const index = this.layers.findIndex((l) => l.id === id);
        if (index < 0) throw new Error(`No layer ${id}`);
        return index;
    }

    removeLayer(id: string): void {
        this.layers.splice(this.indexOf(id), 1);
    }

    /** Changes one property of a layer, as the engine's setters do. */
    set(id: string, part: "paint" | "layout", name: string, value: unknown): void {
        const index = this.indexOf(id);
        const layer = this.layers[index] as EngineLayer;
        const next = { ...layer[part], [name]: value };
        if (value === null) delete next[name];
        this.layers[index] = { ...layer, [part]: next };
    }

    setFilter(id: string, filter: unknown): void {
        const index = this.indexOf(id);
        this.layers[index] = { ...(this.layers[index] as EngineLayer), filter };
    }

    setLayoutProperty(id: string, name: string, value: unknown): void {
        this.set(id, "layout", name, value);
    }

    getPaintProperty(id: string, name: string): unknown {
        return this.layers[this.indexOf(id)]?.paint?.[name];
    }

    setPaintProperty(id: string, name: string, value: unknown): void {
        this.set(id, "paint", name, value);
    }

    getSource(id: string): EngineSource | undefined {
        const spec = this.sources.get(id);
        if (!spec) return undefined;
        const change = (part: Record<string, unknown>) =>
            this.sources.set(id, { ...this.sources.get(id), ...part });
        return {
            type: String(spec["type"]),
            serialize: () => ({ ...this.sources.get(id) }),
            ...(spec["type"] === "raster" && {
                setTiles: (tiles: string[]) => change({ tiles }),
            }),
            ...(spec["type"] === "image" && {
                updateImage: ({ url }: { url: string }) => change({ url }),
            }),
            ...(spec["type"] === "geojson" && { setData: (data: unknown) => change({ data }) }),
        };
    }

    addSource(id: string, source: Record<string, unknown>): void {
        if (this.sources.has(id)) throw new Error(`Source ${id} is already there`);
        this.sources.set(id, source);
    }

    removeSource(id: string): void {
        if (this.layers.some((l) => l.source === id)) throw new Error(`Source ${id} is in use`);
        this.sources.delete(id);
    }

    isSourceLoaded(id: string): boolean {
        return ![...this.stuck].some((name) => id.endsWith(name));
    }

    /** An event of the engine, such as an `error`. */
    fire(type: string, event: unknown): void {
        for (const listener of [...(this.listeners.get(type) ?? [])]) listener(event);
    }

    triggerRepaint(): void {
        if (this.isAsked) return;
        this.isAsked = true;
        setTimeout(() => {
            this.isAsked = false;
            this.fire("render", {});
        }, 1);
    }

    on(type: string, listener: (event: unknown) => void): void {
        const all = this.listeners.get(type) ?? new Set();
        this.listeners.set(type, all.add(listener));
    }

    off(type: string, listener: (event: unknown) => void): void {
        this.listeners.get(type)?.delete(listener);
    }
}

/** A layer on the fake map, as the core holds it. */
export interface FakeEntry {
    features?: GeoJSON.Feature[];
    isRaster?: boolean;
    isVectorTile?: boolean;
    rasterTemplate?: string[];
    subIds: string[];
    isOn: boolean;
}

/** The core and the engine under a profile, for the tests. */
export function fakeHost(profile: Record<string, unknown>, settings: Record<string, unknown> = {}) {
    const map = new FakeMap();
    const entries = new Map<string, FakeEntry>();
    const muted = new Map<string, boolean>();
    /** The layers kept out of the legend. */
    const unlisted = new Set<string>();
    const filters = new Map<string, unknown>();
    const warnings: string[] = [];
    let activeKey: string | null = null;
    const adapter = {
        getNativeMap: () => map,
        getLayerRegistry: () => ({
            getSubLayerIds: (id: string) => entries.get(id)?.subIds ?? [],
        }),
        setLayerFilter: (id: string, filter: unknown) => {
            filters.set(id, filter);
            for (const sub of entries.get(id)?.subIds ?? []) map.setFilter(sub, filter);
        },
        setLayerMuted: (id: string, isMuted: boolean) => {
            muted.set(id, isMuted);
            for (const sub of entries.get(id)?.subIds ?? []) {
                map.set(sub, "layout", "visibility", isMuted ? "none" : "visible");
            }
        },
        declareOwnedStyleIds: vi.fn(),
    };
    const updateLayerData = vi.fn((id: string, { features }: GeoJSON.FeatureCollection) => {
        const entry = entries.get(id);
        if (entry) entry.features = features;
        document.dispatchEvent(
            new CustomEvent("geoleaf:layer:updated", { detail: { layerId: id } })
        );
    });
    const core = {
        Core: { getMap: () => adapter },
        Config: {
            get: (path: string, fallback: unknown) =>
                path === "modules.timeline" ? settings : fallback,
            getActiveProfile: () => profile,
        },
        GeoJSON: { getLayerById: (id: string) => entries.get(id) ?? null, updateLayerData },
        Legend: {
            setLayerMuted: (id: string, isMuted: boolean) => {
                if (isMuted) unlisted.add(id);
                else unlisted.delete(id);
            },
        },
        Layers: { isEnabled: (id: string) => entries.get(id)?.isOn === true },
        Baselayers: {
            getActiveKey: () => activeKey,
            setBaseLayer: vi.fn((key: string) => {
                activeKey = key;
            }),
            resolveSource: (key: string) =>
                Promise.resolve({ type: "raster", tiles: [`https://tiles.test/${key}/{time}`] }),
        },
        Log: {
            warn: (line: string) => warnings.push(line),
            info: () => undefined,
            debug: () => undefined,
            error: () => undefined,
        },
        I18n: { getActiveLang: () => "fr", getLabel: (key: string) => key },
    };
    vi.stubGlobal("GeoLeaf", core);

    /** Puts a layer of features on the map. */
    const addFeatures = (id: string, features: GeoJSON.Feature[], paint = {}): void => {
        const sub = `gl-${id}-fill`;
        map.addSource(`gl-src-${id}`, {
            type: "geojson",
            data: { type: "FeatureCollection", features },
        });
        map.addLayer({ id: sub, type: "fill", source: `gl-src-${id}`, paint });
        entries.set(id, { features, subIds: [sub], isOn: true });
    };

    /** Puts a layer of images on the map. */
    const addImages = (id: string, tiles: string[]): void => {
        const sub = `gl-${id}-raster`;
        map.addSource(`gl-src-${id}`, { type: "raster", tiles });
        map.addLayer({
            id: sub,
            type: "raster",
            source: `gl-src-${id}`,
            layout: muted.get(id) ? { visibility: "none" } : {},
        });
        entries.set(id, {
            features: [],
            isRaster: true,
            rasterTemplate: tiles,
            subIds: [sub],
            isOn: true,
        });
    };

    /** Draws a basemap of images. */
    const showBasemap = (key: string): void => {
        activeKey = key;
        map.addSource("__geoleaf_basemap__", {
            type: "raster",
            tiles: [`https://tiles.test/${key}`],
        });
        map.addLayer({
            id: "__geoleaf_basemap_layer__",
            type: "raster",
            source: "__geoleaf_basemap__",
        });
    };

    return {
        map,
        core,
        entries,
        muted,
        unlisted,
        filters,
        warnings,
        updateLayerData,
        addFeatures,
        addImages,
        showBasemap,
    };
}

/** A feature without a shape. */
export function feature(properties: Record<string, unknown>): GeoJSON.Feature {
    return { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties };
}
