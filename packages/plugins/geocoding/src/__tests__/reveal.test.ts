/**
 * Choosing a feature found by the `layers` provider: the core shows it, on its own map when it is
 * on another one. A core without `reveal` still focuses; an address still moves the camera.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GeocodingRegistry } from "../registry.js";
import type { GeocodingResult } from "../types.js";

const host = globalThis as unknown as { GeoLeaf?: unknown };
const STATION: GeocodingResult = {
    label: "Rennes",
    lat: 48.1,
    lng: -1.67,
    layerId: "stations",
    featureId: null,
    themeId: "travel",
};

const reveal = vi.fn(async () => Promise.resolve(true));
const focus = vi.fn(() => true);
const flyTo = vi.fn();
const onResult = vi.fn();

function mount(layers: Record<string, unknown>): void {
    host.GeoLeaf = {
        Layers: layers,
        Core: { getMap: () => ({ flyTo, fitBounds: vi.fn() }) },
        Config: { get: () => ({ enabled: true }) },
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    document.addEventListener("geoleaf:geocoding:result", onResult);
});
afterEach(() => {
    document.removeEventListener("geoleaf:geocoding:result", onResult);
    delete host.GeoLeaf;
});

describe("choosing a feature", () => {
    it("is handed to the core, which opens its map, even without an id", () => {
        mount({ reveal, focus });
        GeocodingRegistry.selectResult(STATION);
        expect(reveal).toHaveBeenCalledWith(STATION);
        expect(focus).not.toHaveBeenCalled();
        expect(flyTo).not.toHaveBeenCalled();
        expect(onResult).toHaveBeenCalledTimes(1);
    });

    it("is focused by a core older than `reveal`", () => {
        mount({ focus });
        GeocodingRegistry.selectResult({ ...STATION, featureId: "s1" });
        expect(focus).toHaveBeenCalledWith("stations", "s1");
        expect(flyTo).not.toHaveBeenCalled();
    });

    it("moves the camera for an address, and asks the layers nothing", () => {
        mount({ reveal, focus });
        GeocodingRegistry.selectResult({ label: "1 rue X", lat: 1, lng: 2 });
        expect(reveal).not.toHaveBeenCalled();
        expect(flyTo).toHaveBeenCalledTimes(1);
    });
});
