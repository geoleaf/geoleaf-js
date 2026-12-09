/**
 * The loader's call to the layer-data enricher slot — a layer without a `join` costs nothing, a
 * `join` the bundle cannot do is said, and an enricher that fails never blocks the layer.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const warn = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/general/di-accessors.js", () => ({
    getLog: () => ({ warn, info: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));

import {
    enrichLayerData,
    warnJoinNotApplied,
} from "../../src/kernel/geojson/loader/layer-enrichment.js";
import { provideLayerDataEnricher } from "../../src/kernel/shared/index.js";

afterEach(() => {
    provideLayerDataEnricher(null);
    warn.mockReset();
});

describe("enrichLayerData", () => {
    it("does nothing for a layer that declares no join, even with an enricher in the slot", async () => {
        const enrich = vi.fn(async () => undefined);
        provideLayerDataEnricher({ enrich });
        await enrichLayerData({ features: [] }, { id: "plain" }, "plain", "load");
        expect(enrich).not.toHaveBeenCalled();
    });

    it("hands the data, the definition, the layer and the reason to the enricher", async () => {
        const enrich = vi.fn(async () => undefined);
        provideLayerDataEnricher({ enrich });
        const data = { features: [] };
        const def = { join: {} };
        await enrichLayerData(data, def, "joined", "refresh");
        expect(enrich).toHaveBeenCalledWith(data, def, "joined", "refresh");
    });

    it("🛑 says so when a layer declares a join the bundle cannot do", async () => {
        await enrichLayerData({ features: [] }, { join: {} }, "orphan", "load");
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('Layer "orphan" declares a join')
        );
    });

    it("never rejects when the enricher throws — the layer is drawn anyway", async () => {
        provideLayerDataEnricher({
            enrich: async () => {
                throw new Error("boom");
            },
        });
        await expect(
            enrichLayerData({ features: [] }, { join: {} }, "l", "load")
        ).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"l" failed'), "boom");
    });
});

describe("warnJoinNotApplied", () => {
    it("🛑 says that a plugin or tile layer ignores its join", () => {
        warnJoinNotApplied({ join: {} }, "tiles", "vector tiles");
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('Layer "tiles" declares a join, but a vector tiles layer')
        );
    });

    it("says nothing for a layer without join", () => {
        warnJoinNotApplied({}, "plain", "plugin");
        expect(warn).not.toHaveBeenCalled();
    });
});
