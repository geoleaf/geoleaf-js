/**
 * `@geoleaf-plugins/navigation` — the route stays visible through the basemap's 3D buildings,
 * and the session's controls stay off the credits.
 *
 * The map is a double that keeps a real layer ORDER and real paint values: what this module owes
 * is a state — and the state it found, given back — so calls alone would prove nothing.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { getNativeMapMock } = vi.hoisted(() => ({ getNativeMapMock: vi.fn() }));
vi.mock("@geoleaf/host-runtime", () => ({ getNativeMap: () => getNativeMapMock() }));

const { makeBuildingsSeeThrough } = await import("../ui/see-through-buildings.js");
const { watchCreditClearance } = await import("../ui/credit-clearance.js");

type Layer = { id: string; type: string; opacity?: unknown };

/** A style as a vector basemap gives one, with the core's data layers on top. */
const STYLE: Layer[] = [
    { id: "roads", type: "line" },
    { id: "building-low", type: "fill-extrusion", opacity: 0.8 },
    { id: "building-3d", type: "fill-extrusion" },
    { id: "poi", type: "symbol" },
    { id: "gl-routing-route-line", type: "line" },
    { id: "gl-routing-route-label-text", type: "symbol" },
];

/** A doubled engine map holding an order, a terrain, opacities and listeners. */
function fakeMap(style: Layer[] = STYLE) {
    let layers = style.map((l) => ({ ...l }));
    const listeners = new Map<string, Set<() => void>>();
    const find = (id: string) => layers.find((l) => l.id === id);
    const map = {
        terrain: { source: "dem" } as unknown,
        getLayersOrder: () => layers.map((l) => l.id),
        getLayer: find,
        getTerrain: () => map.terrain,
        getPaintProperty: (id: string) => find(id)?.opacity,
        setPaintProperty: (id: string, _name: string, value: unknown) => {
            find(id)!.opacity = value;
        },
        moveLayer: (id: string, before?: string) => {
            const moved = find(id)!;
            layers = layers.filter((l) => l !== moved);
            const at =
                before === undefined ? layers.length : layers.findIndex((l) => l.id === before);
            // As the engine does: an absent anchor loses the layer.
            if (at >= 0) layers.splice(at, 0, moved);
        },
        on: (type: string, fn: () => void) => {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type)!.add(fn);
        },
        off: (type: string, fn: () => void) => listeners.get(type)?.delete(fn),
        fire: (type: string) => listeners.get(type)?.forEach((fn) => fn()),
        listening: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
        replaceStyle: (next: Layer[]) => {
            layers = next.map((l) => ({ ...l }));
            map.fire("styledata");
        },
        snapshot: () => layers.map((l) => ({ ...l })),
    };
    return map;
}

/** Whether every building is drawn after every ground line, and translucent. */
function showsTheRoute(map: ReturnType<typeof fakeMap>): boolean {
    const order = map.snapshot();
    const lastLine = order.findIndex((l) => l.id === "gl-routing-route-line");
    return order.every(
        (l, i) =>
            l.type !== "fill-extrusion" ||
            (i > lastLine && typeof l.opacity === "number" && l.opacity < 0.5)
    );
}

describe("les bâtiments du fond laissent voir le tracé", () => {
    let map: ReturnType<typeof fakeMap>;

    beforeEach(() => {
        map = fakeMap();
        getNativeMapMock.mockReturnValue(map);
    });

    it("🛑 avec un relief, ils passent APRÈS le tracé ET deviennent transparents", () => {
        expect(showsTheRoute(map)).toBe(false);
        makeBuildingsSeeThrough();
        expect(showsTheRoute(map)).toBe(true);
        // Between themselves, and under the route's labels, nothing changes place.
        expect(map.getLayersOrder()).toEqual([
            "roads",
            "poi",
            "gl-routing-route-line",
            "building-low",
            "building-3d",
            "gl-routing-route-label-text",
        ]);
    });

    it("🛑 à la fin, le fond est rendu EXACTEMENT comme il était", () => {
        const before = map.snapshot();
        const restore = makeBuildingsSeeThrough();
        restore();
        expect(map.snapshot()).toEqual(before.map((l) => ({ ...l, opacity: l.opacity })));
        expect(map.listening()).toBe(0);
        restore();
        expect(map.getLayersOrder()).toEqual(before.map((l) => l.id));
    });

    it("sans relief, rien n'est touché : le moteur dessine déjà le trait par-dessus", () => {
        map.terrain = null;
        const before = map.snapshot();
        makeBuildingsSeeThrough();
        expect(map.snapshot()).toEqual(before);
    });

    it("le relief s'allume puis s'éteint en cours de guidage : le réglage le suit", () => {
        map.terrain = null;
        const before = map.getLayersOrder();
        makeBuildingsSeeThrough();
        map.terrain = { source: "dem" };
        map.fire("terrain");
        expect(showsTheRoute(map)).toBe(true);
        map.terrain = null;
        map.fire("terrain");
        expect(map.getLayersOrder()).toEqual(before);
    });

    it("🛑 un changement de fond remet le réglage, et la fin rend le NOUVEAU fond", () => {
        const restore = makeBuildingsSeeThrough();
        const next: Layer[] = [
            { id: "water", type: "fill" },
            { id: "building-3d", type: "fill-extrusion", opacity: 0.6 },
            { id: "names", type: "symbol" },
            { id: "gl-routing-route-line", type: "line" },
        ];
        map.replaceStyle(next);
        expect(showsTheRoute(map)).toBe(true);
        restore();
        expect(map.snapshot()).toEqual(next);
    });

    it("une couche posée plus tard au-dessus des bâtiments repasse dessous", () => {
        const before = map.getLayersOrder();
        const restore = makeBuildingsSeeThrough();
        map.replaceStyle([...map.snapshot(), { id: "gl-late-fill", type: "fill" }]);
        const order = map.getLayersOrder();
        expect(order.indexOf("building-low")).toBeGreaterThan(order.indexOf("gl-late-fill"));
        restore();
        expect(map.getLayersOrder()).toEqual([...before, "gl-late-fill"]);
    });

    it("une couche extrudée de l'INTÉGRATEUR n'est pas touchée", () => {
        map = fakeMap([
            { id: "gl-entrepots-fill-extrusion", type: "fill-extrusion", opacity: 1 },
            { id: "gl-routing-route-line", type: "line" },
        ]);
        getNativeMapMock.mockReturnValue(map);
        const before = map.snapshot();
        makeBuildingsSeeThrough();
        expect(map.snapshot()).toEqual(before);
    });

    it("un fond déjà plus transparent ne devient pas plus opaque", () => {
        map.replaceStyle([
            { id: "building-3d", type: "fill-extrusion", opacity: 0.1 },
            { id: "gl-routing-route-line", type: "line" },
        ]);
        makeBuildingsSeeThrough();
        expect(map.getPaintProperty("building-3d")).toBeLessThanOrEqual(0.1);
    });

    it("sans carte, ou pendant qu'un style se charge, rien ne jette", () => {
        getNativeMapMock.mockReturnValue(undefined);
        expect(() => makeBuildingsSeeThrough()()).not.toThrow();
        map.getLayersOrder = () => {
            throw new Error("Style is not done loading");
        };
        getNativeMapMock.mockReturnValue(map);
        expect(() => makeBuildingsSeeThrough()()).not.toThrow();
    });
});

describe("les commandes du guidage laissent voir les crédits", () => {
    let notify: () => void;
    const disconnect = vi.fn();

    beforeEach(() => {
        vi.stubGlobal(
            "ResizeObserver",
            class {
                constructor(callback: () => void) {
                    notify = callback;
                }
                observe() {
                    notify();
                }
                disconnect = disconnect;
            }
        );
    });
    afterEach(() => vi.unstubAllGlobals());

    it("🛑 la hauteur du coin des crédits est publiée, suivie, puis retirée", () => {
        const container = document.createElement("div");
        const corner = document.createElement("div");
        corner.className = "maplibregl-ctrl-bottom-right";
        container.append(corner);
        let height = 124;
        Object.defineProperty(corner, "offsetHeight", { get: () => height });

        const stop = watchCreditClearance(container);
        expect(container.style.getPropertyValue("--gl-nav-credit-clearance")).toBe("124px");
        height = 44;
        notify();
        expect(container.style.getPropertyValue("--gl-nav-credit-clearance")).toBe("44px");
        stop();
        expect(disconnect).toHaveBeenCalled();
        expect(container.style.getPropertyValue("--gl-nav-credit-clearance")).toBe("");
    });

    it("sans carte, rien ne jette", () => {
        expect(() => watchCreditClearance(null)()).not.toThrow();
    });
});
