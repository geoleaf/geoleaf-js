/**
 * The filter's counts leave out the layers no active field applies to: a field scoped by
 * `layers` does not judge the other layers, so their features are neither « matching » nor
 * part of the total the panel reads out.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

interface Feature {
    type: "Feature";
    properties: Record<string, unknown>;
}
interface Entry {
    features: Feature[];
    visible?: boolean;
    _visibility?: { logicalState?: boolean };
}

const layers = vi.hoisted(() => new Map<string, Entry>());
const withShownCounts = vi.hoisted(() => ({ value: true }));

/** Counts as the kernel does: every layer in the totals, the shown ones in the shown counts. */
const filterFeatures = vi.hoisted(() =>
    vi.fn((predicate: (feature: Feature, layerId: string) => boolean) => {
        const stats = { filtered: 0, total: 0, visible: 0, shownTotal: 0, shownVisible: 0 };
        for (const [layerId, entry] of layers) {
            const kept = entry.features.filter((f) => predicate(f, layerId)).length;
            stats.total += entry.features.length;
            stats.visible += kept;
            stats.filtered += entry.features.length - kept;
            if (entry._visibility?.logicalState ?? entry.visible !== false) {
                stats.shownTotal += entry.features.length;
                stats.shownVisible += kept;
            }
        }
        if (withShownCounts.value) return stats;
        return { filtered: stats.filtered, total: stats.total, visible: stats.visible };
    })
);
const getLayerById = vi.hoisted(() => vi.fn((layerId: string) => layers.get(layerId) ?? null));
vi.mock("../../../src/kernel/geojson/core.js", () => ({
    GeoJSONCore: { filterFeatures, getLayerById },
}));

import { applyActiveFilterToSources } from "../../../src/capabilities/filter/apply.js";
import type { ActiveField } from "../../../src/capabilities/filter/engine/types.js";

function features(count: number, kept: number): Feature[] {
    return Array.from({ length: count }, (_, i) => ({
        type: "Feature" as const,
        properties: { actif: i < kept },
    }));
}

function field(layerIds?: string[]): ActiveField {
    return {
        descriptor: {
            id: "f",
            kind: "boolean",
            field: "actif",
            ...(layerIds && { layers: layerIds }),
        },
        bool: true,
    } as ActiveField;
}

beforeEach(() => {
    layers.clear();
    withShownCounts.value = true;
    layers.set("sites", { features: features(1271, 1) });
    layers.set("countries", { features: features(230, 0) });
});

describe("applyActiveFilterToSources — layers the filter's fields leave out", () => {
    it("🛑 counts neither side of a shown layer no active field applies to", () => {
        // Was « 231 of 1 501 »: the 230 features of the other layer, counted on both sides.
        expect(applyActiveFilterToSources([field(["sites"])])).toEqual({ total: 1271, visible: 1 });
    });

    it("still counts every shown layer under a field without a scope", () => {
        expect(applyActiveFilterToSources([field()])).toEqual({ total: 1501, visible: 1 });
    });

    it("counts a layer as soon as ONE active field applies to it", () => {
        const stats = applyActiveFilterToSources([field(["sites"]), field(["countries"])]);
        expect(stats).toEqual({ total: 1501, visible: 1 });
    });

    it("does not subtract a hidden layer the kernel already left out", () => {
        layers.set("countries", {
            features: features(230, 0),
            _visibility: { logicalState: false },
        });
        expect(applyActiveFilterToSources([field(["sites"])])).toEqual({ total: 1271, visible: 1 });
    });

    it("subtracts from the totals when the seam gives no shown counts", () => {
        withShownCounts.value = false;
        layers.set("countries", { features: features(230, 0), visible: false });
        expect(applyActiveFilterToSources([field(["sites"])])).toEqual({ total: 1271, visible: 1 });
    });

    it("leaves the kernel's counts alone without an active filter", () => {
        expect(applyActiveFilterToSources([])).toEqual({ total: 1501, visible: 1501 });
    });
});
