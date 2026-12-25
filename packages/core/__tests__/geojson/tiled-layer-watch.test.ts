/** A layer drawn from tiles that gives nothing is named: grouped with the others, once. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const notify = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/notify/notify.primitive.js", () => ({ notifyPrimitive: { notify } }));

import { countLayerFailures } from "../../src/kernel/geojson/loader/load-failures.js";
import { bindTiledLayerWatch } from "../../src/kernel/geojson/layers/tiled-layer-watch.js";
import { GeoJSONShared } from "../../src/kernel/geojson/shared.js";
import type { GeoJSONLayerEntry, GeoJSONNativeMap } from "../../src/kernel/geojson/core-types.js";

let listeners: Map<string, (event: object) => void>;
const said = () => notify.mock.calls.map((call) => String(call[0]));
const twice = (type: string, id: string, state = "errored") => {
    for (let i = 0; i < 2; i++)
        listeners.get(type)?.({ sourceId: `gl-src-${id}`, tile: { state } });
};
const layer = (id: string, entry: Partial<GeoJSONLayerEntry>) =>
    GeoJSONShared.state.layers.set(id, { id, ...entry } as GeoJSONLayerEntry);

beforeEach(() => {
    vi.useFakeTimers();
    notify.mockReset();
    listeners = new Map();
    GeoJSONShared.state.layers = new Map();
    bindTiledLayerWatch({
        on: (type: string, fn: (event: object) => void) => listeners.set(type, fn),
        off: () => {},
    } as unknown as GeoJSONNativeMap);
    layer("slopes", { label: "Pentes", isRaster: true });
    layer("buildings", { label: "Bâti", isVectorTile: true });
    layer("sites", { label: "Sites" });
});
afterEach(() => {
    twice("sourcedata", "slopes", "loaded");
    twice("sourcedata", "buildings", "loaded");
    vi.useRealTimers();
});

it("names the refused layers in one message, once, and counts them as failed", () => {
    twice("error", "slopes");
    twice("error", "buildings");
    twice("error", "sites");
    vi.advanceTimersByTime(3_000);
    twice("error", "slopes");
    vi.advanceTimersByTime(3_000);
    expect(said()).toEqual(["2 couches n'ont pas pu se charger : Pentes, Bâti."]);
    expect(countLayerFailures(["slopes", "buildings", "sites"])).toBe(2);
    twice("sourcedata", "slopes", "loaded");
    expect(countLayerFailures(["slopes", "buildings", "sites"])).toBe(1);
});

it("says that nothing came for the area shown when the server only answers « not found »", () => {
    twice("sourcedata", "slopes");
    vi.advanceTimersByTime(3_000);
    expect(said()).toEqual(["La couche « Pentes » n'a rien renvoyé pour la zone affichée."]);
    expect(countLayerFailures(["slopes"])).toBe(0);
});

it("says nothing of a layer switched off before the verdict", () => {
    twice("error", "slopes");
    layer("slopes", { label: "Pentes", isRaster: true, _visibility: { current: false } });
    vi.advanceTimersByTime(3_000);
    expect(notify).not.toHaveBeenCalled();
});
