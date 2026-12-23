/**
 * Unit tests — the restore of offline entities follows a layer loaded AFTER the boot.
 *
 * The restore ran at boot only, over the layers the starting theme had loaded. An entity
 * captured on a layer of another theme stayed in the store and was never drawn again: its
 * layer was "deferred" by both boot passes, and nothing replayed them when it loaded.
 *
 * 🛑 `geoleaf:layer:added` is announced while the layer is BUILT, before the loader records it
 * in the layer store: the cases below make the layer present only AFTER the announcement.
 */

import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { registerPoiRestore } from "../../../src/capabilities/offline/poi-restore/poi-restore-boot.js";

type Feature = GeoJSON.Feature;

/** A fake layer seam with a per-layer store, deduping by id as the real one does. */
function makeLayers() {
    const present = new Set<string>();
    const store = new Map<string, Map<string, Feature>>();
    const merges: string[] = [];
    return {
        present,
        store,
        merges,
        hasLayer: (id: string) => present.has(id),
        mergeFeatures: (layerId: string, feats: readonly Feature[]) => {
            merges.push(layerId);
            const held = store.get(layerId) ?? new Map<string, Feature>();
            store.set(layerId, held);
            for (const f of feats) held.set(String(f.id), f);
        },
        removeFeature: () => false,
    };
}

const entry = (layerId: string, localId: string, state = "pending") => ({
    kind: "create",
    layerId,
    localId,
    state,
    createdAt: 1,
});

const point = (name: string): Feature => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [1, 2] },
    properties: { name },
});

const added = (layerId: string): void => {
    document.dispatchEvent(new CustomEvent("geoleaf:layer:added", { detail: { layerId } }));
};

describe("restore of offline entities on a layer loaded after the boot", () => {
    let layers: ReturnType<typeof makeLayers>;
    let reads: number;
    let entries: ReturnType<typeof entry>[];
    let detach: () => void;

    beforeEach(() => {
        vi.useFakeTimers();
        layers = makeLayers();
        reads = 0;
        entries = [entry("sites", "loc:1"), entry("refuges", "loc:2")];
        detach = registerPoiRestore({
            getEntries: async () => {
                reads++;
                return entries;
            },
            readFeature: async (_layerId, localId) => ({ feature: point(localId) }),
            layers,
        });
    });

    afterEach(() => {
        detach();
        vi.useRealTimers();
    });

    test("🛑 an entity deferred at boot is drawn when its layer loads", async () => {
        document.dispatchEvent(new CustomEvent("geoleaf:layers:initial-loaded"));
        await vi.advanceTimersByTimeAsync(0);
        expect(layers.merges).toEqual([]); // premise: neither layer is loaded

        added("sites");
        // The loader records the layer a little after the announcement.
        await vi.advanceTimersByTimeAsync(60);
        layers.present.add("sites");
        await vi.advanceTimersByTimeAsync(5000);

        expect(layers.merges).toEqual(["sites"]);
        expect([...(layers.store.get("sites")?.keys() ?? [])]).toEqual(["loc:1"]);
        expect(layers.store.has("refuges")).toBe(false);
    });

    test("🛑 one pass per load: a layer restored is not written again when another loads", async () => {
        layers.present.add("sites");
        added("sites");
        await vi.advanceTimersByTimeAsync(5000);
        expect(layers.merges).toEqual(["sites"]);

        layers.present.add("refuges");
        added("refuges");
        await vi.advanceTimersByTimeAsync(5000);

        expect(layers.merges).toEqual(["sites", "refuges"]);
        expect(layers.store.get("sites")?.size).toBe(1);
    });

    test("layers that load together share one read of the queue", async () => {
        layers.present.add("sites");
        layers.present.add("refuges");
        added("sites");
        added("refuges");
        added("sites"); // announced twice while awaited: one pass still
        await vi.advanceTimersByTimeAsync(5000);

        expect(reads).toBe(1);
        expect([...layers.merges].sort()).toEqual(["refuges", "sites"]);
    });

    test("a set-aside (quarantined) entity is restored too", async () => {
        entries = [entry("sites", "loc:1", "quarantined")];
        layers.present.add("sites");
        added("sites");
        await vi.advanceTimersByTimeAsync(5000);
        expect([...(layers.store.get("sites")?.keys() ?? [])]).toEqual(["loc:1"]);
    });

    test("a layer the store never holds is given up, and nothing runs after detach", async () => {
        added("tuiles");
        await vi.advanceTimersByTimeAsync(10000);
        expect(reads).toBe(0);

        added("sites");
        detach();
        layers.present.add("sites");
        await vi.advanceTimersByTimeAsync(10000);
        expect(reads).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });
});
