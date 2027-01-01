// @vitest-environment happy-dom
/** The entity whose card the tour opens: on screen, near the middle, one that has a card. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openExampleCard } from "../parts/example-card.js";
import type { TourHost } from "../tour/host-view.js";
import type { Stage } from "../tour/stage.js";

const at = (id: string | number | undefined, lng: number, lat = 0): GeoJSON.Feature => ({
    type: "Feature",
    ...(id !== undefined && { id }),
    properties: {},
    geometry: { type: "Point", coordinates: [lng, lat] },
});
const opened: [string, string | number][] = [];
const undo: (() => unknown)[] = [];
const close = vi.fn();
let features: Record<string, GeoJSON.Feature[]>;

function stage(more: Partial<TourHost["FeatureInfo"]> = {}): Stage {
    const host: TourHost = {
        Layers: {
            listLayerIds: () => Object.keys(features),
            isVisible: (id) => id !== "hidden",
            isEnabled: () => true,
            setVisibility: () => true,
            getFeatures: (id) => features[id] ?? [],
        },
        MapAccess: {
            openFeature: (layerId, id, options) => {
                opened.push([layerId, id ?? options?.feature.geometry.type ?? "none"]);
                return true;
            },
        },
        FeatureInfo: {
            close,
            getOpenFeature: () => null,
            canOpen: (layerId) => layerId !== "silent",
            ...more,
        },
    };
    return {
        host,
        onLeave: (back) => void undo.push(back),
        isOver: () => false,
        until: (read) => Promise.resolve(read() || null),
    };
}

beforeEach(() => {
    opened.length = 0;
    undo.length = 0;
    // 200 px wide, one degree per pixel, the middle at 0.
    const container = { clientWidth: 200, clientHeight: 200 };
    const map = {
        getContainer: () => container,
        latLngToPoint: ({ lat, lng }: { lat: number; lng: number }) => ({
            x: 100 + lng,
            y: 100 - lat,
        }),
    };
    vi.stubGlobal("GeoLeaf", { Core: { getMap: () => ({ ...map, setView: vi.fn() }) } });
});
afterEach(() => {
    vi.unstubAllGlobals();
    close.mockClear();
});

describe("openExampleCard", () => {
    it("takes the nearest to the middle, and closes it at the end", async () => {
        features = { huts: [at(1, 80), at(2, 10)], peaks: [at(3, -40)] };
        expect(await openExampleCard(stage())).toBe(true);
        expect(opened).toEqual([["huts", 2]]);
        undo.forEach((back) => back());
        expect(close).toHaveBeenCalledOnce();
    });

    it("leaves out a hidden layer, and one without a card", async () => {
        features = { hidden: [at(1, 0)], silent: [at(2, 0)], huts: [at(4, 50)] };
        await openExampleCard(stage());
        expect(opened).toEqual([["huts", 4]]);
    });

    it("hands over the entity itself when its source gives it no id", async () => {
        features = { huts: [at(undefined, 1), at(4, 50)] };
        await openExampleCard(stage());
        expect(opened).toEqual([["huts", "Point"]]);
    });

    it("reads the id among the properties, and the first point of a line", async () => {
        const line: GeoJSON.Feature = {
            type: "Feature",
            properties: { id: "way" },
            geometry: {
                type: "MultiLineString",
                coordinates: [
                    [
                        [5, 5],
                        [300, 5],
                    ],
                ],
            },
        };
        features = { ways: [line] };
        expect(await openExampleCard(stage())).toBe(true);
        expect(opened).toEqual([["ways", "way"]]);
    });

    it("does not move the map to show one", async () => {
        features = { huts: [at(1, 150)] };
        expect(await openExampleCard(stage())).toBe(false);
        expect(opened).toEqual([]);
    });

    it("opens an entity that starts off screen when its layer is the one wanted", async () => {
        features = { huts: [at(1, 150)] };
        expect(await openExampleCard(stage(), "huts")).toBe(true);
        expect(opened).toHaveLength(1);
    });

    it("keeps the card the user has open", async () => {
        features = { huts: [at(1, 0)] };
        const own = stage({ getOpenFeature: () => ({ layerId: "x", featureId: 1 }) });
        expect(await openExampleCard(own)).toBe(true);
        expect(opened).toEqual([]);
        expect(undo).toEqual([]);
    });
});
