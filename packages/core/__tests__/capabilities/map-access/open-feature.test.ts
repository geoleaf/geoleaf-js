/**
 * `openFeature` — opening an entity by its identifier, or by the entity a caller hands over.
 *
 * The layer knows an entity by `feature.id` or `properties.id` only. A caller with another
 * identity — the table names a row by `fid`, `OBJECTID`… or by its rank — could open nothing
 * until it could hand the entity itself.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { openFeature } from "../../../src/capabilities/map-access/open-feature.js";
import { setMapAdapter } from "../../../src/capabilities/map-access/map-ref.js";
import type { IMapAdapter } from "../../../src/contracts/map-adapter.contract.js";

type Carrier = { GeoLeaf?: unknown };
const carrier = globalThis as Carrier;

const STORED: GeoJSON.Feature = {
    type: "Feature",
    id: "a1",
    geometry: { type: "Point", coordinates: [2, 48] },
    properties: { name: "Stored" },
};

let openPopup: ReturnType<typeof vi.fn>;
let openSidePanel: ReturnType<typeof vi.fn>;

beforeEach(() => {
    openPopup = vi.fn();
    openSidePanel = vi.fn();
    carrier.GeoLeaf = {
        FeatureInfo: { openPopup, openSidePanel },
        Layers: {
            getFeatureById: (_layer: string, id: string | number) =>
                String(id) === "a1" ? STORED : null,
        },
    };
});

afterEach(() => {
    delete carrier.GeoLeaf;
    setMapAdapter(null);
});

describe("openFeature", () => {
    it("a layer that is not loaded: false, nothing opened — even with the entity handed", () => {
        // Measured before: `true`, and no surface — the popup resolves its fields from the
        // layer's declaration, which a layer never shown does not have.
        (carrier.GeoLeaf as { Layers: Record<string, unknown> }).Layers.hasLayer = (id: string) =>
            id === "loaded";
        const feature: GeoJSON.Feature = {
            type: "Feature",
            geometry: { type: "Point", coordinates: [5, 45] },
            properties: { name: "Handed" },
        };
        expect(openFeature("never-shown", "x", { feature })).toBe(false);
        expect(openPopup).not.toHaveBeenCalled();
        expect(openSidePanel).not.toHaveBeenCalled();
    });

    it("a layer that declares nothing to show: false, nothing opened, the view left alone", () => {
        const setView = vi.fn();
        setMapAdapter({
            getBounds: () => ({ west: 10, east: 11, south: 10, north: 11 }),
            getZoom: () => 5,
            setView,
        } as unknown as IMapAdapter);
        const canOpen = vi.fn(() => false);
        Object.assign((carrier.GeoLeaf as { FeatureInfo: object }).FeatureInfo, { canOpen });
        expect(openFeature("sites", "a1")).toBe(false);
        expect(canOpen).toHaveBeenCalledWith("sites", { name: "Stored" });
        expect(openPopup).not.toHaveBeenCalled();
        expect(setView).not.toHaveBeenCalled();
    });

    it("opens the entity the layer holds under that id", () => {
        expect(openFeature("sites", "a1")).toBe(true);
        expect(openPopup.mock.calls[0]![0]).toMatchObject({
            layerId: "sites",
            featureId: "a1",
            properties: { name: "Stored" },
            lngLat: { lng: 2, lat: 48 },
        });
    });

    it("opens the entity it is handed when the layer knows none under that id", () => {
        const row = document.createElement("tr");
        const feature: GeoJSON.Feature = {
            type: "Feature",
            geometry: { type: "Point", coordinates: [5, 45] },
            properties: { fid: 21, name: "Handed" },
        };
        expect(openFeature("sites", "21", { feature, returnFocusTo: row })).toBe(true);
        const [detail, , options] = openPopup.mock.calls[0]!;
        expect(detail).toMatchObject({
            featureId: "21",
            properties: { name: "Handed" },
            lngLat: { lng: 5, lat: 45 },
        });
        expect(options).toEqual({ returnFocusTo: row });
    });

    it("prefers the layer's entity over the one it is handed", () => {
        const feature: GeoJSON.Feature = {
            type: "Feature",
            geometry: { type: "Point", coordinates: [5, 45] },
            properties: { name: "Handed" },
        };
        openFeature("sites", "a1", { feature });
        expect(openPopup.mock.calls[0]![0]).toMatchObject({ properties: { name: "Stored" } });
    });

    it("opens nothing when the id is unknown and no entity is handed", () => {
        expect(openFeature("sites", "21")).toBe(false);
        expect(openPopup).not.toHaveBeenCalled();
    });

    // The table opens an entity anywhere in the layer: a popup anchored outside the view
    // took the keyboard's focus out of sight.
    describe("an entity outside the view", () => {
        let setView: ReturnType<typeof vi.fn>;
        const order: string[] = [];

        beforeEach(() => {
            order.length = 0;
            // A map without limits: the view goes wherever it is sent.
            let bounds = { north: 50, south: 40, east: 10, west: 0 };
            setView = vi.fn((c: { lng: number; lat: number }) => {
                order.push("setView");
                bounds = { north: c.lat + 5, south: c.lat - 5, east: c.lng + 5, west: c.lng - 5 };
            });
            openPopup.mockImplementation(() => order.push("openPopup"));
            setMapAdapter({
                getBounds: () => bounds,
                getZoom: () => 7,
                getCenter: () => ({ lng: 5, lat: 45 }),
                setView,
                latLngToPoint: () => ({ x: 0, y: 0 }),
            } as unknown as IMapAdapter);
        });

        it("is brought into view, at the same zoom, before its surface opens", () => {
            const feature: GeoJSON.Feature = {
                type: "Feature",
                geometry: { type: "Point", coordinates: [140, 25] },
                properties: { name: "Far" },
            };
            expect(openFeature("sites", "far", { feature })).toBe(true);
            expect(setView).toHaveBeenCalledWith({ lng: 140, lat: 25 }, 7);
            expect(order).toEqual(["setView", "openPopup"]);
        });

        // The map's limits (`maxBounds`) can keep the view from the entity: the move left the
        // popup off screen all the same.
        it("opens in the side panel when the map cannot reach it, the view put back", () => {
            const row = document.createElement("tr");
            let bounds = { north: 50, south: 40, east: 10, west: 0 };
            setMapAdapter({
                getBounds: () => bounds,
                getZoom: () => 7,
                getCenter: () => ({ lng: 5, lat: 45 }),
                // Clamped at the limit: the view moves, but not as far as the entity.
                setView: vi.fn((c: { lng: number }) => {
                    order.push("setView");
                    bounds = c.lng > 100 ? { north: 50, south: 40, east: 30, west: 20 } : bounds;
                }),
                latLngToPoint: () => ({ x: 0, y: 0 }),
            } as unknown as IMapAdapter);
            const feature: GeoJSON.Feature = {
                type: "Feature",
                geometry: { type: "Point", coordinates: [140, 25] },
                properties: { name: "Beyond" },
            };
            expect(openFeature("sites", "far", { feature, returnFocusTo: row })).toBe(true);
            expect(openPopup).not.toHaveBeenCalled();
            expect(openSidePanel).toHaveBeenCalledOnce();
            const [detail, layout, options] = openSidePanel.mock.calls[0]!;
            expect(detail).toMatchObject({ properties: { name: "Beyond" } });
            expect(layout).toBeUndefined();
            expect(options).toEqual({ returnFocusTo: row });
            // Moved toward the entity, then back where the user was.
            expect(order).toEqual(["setView", "setView"]);
        });

        it("leaves the view alone when the entity is in it", () => {
            openFeature("sites", "a1");
            expect(setView).not.toHaveBeenCalled();
            expect(openPopup).toHaveBeenCalledOnce();
        });

        // Measured at 320 px: the entity 49 px from the left edge, in view, so the view stayed;
        // the popup, centred on it and 216 px wide, began at -59 px and the map cut its title,
        // its address and its badge.
        it("centres an entity in view but too close to an edge for its surface to fit", () => {
            let centred = false;
            setMapAdapter({
                getBounds: () => ({ north: 50, south: 40, east: 10, west: 0 }),
                getZoom: () => 7,
                getCenter: () => ({ lng: 5, lat: 45 }),
                setView: vi.fn(() => {
                    order.push("setView");
                    centred = true;
                }),
                getContainer: () => ({ clientWidth: 320, clientHeight: 640 }),
                latLngToPoint: () => (centred ? { x: 160, y: 320 } : { x: 49, y: 300 }),
            } as unknown as IMapAdapter);
            expect(openFeature("sites", "a1")).toBe(true);
            expect(order).toEqual(["setView", "openPopup"]);
            expect(openPopup.mock.calls[0]![0]).toMatchObject({ point: { x: 160, y: 320 } });
        });

        it("leaves the view alone when the entity has room around it", () => {
            setMapAdapter({
                getBounds: () => ({ north: 50, south: 40, east: 10, west: 0 }),
                getZoom: () => 7,
                getCenter: () => ({ lng: 5, lat: 45 }),
                setView,
                getContainer: () => ({ clientWidth: 1280, clientHeight: 720 }),
                latLngToPoint: () => ({ x: 400, y: 360 }),
            } as unknown as IMapAdapter);
            openFeature("sites", "a1");
            expect(setView).not.toHaveBeenCalled();
        });

        it("reads a view that crosses the antimeridian", () => {
            setMapAdapter({
                getBounds: () => ({ north: 60, south: 40, east: 190, west: 170 }),
                getZoom: () => 5,
                getCenter: () => ({ lng: 180, lat: 50 }),
                setView,
                latLngToPoint: () => ({ x: 0, y: 0 }),
            } as unknown as IMapAdapter);
            const feature: GeoJSON.Feature = {
                type: "Feature",
                geometry: { type: "Point", coordinates: [-175, 52] },
                properties: { name: "Aleutians" },
            };
            openFeature("sites", "al", { feature });
            expect(setView).not.toHaveBeenCalled();
        });
    });
});
