/*!
 * @geoleaf-plugins/studio — the preview: the adapter's refusals, and the actions' bookkeeping
 * © 2026 Mattieu Pottier — MIT License
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    clearPreviews,
    framePreview,
    hidePreview,
    previewShown,
    showPreview,
} from "../adapters/preview.js";
import { createPreviewActions } from "../app/preview-actions.js";
import {
    addLayer,
    addModule,
    addStyle,
    createEmptyDraft,
    type DataAsset,
    fileWithValue,
    type JsonObject,
    type JsonValue,
    type ProfileDraft,
    summarize,
} from "@geoleaf/profile-kit";
import type { Notice } from "../services/import.js";
import { createMemoryAssetStore } from "../services/persistence.js";

afterEach(() => {
    clearPreviews();
    vi.unstubAllGlobals();
});

const COLLECTION: JsonObject = {
    type: "FeatureCollection",
    features: [
        { type: "Feature", geometry: { type: "Point", coordinates: [1, 2] }, properties: {} },
    ],
};

/** A fake host map; each member can be left out. */
function fakeHost(over: { create?: unknown; setLayerStyle?: unknown; join?: unknown } = {}) {
    const layers = new Map<string, unknown>();
    const styles: Array<[string, Record<string, unknown>]> = [];
    vi.stubGlobal("GeoLeaf", {
        ...(over.join ? { Join: over.join } : {}),
        Layers: {
            create:
                over.create ??
                ((def: { id: string }) => {
                    layers.set(def.id, def);
                    return Promise.resolve({ id: def.id });
                }),
            hasLayer: (id: string) => layers.has(id),
        },
        GeoJSON: {
            setLayerStyle:
                over.setLayerStyle ??
                ((id: string, style: Record<string, unknown>) => {
                    styles.push([id, style]);
                    return layers.has(id);
                }),
            removeLayer: (id: string) => void layers.delete(id),
        },
    });
    return { layers, styles };
}

describe("the preview adapter — beside the studio", () => {
    const rect = (left: number, top: number, right: number, bottom: number) =>
        ({ left, top, right, bottom, width: right - left, height: bottom - top }) as DOMRect;

    /** A map of a size, the studio over it, and the padding a framing asks for. */
    function framed(
        map: [number, number],
        cover: [number, number, number, number],
        ...floating: Element[]
    ) {
        const container = document.createElement("div");
        container.getBoundingClientRect = () => rect(0, 0, map[0], map[1]);
        const dialog = document.createElement("div");
        dialog.className = "gl-studio";
        dialog.getBoundingClientRect = () => rect(...cover);
        document.body.replaceChildren(dialog, ...floating);
        const fitBounds = vi.fn();
        const native = { getContainer: () => container };
        vi.stubGlobal("GeoLeaf", {
            Core: { getMap: () => ({ fitBounds, getNativeMap: () => native }) },
        });
        framePreview([1, 2, 3, 4]);
        document.body.replaceChildren();
        return (fitBounds.mock.calls[0]?.[1] as { padding: unknown }).padding;
    }

    it("frames the data beside a pane docked on the left", () => {
        expect(framed([1440, 900], [0, 0, 760, 900])).toEqual({
            top: 40,
            right: 40,
            bottom: 40,
            left: 800,
        });
    });

    it("frames it above a sheet at the bottom of a phone", () => {
        expect(framed([360, 800], [0, 360, 360, 800])).toEqual({
            top: 40,
            right: 40,
            bottom: 480,
            left: 40,
        });
    });

    it("on a phone, frames it under the address field that floats over the map", () => {
        const field = document.createElement("div");
        field.className = "gl-shell__map-fields";
        field.getBoundingClientRect = () => rect(10, 10, 350, 60);
        field.getClientRects = () => [field.getBoundingClientRect()] as unknown as DOMRectList;
        expect(framed([360, 800], [0, 360, 360, 800], field)).toEqual({
            top: 100,
            right: 40,
            bottom: 480,
            left: 40,
        });
    });

    it("on a phone, leaves the map in sight while a preview is on it, and no longer", async () => {
        const sizes: string[] = [];
        fakeHost();
        const page = globalThis as unknown as { GeoLeaf: Record<string, unknown> };
        page.GeoLeaf.UI = { setPaneSize: (size: string) => (sizes.push(size), true) };
        await showPreview("a", "A", COLLECTION, {});
        await showPreview("b", "B", COLLECTION, {});
        expect(sizes).toEqual(["half"]);
        hidePreview("a");
        hidePreview("b");
        expect(sizes).toEqual(["half", "full"]);
    });
});

describe("the preview adapter", () => {
    it("says the host cannot preview when a member is missing", async () => {
        vi.stubGlobal("GeoLeaf", { Layers: {} });
        expect(await showPreview("a", "A", COLLECTION, {})).toBe("unavailable");
        vi.stubGlobal("GeoLeaf", undefined);
        expect(await showPreview("a", "A", COLLECTION, {})).toBe("unavailable");
    });

    it("says it failed when the map creates nothing, or refuses the style", async () => {
        fakeHost({ create: () => Promise.resolve(null) });
        expect(await showPreview("a", "A", COLLECTION, {})).toBe("failed");
        fakeHost({ setLayerStyle: () => false });
        expect(await showPreview("b", "B", COLLECTION, {})).toBe("failed");
    });

    it("restyles the preview it shows, and removes no other", async () => {
        const { layers, styles } = fakeHost();
        hidePreview("a");
        await showPreview("a", "A", COLLECTION, {});
        const created = layers.get("studio-preview-a");
        expect(await showPreview("a", "A", COLLECTION, { x: 1 })).toBe("shown");
        expect(styles.at(-1)).toEqual(["studio-preview-a", { x: 1 }]);
        expect(layers.get("studio-preview-a")).toBe(created);
        expect(previewShown("a")).toBe(true);
        hidePreview("a");
        expect(layers.size).toBe(0);
        expect(previewShown("a")).toBe(false);
    });

    it("creates the preview again when its clustering changed", async () => {
        const { layers } = fakeHost();
        await showPreview("a", "A", COLLECTION, {}, { enabled: true });
        const created = layers.get("studio-preview-a");
        expect(created).toMatchObject({ clustering: { enabled: true } });
        await showPreview("a", "A", COLLECTION, {}, { enabled: true, maxClusterRadius: 30 });
        expect(layers.get("studio-preview-a")).not.toBe(created);
        expect(layers.get("studio-preview-a")).toMatchObject({
            clustering: { maxClusterRadius: 30 },
        });
    });

    it("leaves no layer behind when the studio closes while one is being created", async () => {
        let finish = () => {};
        const layers = fakeHost({
            create: (def: { id: string }) =>
                new Promise((resolve) => {
                    finish = () => {
                        layers.set(def.id, def);
                        resolve({ id: def.id });
                    };
                }),
        }).layers;
        const pending = showPreview("a", "A", COLLECTION, {});
        clearPreviews();
        finish();
        expect(await pending).toBe("failed");
        expect(layers.size).toBe(0);
    });

    it("frames an extent on the host map, and does nothing without one", () => {
        const fitBounds = vi.fn();
        vi.stubGlobal("GeoLeaf", { Core: { getMap: () => ({ fitBounds }) } });
        framePreview([1, 2, 3, 4]);
        expect(fitBounds.mock.calls[0]?.[0]).toEqual({ west: 1, south: 2, east: 3, north: 4 });
        vi.stubGlobal("GeoLeaf", { Core: { getMap: () => null } });
        expect(() => framePreview([1, 2, 3, 4])).not.toThrow();
    });

    it("lifts the host's navigation bound for data outside it, and gives it back", async () => {
        const host = fakeHost();
        const bound = [
            [-75, -55],
            [-53, -21],
        ];
        let current: number[][] | null = bound;
        const native = {
            getMaxBounds: () => (current ? { toArray: () => current! } : null),
            setMaxBounds: vi.fn((next: number[][] | null) => void (current = next)),
        };
        const fitBounds = vi.fn();
        vi.stubGlobal("GeoLeaf", {
            ...(globalThis as unknown as { GeoLeaf: object }).GeoLeaf,
            Core: { getMap: () => ({ fitBounds, getNativeMap: () => native }) },
        });
        // Inside the bound: nothing lifted.
        expect(framePreview([-60, -40, -58, -38])).toBe(false);
        expect(native.setMaxBounds).not.toHaveBeenCalled();
        // Outside: lifted while shown, given back when the last preview goes.
        await showPreview("a", "A", { features: [] }, {});
        expect(framePreview([2, 48, 3, 49])).toBe(true);
        expect(current).toBeNull();
        expect(fitBounds).toHaveBeenCalledTimes(2);
        hidePreview("a");
        expect(current).toEqual(bound);
        expect(host.layers.size).toBe(0);
        // Closing gives it back too.
        await showPreview("a", "A", { features: [] }, {});
        expect(framePreview([2, 48, 3, 49])).toBe(true);
        clearPreviews();
        expect(current).toEqual(bound);
    });
});

describe("the preview actions", () => {
    const STYLE = "layers/sites/styles/default.json";
    const KEY = "c".repeat(64);

    async function setup(withData = true) {
        let draft: ProfileDraft = addLayer("sites").apply(createEmptyDraft("demo"));
        if (withData) {
            const asset: DataAsset = {
                path: "layers/sites/data/sites.geojson",
                key: KEY,
                size: 10,
                mediaType: "application/geo+json",
                summary: summarize(COLLECTION),
            };
            draft = { ...draft, assets: new Map([[asset.path, asset]]) };
        }
        const bytes = createMemoryAssetStore();
        await bytes.put(KEY, new Blob([JSON.stringify(COLLECTION)]));
        const reports: Array<[string, readonly Notice[]]> = [];
        const actions = createPreviewActions({
            draft: () => draft,
            bytes,
            report: (route, notices) => void reports.push([route.join("/"), notices]),
        });
        return {
            actions,
            reports,
            setDraft: (next: ProfileDraft) => (draft = next),
            draft: () => draft,
        };
    }

    it("says why when the host refuses, and keeps nothing shown", async () => {
        const host = fakeHost();
        host.layers.set("studio-preview-sites", "the host's own");
        const { actions, reports } = await setup();
        await actions.toggle(STYLE);
        expect(reports.at(-1)).toEqual([`preview/${STYLE}`, [{ key: "studio.preview.taken" }]]);
        expect(actions.active()).toBeNull();
    });

    it("says it failed when reading the data throws", async () => {
        fakeHost({
            setLayerStyle: () => {
                throw new Error("engine");
            },
        });
        const { actions, reports } = await setup();
        await actions.toggle(STYLE);
        expect(reports.at(-1)?.[1]).toEqual([{ key: "studio.preview.failed" }]);
    });

    it("says nothing is drawn for a file that is not a style", async () => {
        fakeHost();
        const { actions, reports } = await setup();
        await actions.toggle("layers/sites/sites_config.json");
        expect(reports.at(-1)?.[1]).toEqual([{ key: "studio.preview.noData" }]);
    });

    it("moves to another style, and takes the preview away when its style is removed", async () => {
        const { layers } = fakeHost();
        const ctx = await setup();
        ctx.setDraft(addStyle("sites", "night").apply(ctx.draft()));
        await ctx.actions.toggle(STYLE);
        await ctx.actions.toggle("layers/sites/styles/night.json");
        expect(ctx.actions.active()).toBe("layers/sites/styles/night.json");
        expect(layers.has("studio-preview-sites")).toBe(true);
        const files = new Map(ctx.draft().files);
        files.delete("layers/sites/styles/night.json");
        ctx.setDraft({ ...ctx.draft(), files });
        ctx.actions.sync();
        expect(ctx.actions.active()).toBeNull();
        expect(layers.has("studio-preview-sites")).toBe(false);
    });

    it("draws the clusters of the draft, and follows them", async () => {
        const { layers } = fakeHost();
        const ctx = await setup();
        ctx.setDraft(addModule("cluster").apply(ctx.draft()));
        const set = (path: string, pointer: string, value: JsonValue) => {
            const file = fileWithValue(ctx.draft().files.get(path)!, pointer, value);
            ctx.setDraft({ ...ctx.draft(), files: new Map([...ctx.draft().files, [path, file]]) });
        };
        const drawn = () => layers.get("studio-preview-sites");
        set("config/plugins/cluster.json", "/style", { weight: 9 });
        set("layers/sites/sites_config.json", "/clustering", { enabled: true });
        await ctx.actions.toggle(STYLE);
        expect(drawn()).toMatchObject({ clustering: { enabled: true, style: { weight: 9 } } });

        set("layers/sites/sites_config.json", "/clustering/style", { weight: 4 });
        ctx.actions.sync();
        await vi.waitFor(() =>
            expect(drawn()).toMatchObject({ clustering: { style: { weight: 4, blur: 0 } } })
        );

        // Closing removes the layer without telling the actions: a late change draws nothing.
        clearPreviews();
        ctx.actions.sync();
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(layers.size).toBe(0);
    });

    it("draws no class rule where the host has no join capability", async () => {
        const { styles } = fakeHost();
        const ctx = await setup();
        const classes = {
            field: "rate",
            method: "equal",
            count: 2,
            colors: ["#ffffff", "#000000"],
        };
        const file = fileWithValue(ctx.draft().files.get(STYLE)!, "/classes", classes);
        ctx.setDraft({ ...ctx.draft(), files: new Map([...ctx.draft().files, [STYLE, file]]) });
        await ctx.actions.toggle(STYLE);
        expect(styles.at(-1)?.[1]["styleRules"]).toEqual([]);
        ctx.actions.reset();
        expect(ctx.actions.active()).toBeNull();
    });
});
