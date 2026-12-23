/**
 * Unit tests — `bindFeatureInteractionEvents` (backlog COUVERTURE B.2).
 *
 * `built-in/geojson/feature-interaction.ts` measured at **26.7%** (12/45
 * lines): a single test file cited it. Yet it is the kernel's click/hover
 * binder — it displays nothing, it only emits events, which makes it fully
 * observable without a real map.
 *
 * Both dependencies are mocked with the complete-by-construction pattern.
 */
import { vi, describe, test, expect, beforeEach } from "vitest";

vi.mock("../../src/kernel/events/event-bus.js", async (importActual) => ({
    ...(await importActual()),
    dispatchGeoLeafEvent: vi.fn(),
}));

vi.mock("../../src/adapters/maplibre/maplibre-event-subscriptions.js", async (importActual) => ({
    ...(await importActual()),
    trackMapCleanup: vi.fn(),
}));

const { bindFeatureInteractionEvents, resolveLineHitTolerance } =
    await import("../../src/kernel/geojson/feature-interaction.js");
const { dispatchGeoLeafEvent } = await import("../../src/kernel/events/event-bus.js");
const { trackMapCleanup } =
    await import("../../src/adapters/maplibre/maplibre-event-subscriptions.js");

type Handler = (e?: unknown) => void;

/** Fake MapLibre map: captures the handlers to replay them by hand. */
function fakeMap({ layers = [] as string[], exclusive = false } = {}) {
    const canvas: { style: { cursor?: string } } = { style: {} };
    const handlers: Record<string, Handler> = {};
    return {
        __geoleafExclusiveMode: exclusive,
        getLayer: (id: string) => layers.includes(id),
        getCanvas: () => canvas,
        on: vi.fn((type: string, id: string | string[], fn: Handler) => {
            handlers[`${type}:${id}`] = fn;
        }),
        off: vi.fn(),
        _canvas: canvas,
        _h: handlers,
    };
}

type FakeMap = ReturnType<typeof fakeMap>;

/** Reads a captured handler; throws when it was never wired. */
function handlerOf(map: FakeMap, key: string): Handler {
    const fn = map._h[key];
    if (fn === undefined) throw new Error(`no handler captured for ${key}`);
    return fn;
}

/** Reads the i-th recorded call of a mock; throws when there is none. */
function callAt<T extends unknown[]>(calls: T[], i: number): T {
    const call = calls[i];
    if (call === undefined) throw new Error(`no call #${i}`);
    return call;
}

/** A plausible interaction event. */
function evt(feature: Record<string, unknown> | null, over: Record<string, unknown> = {}) {
    return {
        features: feature ? [feature] : [],
        lngLat: { lat: 1, lng: 2 },
        point: { x: 10, y: 20 },
        ...over,
    };
}

beforeEach(() => vi.clearAllMocks());

describe("bindFeatureInteractionEvents — garde de non-interactivité", () => {
    test("`interactiveShape: false` ne branche RIEN", () => {
        const map = fakeMap({ layers: ["a-fill"] });
        bindFeatureInteractionEvents("L", { interactiveShape: false }, map as never, ["a-fill"]);
        expect(map.on).not.toHaveBeenCalled();
        expect(trackMapCleanup).not.toHaveBeenCalled();
    });

    test("une sous-couche absente de la carte n'est pas branchée", () => {
        const map = fakeMap({ layers: [] });
        bindFeatureInteractionEvents("L", {}, map as never, ["fantome-fill"]);
        expect(map.on).not.toHaveBeenCalled();
    });
});

describe("🛑 une couche retirée puis recréée", () => {
    test("un second branchement du même `layerId` détache le premier — un geste, un événement", () => {
        // The first binding was detached only when the MAP went: a layer removed and created
        // again under the same id kept its first listener, and every gesture emitted twice.
        const map = fakeMap({ layers: ["a-fill"] });
        bindFeatureInteractionEvents("L", {}, map as never, ["a-fill"]);
        const firstClick = map._h["click:a-fill"];
        bindFeatureInteractionEvents("L", {}, map as never, ["a-fill"]);
        expect(map.off).toHaveBeenCalledWith("click", ["a-fill"], firstClick);
    });
});

describe("clic → geoleaf:feature:click", () => {
    /** Wires and returns the captured click handler. */
    function bindClick(over: { exclusive?: boolean } = {}) {
        const map = fakeMap({ layers: ["a-fill"], ...over });
        bindFeatureInteractionEvents("L", {}, map as never, ["a-fill"]);
        return { map, onClick: handlerOf(map, "click:a-fill") };
    }

    test("émet l'événement avec l'identité, la géométrie et les coordonnées", () => {
        const { onClick } = bindClick();
        onClick(evt({ id: 42, properties: { name: "x" }, geometry: { type: "Point" } }));
        expect(dispatchGeoLeafEvent).toHaveBeenCalledWith("geoleaf:feature:click", {
            layerId: "L",
            featureId: 42,
            properties: { name: "x" },
            geometry: { type: "Point" },
            lngLat: { lat: 1, lng: 2 },
            point: { x: 10, y: 20 },
        });
    });

    test("sans `id`, retombe sur `properties.id`", () => {
        const { onClick } = bindClick();
        onClick(evt({ properties: { id: "abc" } }));
        expect(
            (callAt(vi.mocked(dispatchGeoLeafEvent).mock.calls, 0)[1] as { featureId?: unknown })
                .featureId
        ).toBe("abc");
    });

    test("un `properties.id` non scalaire vaut null — pas d'objet en guise d'identité", () => {
        const { onClick } = bindClick();
        onClick(evt({ properties: { id: { nested: true } } }));
        expect(
            (callAt(vi.mocked(dispatchGeoLeafEvent).mock.calls, 0)[1] as { featureId?: unknown })
                .featureId
        ).toBeNull();
    });

    test("ne dispatche pas sans feature", () => {
        const { onClick } = bindClick();
        onClick(evt(null));
        expect(dispatchGeoLeafEvent).not.toHaveBeenCalled();
    });

    test("ne dispatche pas en mode exclusif — un outil a la main", () => {
        const { onClick } = bindClick({ exclusive: true });
        onClick(evt({ id: 1 }));
        expect(dispatchGeoLeafEvent).not.toHaveBeenCalled();
    });

    test("ne dispatche pas sur un cluster (agrégat sans attributs réels)", () => {
        const { onClick } = bindClick();
        onClick(evt({ id: 1, properties: { point_count: 12 } }));
        expect(dispatchGeoLeafEvent).not.toHaveBeenCalled();
    });

    test("ne dispatche pas sans lngLat", () => {
        const { onClick } = bindClick();
        onClick(evt({ id: 1 }, { lngLat: undefined }));
        expect(dispatchGeoLeafEvent).not.toHaveBeenCalled();
    });

    test("le nettoyage est enregistré", () => {
        bindClick();
        expect(trackMapCleanup).toHaveBeenCalled();
    });
});

describe("sous-couches de survol — toutes celles qui dessinent des entités, en UNE souscription", () => {
    /** Returns the sub-layer list of each `mousemove` subscription. */
    function hoveredIds(subIds: string[]) {
        const map = fakeMap({ layers: subIds });
        bindFeatureInteractionEvents("L", {}, map as never, subIds);
        return map.on.mock.calls.filter((c) => c[0] === "mousemove").map((c) => c[1]);
    }

    test("fond, ligne et point sont écoutés ensemble — plus de préséance", () => {
        expect(hoveredIds(["a-fill", "a-line", "a-circle"])).toEqual([
            ["a-fill", "a-line", "a-circle"],
        ]);
    });

    test("le casing, sous sa ligne, n'élargit pas la bande survolée", () => {
        expect(hoveredIds(["a-casing", "a-line"])).toEqual([["a-line"]]);
    });

    test("la bande de saisie d'une ligne est écoutée avec elle — par la même souscription", () => {
        expect(hoveredIds(["a-casing", "a-hit", "a-line"])).toEqual([["a-hit", "a-line"]]);
    });

    test("aucun suffixe reconnu : toutes les sous-couches", () => {
        expect(hoveredIds(["a-quelconque"])).toEqual([["a-quelconque"]]);
    });

    test("le nettoyage détache les trois gestes avec la liste même de leur souscription", () => {
        const subIds = ["a-fill", "a-circle"];
        const map = fakeMap({ layers: subIds });
        bindFeatureInteractionEvents("L", {}, map as never, subIds);
        // MapLibre finds a delegated listener by its handler AND its list: `off` must be
        // given what `on` was given.
        expect(trackMapCleanup).toHaveBeenCalledTimes(1);
        callAt(vi.mocked(trackMapCleanup).mock.calls, 0)[1]();
        const sig = (calls: unknown[][]) => calls.map((c) => [c[0], c[1], c[2]]);
        expect(sig(map.off.mock.calls)).toEqual(sig(map.on.mock.calls));
    });
});

describe("survol → curseur + geoleaf:feature:hover", () => {
    function bindHover(over: { exclusive?: boolean } = {}) {
        const map = fakeMap({ layers: ["a-fill"], ...over });
        bindFeatureInteractionEvents("L", { zIndex: 5 }, map as never, ["a-fill"]);
        return {
            map,
            onMove: handlerOf(map, "mousemove:a-fill"),
            onLeave: handlerOf(map, "mouseleave:a-fill"),
        };
    }

    test("mousemove met le curseur en pointeur et émet la phase `move` avec le zIndex", () => {
        const { map, onMove } = bindHover();
        onMove(evt({ id: 7, properties: { a: 1 } }));
        expect(map._canvas.style.cursor).toBe("pointer");
        expect(dispatchGeoLeafEvent).toHaveBeenCalledWith("geoleaf:feature:hover", {
            layerId: "L",
            featureId: 7,
            properties: { a: 1 },
            lngLat: { lat: 1, lng: 2 },
            point: { x: 10, y: 20 },
            zIndex: 5,
            phase: "move",
        });
    });

    test("le curseur passe en pointeur MÊME sans feature — mais rien n'est émis", () => {
        const { map, onMove } = bindHover();
        onMove(evt(null));
        expect(map._canvas.style.cursor).toBe("pointer");
        expect(dispatchGeoLeafEvent).not.toHaveBeenCalled();
    });

    test("mouseleave remet le curseur et émet la phase `leave` à identité nulle", () => {
        const { map, onLeave } = bindHover();
        onLeave();
        expect(map._canvas.style.cursor).toBe("");
        expect(dispatchGeoLeafEvent).toHaveBeenCalledWith("geoleaf:feature:hover", {
            layerId: "L",
            featureId: null,
            properties: {},
            lngLat: { lat: 0, lng: 0 },
            point: { x: 0, y: 0 },
            zIndex: 5,
            phase: "leave",
        });
    });

    test("le mode exclusif neutralise move ET leave, curseur compris", () => {
        const { map, onMove, onLeave } = bindHover({ exclusive: true });
        onMove(evt({ id: 1 }));
        onLeave();
        expect(map._canvas.style.cursor).toBeUndefined();
        expect(dispatchGeoLeafEvent).not.toHaveBeenCalled();
    });

    test("un zIndex non numérique retombe sur 0", () => {
        const map = fakeMap({ layers: ["a-fill"] });
        bindFeatureInteractionEvents("L", { zIndex: "haut" }, map as never, ["a-fill"]);
        handlerOf(map, "mouseleave:a-fill")();
        expect(
            (callAt(vi.mocked(dispatchGeoLeafEvent).mock.calls, 0)[1] as { zIndex?: unknown })
                .zIndex
        ).toBe(0);
    });
});

describe("resolveLineHitTolerance — couche, puis profil, puis défaut", () => {
    test("la couche l'emporte sur le profil", () => {
        expect(resolveLineHitTolerance({ interaction: { lineHitTolerance: 10 } }, 4)).toBe(10);
    });
    test("à défaut de la couche, le profil", () => {
        expect(resolveLineHitTolerance({}, 4)).toBe(4);
    });
    test("ni l'une ni l'autre : 6 px", () => {
        expect(resolveLineHitTolerance({}, undefined)).toBe(6);
    });
    test("`0` et `false` coupent la bande, à la couche comme au profil", () => {
        expect(resolveLineHitTolerance({ interaction: { lineHitTolerance: 0 } }, 8)).toBe(0);
        expect(resolveLineHitTolerance({ interaction: { lineHitTolerance: false } }, 8)).toBe(0);
        expect(resolveLineHitTolerance({}, false)).toBe(0);
        // The layer may give back a band its profile turned off.
        expect(resolveLineHitTolerance({ interaction: { lineHitTolerance: 3 } }, false)).toBe(3);
    });
    test("une couche non interactive n'a pas de bande, quoi qu'elle déclare", () => {
        expect(
            resolveLineHitTolerance(
                { interactiveShape: false, interaction: { lineHitTolerance: 10 } },
                6
            )
        ).toBe(0);
    });
    test("une valeur invalide est ignorée, pas prise pour 0", () => {
        expect(resolveLineHitTolerance({ interaction: { lineHitTolerance: -2 } }, 5)).toBe(5);
        expect(resolveLineHitTolerance({ interaction: { lineHitTolerance: "8" } }, "x")).toBe(6);
        expect(resolveLineHitTolerance({}, Number.NaN)).toBe(6);
    });
});
