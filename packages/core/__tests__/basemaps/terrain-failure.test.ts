/** The elevations of a terrain that never come are said — once, and only when none came. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notify = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/notify/notify.primitive.js", () => ({ notifyPrimitive: { notify } }));

import {
    _resetTerrainStateForTesting,
    activateTerrain,
    deactivateTerrain,
    resetTerrain,
} from "../../src/kernel/basemaps/terrain.ts";
import { getLabel } from "../../src/utils/i18n/i18n.ts";
import { createStyleEngine, type StyleEngine } from "../_helpers/style-engine.ts";

const relief = (server: string) => ({
    enabled: true,
    demUrl: `https://${server}.test/{z}/{x}/{y}.png`,
    default3D: true,
});

describe("terrain — the elevations that never come", () => {
    let engine: StyleEngine;
    const refuse = (sourceId = "terrain-dem") =>
        engine.fire("error", { sourceId, tile: {}, error: new Error("refused") });
    const on = (server: string) => activateTerrain(engine as never, relief(server), "relief");

    beforeEach(() => {
        vi.useFakeTimers();
        notify.mockClear();
        engine = createStyleEngine();
    });
    afterEach(() => {
        _resetTerrainStateForTesting();
        vi.useRealTimers();
    });

    it("🛑 every tile refused: said once, however many tiles are", () => {
        on("a");
        for (let i = 0; i < 12; i++) refuse();
        vi.advanceTimersByTime(20_000);
        refuse();
        vi.advanceTimersByTime(20_000);
        expect(notify.mock.calls).toEqual([[getLabel("toast.terrain.load_failed"), "warning"]]);
        expect(getLabel("toast.terrain.load_failed")).not.toBe("toast.terrain.load_failed");
    });

    it("put on again, the same silent server is not said twice", () => {
        on("b");
        refuse();
        refuse();
        vi.advanceTimersByTime(20_000);
        deactivateTerrain(engine as never);
        on("b");
        refuse();
        refuse();
        vi.advanceTimersByTime(20_000);
        expect(notify).toHaveBeenCalledTimes(1);
    });

    it("one tile came: a refusal among others says nothing", () => {
        on("c");
        engine.fire("sourcedata", { sourceId: "terrain-dem", tile: { state: "loaded" } });
        refuse();
        refuse();
        vi.advanceTimersByTime(20_000);
        expect(notify).not.toHaveBeenCalled();
    });

    it("a server that answers and has nothing here is not a failure: a relief stops at the coast", () => {
        on("f");
        for (let i = 0; i < 3; i++) {
            engine.fire("sourcedata", { sourceId: "terrain-dem", tile: { state: "errored" } });
        }
        vi.advanceTimersByTime(30_000);
        expect(notify).not.toHaveBeenCalled();
    });

    it("another source's refusals are not the terrain's", () => {
        on("d");
        refuse("base");
        refuse("base");
        vi.advanceTimersByTime(20_000);
        expect(notify).not.toHaveBeenCalled();
    });

    it("a terrain taken off, or unmounted, is no longer watched", () => {
        on("e");
        refuse();
        refuse();
        resetTerrain();
        vi.advanceTimersByTime(20_000);
        expect(notify).not.toHaveBeenCalled();
    });
});
