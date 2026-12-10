/*!
 * @geoleaf-plugins/studio — no temporary layer outlives the studio
 * © 2026 Mattieu Pottier — MIT License
 *
 * The preview adds layers to the HOST's map. Left behind, they would be drawn, listed by the
 * layer manager and searched like the host's own layers after the studio is gone — and a host
 * layer whose id the preview took over would be lost. This guard requires every temporary layer
 * removed when the studio closes and when the page goes away, and a host layer's id refused,
 * never overwritten.
 */
import "fake-indexeddb/auto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PREVIEW_PREFIX, showPreview } from "../adapters/preview.js";
import { buildPublicApi } from "../public-api.js";

/** The host map's layers, by id, as a fake core keeps them. */
let layers: Map<string, unknown>;

beforeEach(() => {
    layers = new Map();
    vi.stubGlobal("GeoLeaf", {
        Layers: {
            create: (def: { id: string }) => {
                layers.set(def.id, def);
                return Promise.resolve({ id: def.id });
            },
            hasLayer: (id: string) => layers.has(id),
        },
        GeoJSON: {
            setLayerStyle: (id: string) => layers.has(id),
            removeLayer: (id: string) => void layers.delete(id),
        },
    });
});

afterEach(async () => {
    await buildPublicApi().close();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

const previews = () => [...layers.keys()].filter((id) => id.startsWith(PREVIEW_PREFIX));

describe("the temporary layers of the preview", () => {
    it("are all removed when the studio closes", async () => {
        const api = buildPublicApi();
        await api.open();
        expect(await showPreview("a", "A", { features: [] }, {})).toBe("shown");
        expect(await showPreview("b", "B", { features: [] }, {})).toBe("shown");
        expect(previews()).toHaveLength(2);
        await api.close();
        expect(previews()).toEqual([]);
    });

    it("are all removed when the page goes away", async () => {
        await buildPublicApi().open();
        await showPreview("a", "A", { features: [] }, {});
        window.dispatchEvent(new Event("pagehide"));
        expect(previews()).toEqual([]);
    });

    it("never take over a host layer's id", async () => {
        const id = `${PREVIEW_PREFIX}sites`;
        layers.set(id, "the host's own layer");
        expect(await showPreview("sites", "Sites", { features: [] }, {})).toBe("taken");
        expect(layers.get(id)).toBe("the host's own layer");
        await buildPublicApi().open();
        await buildPublicApi().close();
        expect(layers.get(id)).toBe("the host's own layer");
    });
});
