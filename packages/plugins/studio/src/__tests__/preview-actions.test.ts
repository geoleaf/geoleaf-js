/*!
 * @geoleaf-plugins/studio — the preview: the adapter's refusals, and the actions' bookkeeping
 * © 2026 Mattieu Pottier — MIT License
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    clearPreviews,
    framePreview,
    hidePreview,
    restylePreview,
    showPreview,
} from "../adapters/preview.js";
import { createPreviewActions } from "../app/preview-actions.js";
import type { DataAsset } from "../domain/assets.js";
import { fileWithValue } from "../domain/commands/override.js";
import { addLayer } from "../domain/commands/structure.js";
import { addStyle } from "../domain/commands/style-set.js";
import { createEmptyDraft, type ProfileDraft } from "../domain/draft.js";
import { summarize } from "../domain/inspect.js";
import type { JsonObject } from "../domain/json.js";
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

    it("restyles and removes only a preview it shows", async () => {
        const { layers, styles } = fakeHost();
        expect(restylePreview("a", {})).toBe(false);
        hidePreview("a");
        await showPreview("a", "A", COLLECTION, {});
        expect(await showPreview("a", "A", COLLECTION, { x: 1 })).toBe("shown");
        expect(restylePreview("a", { x: 2 })).toBe(true);
        expect(styles.at(-1)).toEqual(["studio-preview-a", { x: 2 }]);
        hidePreview("a");
        expect(layers.size).toBe(0);
        expect(restylePreview("a", {})).toBe(false);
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
