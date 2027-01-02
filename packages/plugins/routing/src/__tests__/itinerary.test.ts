/**
 * @geoleaf-plugins/routing — the controller
 *
 * The one place the parts meet. What is pinned is the mapping every refusal takes on its way to
 * a sentence, and the two formatters — a distance and a duration are the only figures a user
 * reads, and both have one right shape at each magnitude.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { PanelLabels, PanelHandlers, ItineraryPanel } from "../ui/itinerary-panel.js";
import type { Waypoint } from "../model.js";

let captured: {
    labels: PanelLabels;
    handlers: PanelHandlers;
    initial: readonly Waypoint[];
} | null = null;
let shown: string[] = [];
let pickingShown: boolean[] = [];
/** The messages of the application. */
const _toasts = { error: vi.fn(), warning: vi.fn() };
/** What the double of the map was asked to put on it. */
const _pins = new Map<string, { className: string }>();
/** The click listeners of the double of the map. */
const _clicks = new Set<(e: unknown) => void>();
let setTo: readonly Waypoint[] | null = null;

vi.mock("../ui/itinerary-panel.js", () => ({
    PANE_ID: "routing",
    openItineraryPanel: (labels: PanelLabels, handlers: PanelHandlers, initial: Waypoint[]) => {
        captured = { labels, handlers, initial };
        // The list this double holds, so `addWaypoint` can report a REAL one back.
        let list: readonly Waypoint[] = [...(initial ?? [])];
        const p: ItineraryPanel = {
            // A destination is appended like any stop here: this double measures the controller.
            setDestination: (w) => p.addWaypoint(w),
            setWaypoints: (w) => {
                list = w;
                setTo = w;
                handlers.onChange(list, false);
            },
            // 🛑 It calls `onChange`, and that is not decoration. The controller keeps its own
            // copy of the itinerary and learns of every edit through this callback — the real
            // panel does exactly this. A no-op double left the controller believing the list
            // was empty, and the first test to depend on a stop added through `openPanel`
            // failed accusing the controller of dropping it.
            addWaypoint: (wp) => {
                list = [...list, wp];
                handlers.onChange(list, false);
            },
            setRoute: () => {},
            showFailure: (r) => shown.push(String(r)),
            // Required. ⚠️ The controller also calls it from `onClose`, so a
            // double omitting it throws during teardown — not during use.
            setPicking: (on) => void pickingShown.push(on),
            destroy: () => {},
            // Required. ⚠️ Third member this double has had to track as the
            // panel widens — and each omission reads as a controller defect
            // rather than a double lagging behind.
            setComputing: () => {},
            close: () => {},
        };
        return p;
    },
}));

let _provider: unknown = null;
vi.mock("../provider.js", () => ({
    createProvider: () => {
        if (_provider instanceof Error) throw _provider;
        return _provider;
    },
}));
/** What the doubled publication answers — toggled to exercise both paths of `show()`. */
let _published: unknown = { ok: false, reason: "no-such-layer", layerId: "x" };
/** The routes handed to the publication, in order. */
const _publishedRoutes: unknown[] = [];
vi.mock("../publish.js", () => ({
    publishRoute: (route: unknown) => (_publishedRoutes.push(route), _published),
    clearRoute: () => ({ ok: true, layerId: "x", features: 0 }),
}));

/** The fit requests the doubled map received. */
const _fits: unknown[][] = [];

let _origin: unknown = { ok: false, reason: "unavailable" };
/** What the doubled capability accessor answers. */
let _capabilityOn = true;
/** Whether the core follows the position. */
let _watching = false;
/** The `modules.routing` branch the doubled configuration answers. */
let _config: Record<string, unknown> = {};
vi.mock("../origin.js", () => ({ originFromUserPosition: async () => _origin }));
/**
 * The plugin registry the double returns.
 *
 * ⚠️ `undefined` by default: with no reachable registry, `guidanceHandler()`
 * provides NO handler and the panel creates no guidance button. It is the
 * state of an integrator who has not installed `navigation`, and the one the
 * existing tests must see — otherwise they would measure a panel different
 * from theirs.
 */
let _plugins: Record<string, unknown> | undefined;
/** `GeoLeaf.Navigation`, as a test installs it. */
let _navigation: unknown;

vi.mock("@geoleaf/host-runtime", () => ({
    showPane: () => true,
    lowerSheet: async () => false,
    raiseSheet: async () => undefined,
    // ⚠️ Required: `compute()` reaches `travelProfile()`, which reads the
    // configuration. Without this seam it throws BEFORE any decision, and four
    // tests fail accusing the controller of having stopped reporting its
    // refusals. Second time this incomplete mock reads as a defect of the code it doubles.
    coreConfigGet: (path: string) => (path === "modules.routing" ? _config : {}),
    tLabel: (k: string) => k,
    getActiveLang: () => "fr",
    getGeoLeaf: () => ({
        ...(_plugins && { plugins: _plugins, Navigation: _navigation }),
        Core: {
            getMap: () => ({
                createMarker: (id: string, _at: unknown, o: { className: string }) =>
                    void _pins.set(id, o),
                removeMarker: (id: string) => void _pins.delete(id),
            }),
        },
    }),
    getUINotifications: () => _toasts,
    savesThroughShareSheet: () => false,
    metresBetween: () => 1000,
    enterExclusiveMode: () => {},
    exitExclusiveMode: () => {},
    // ⚠️ A map MUTE about its bounds: `fit-route.ts` then fits, which is
    // exactly its intended behaviour on a freshly created map. That is what
    // makes the wiring observable here without reproducing view geometry.
    getNativeMap: () => ({
        fitBounds: (...a: unknown[]) => _fits.push(a),
        on: (_type: string, fn: (e: unknown) => void) => void _clicks.add(fn),
        off: (_type: string, fn: (e: unknown) => void) => void _clicks.delete(fn),
    }),
    Log: { warn: () => {}, error: () => {}, info: () => {} },
    // The guidance entry point needs the geolocation capability; this file measures the
    // registry's side of the decision, so the capability answers present.
    isCapabilityOn: () => _capabilityOn,
    isGeolocationEnabled: () => _capabilityOn,
    isGeolocationWatching: () => _watching,
}));

const { clearRouteCache } = await import("../route-cache.js");
const { openPanel, destroyPanel, goTo, currentItinerary, replaceItinerary } =
    await import("../itinerary.js");

beforeEach(() => {
    // ⚠️ The route cache is MODULE STATE, like the panel. Without this reset,
    // a test's second computation serves the answer the first cached — hence
    // no provider call, hence no refusal to observe, and four tests fail
    // accusing the code of having stopped reporting its errors.
    clearRouteCache();

    // ⚠️ The controller REUSES an open panel rather than stacking a second overlay — a
    // deliberate property, and one the harness has to respect: without closing the previous
    // one, `openPanel` returns it and never calls the mocked opener, so `captured` stays null.
    // The failure looks like a broken mock and is the subject under test behaving correctly.
    destroyPanel();
    captured = null;
    shown = [];
    pickingShown = [];
    _toasts.error.mockClear();
    _toasts.warning.mockClear();
    setTo = null;
    _provider = null;
    _config = {};
});

describe("the labels it resolves", () => {
    it("names every refusal with its OWN key — sauf « pas de serveur », dit d'une seule façon", () => {
        openPanel();
        const f = captured!.labels.failure;
        expect([
            f("timeout"),
            f("network"),
            f("http"),
            f("malformed"),
            f("no-route"),
            f("out-of-reach"),
            f("cap-reached"),
            f("no-layer"),
            f("origin-denied"),
            f("origin-no-fix"),
            f("origin-unavailable"),
        ]).toEqual([
            // No server to calculate, whatever the cause: the same sentence, the same thing to do.
            "routing.error.noServer",
            "routing.error.noServer",
            "routing.error.noServer",
            "routing.error.malformed",
            "routing.error.noRoute",
            "routing.error.outOfReach",
            "routing.error.capReached",
            "routing.error.noLayer",
            "routing.error.originDenied",
            "routing.error.originNoFix",
            "routing.error.originUnavailable",
        ]);
    });

    it("formats a distance in the unit a reader expects at that magnitude", () => {
        openPanel();
        const leg = captured!.labels.leg;
        expect(leg(450, 60, false)).toContain("450 m");
        expect(leg(1500, 60, false)).toContain("1,5 km");
    });

    it("formats a duration in whole minutes, then in hours", () => {
        // Whole minutes is the precision a travel estimate can honestly carry: seconds would
        // promise an accuracy no routing engine has.
        openPanel();
        const leg = captured!.labels.leg;
        expect(leg(0, 90, false)).toContain("2 min");
        expect(leg(0, 3900, false)).toContain("1 h 05");
    });
});

describe("a straight line has no time to tell", () => {
    it("🛑 says « en ligne droite » for a straight leg, never « 0 min »", () => {
        openPanel();
        expect(captured!.labels.leg(1500, 0, true)).toBe("1,5 km · routing.leg.straight");
    });

    it("omits the time of a route that has none", () => {
        openPanel();
        expect(captured!.labels.total(1500, 0)).toBe("1,5 km");
        expect(captured!.labels.total(1500, 60)).toBe("1,5 km · 1 min");
    });
});

describe("an engine adapter that throws", () => {
    it("🛑 is reported in the panel, and leaves no unhandled rejection behind", async () => {
        const unhandled: unknown[] = [];
        const onUnhandled = (reason: unknown): void => void unhandled.push(reason);
        process.on("unhandledRejection", onUnhandled);
        try {
            openPanel();
            _provider = {
                id: "x",
                route: async () => {
                    throw new TypeError("Cannot read properties of null (reading 'distance')");
                },
            };
            captured!.handlers.onCompute([]);
            // Two turns: one for the rejection to settle, one for Node to report it.
            await new Promise((r) => setTimeout(r, 0));
            await new Promise((r) => setTimeout(r, 0));
            expect(unhandled).toEqual([]);
            expect(shown).toEqual(["malformed"]);
        } finally {
            process.off("unhandledRejection", onUnhandled);
            destroyPanel();
        }
    });
});

describe("what the controller does not wait for", () => {
    /** What was rejected with nobody to hear it while `gesture` ran. */
    async function rejectedBy(gesture: () => void): Promise<unknown[]> {
        const unhandled: unknown[] = [];
        const onUnhandled = (reason: unknown): void => void unhandled.push(reason);
        process.on("unhandledRejection", onUnhandled);
        try {
            gesture();
            await new Promise((r) => setTimeout(r, 5));
            return unhandled;
        } finally {
            process.off("unhandledRejection", onUnhandled);
            destroyPanel();
        }
    }

    it("a publication that throws is said, and rejects nothing", async () => {
        openPanel();
        _provider = {
            id: "x",
            route: async () => ({
                ok: true,
                route: { waypoints: [], legs: [], geometry: "", distance: 1, duration: 1 },
            }),
        };
        _published = null;
        expect(await rejectedBy(() => captured?.handlers.onCompute([]))).toEqual([]);
        expect(shown).toEqual(["malformed"]);
        _published = { ok: false, reason: "no-such-layer", layerId: "x" };
    });

    it("an engine that cannot be built is said, and rejects nothing", async () => {
        openPanel();
        _provider = new Error("unreadable configuration");
        expect(await rejectedBy(() => captured?.handlers.onCompute([]))).toEqual([]);
        expect(shown).toEqual(["malformed"]);
    });

    it("a position that cannot be asked for rejects nothing", async () => {
        openPanel();
        _origin = null;
        expect(await rejectedBy(() => captured?.handlers.onUseMyPosition())).toEqual([]);
        _origin = { ok: false, reason: "unavailable" };
    });
});

describe("the travel mode", () => {
    /** Computes once and returns the request the engine received. */
    async function requested(): Promise<Record<string, unknown>> {
        const seen: Record<string, unknown>[] = [];
        _provider = {
            id: "x",
            route: async (r: Record<string, unknown>) => (
                seen.push(r),
                { ok: false, reason: "timeout" }
            ),
        };
        captured!.handlers.onCompute([]);
        await new Promise((r) => setTimeout(r, 0));
        return seen[0]!;
    }

    it("🛑 provides no selector below two modes", () => {
        openPanel();
        expect(captured!.handlers.modes).toBeUndefined();
        destroyPanel();
        _config = { modes: ["hike"] };
        openPanel();
        expect(captured!.handlers.modes).toBeUndefined();
    });

    it("🛑 the picked mode is the one asked, with the difficulty in hike only", async () => {
        _config = { modes: ["car", "hike"], maxHikingDifficulty: 4 };
        openPanel();
        expect(captured!.handlers.modes).toMatchObject({
            offered: ["car", "hike"],
            selected: "car",
        });
        expect(await requested()).not.toHaveProperty("maxHikingDifficulty");
        captured!.handlers.modes!.onSelect("hike");
        expect(await requested()).toMatchObject({ profile: "hike", maxHikingDifficulty: 4 });
    });

    it("a destroyed panel forgets the pick", () => {
        _config = { modes: ["car", "hike"] };
        openPanel();
        captured!.handlers.modes!.onSelect("hike");
        destroyPanel();
        openPanel();
        expect(captured!.handlers.modes!.selected).toBe("car");
    });
});

describe("computing", () => {
    it("says `refused` when no provider could be built", () => {
        // Covers both "no adapter for this id" and "the endpoint was not accepted" — the two the
        // factory answers null for, and both a configuration problem the user cannot fix by
        // retrying.
        openPanel();
        captured!.handlers.onCompute([]);
        expect(shown).toEqual(["refused"]);
    });

    it("passes the engine's own reason through, unchanged", async () => {
        _provider = { id: "x", route: async () => ({ ok: false, reason: "timeout" }) };
        openPanel();
        captured!.handlers.onCompute([]);
        await new Promise((r) => setTimeout(r, 0));
        expect(shown).toEqual(["timeout"]);
    });

    it("🛑 une publication RÉUSSIE fait cadrer la carte — le câblage, pas le mécanisme", async () => {
        // 🛑 This assertion was missing, and its mutation came out GREEN:
        // `fit-route.ts` was fully tested, and nothing proved `show()` calls
        // it. Third time in a row the missing guard is the WIRING's, never the mechanism's.
        _published = { ok: true, layerId: "x", features: 3 };
        _fits.length = 0;
        _provider = {
            id: "x",
            route: async () => ({
                ok: true,
                route: {
                    distance: 1,
                    duration: 1,
                    legs: [],
                    geometry: "",
                    waypoints: [{ coordinates: [1, 2] }],
                },
            }),
        };
        openPanel();
        captured!.handlers.onCompute([]);
        await new Promise((r) => setTimeout(r, 0));
        expect(_fits).toHaveLength(1);
        _published = { ok: false, reason: "no-such-layer", layerId: "x" };
    });

    it("🛑 une publication ÉCHOUÉE ne cadre PAS", async () => {
        // Moving the map for a line that was not drawn would leave someone in
        // front of an empty frame that just moved to show them nothing.
        _fits.length = 0;
        _provider = {
            id: "x",
            route: async () => ({
                ok: true,
                route: {
                    distance: 1,
                    duration: 1,
                    legs: [],
                    geometry: "",
                    waypoints: [{ coordinates: [1, 2] }],
                },
            }),
        };
        openPanel();
        captured!.handlers.onCompute([]);
        await new Promise((r) => setTimeout(r, 0));
        expect(_fits).toHaveLength(0);
    });

    it("🛑 une réponse revenue APRÈS une modification des étapes n'est ni dessinée ni cadrée", async () => {
        _published = { ok: true, layerId: "x", features: 3 };
        _publishedRoutes.length = 0;
        const route = { distance: 1, duration: 1, legs: [], geometry: "", waypoints: [] };
        _provider = { id: "x", route: async () => ({ ok: true, route }) };
        openPanel();
        captured!.handlers.onCompute([]);
        captured!.handlers.onChange([], false);
        await new Promise((r) => setTimeout(r, 0));
        expect(_publishedRoutes).toEqual([]);
        _published = { ok: false, reason: "no-such-layer", layerId: "x" };
    });

    it("says `no-layer` when a route computed but could NOT be drawn", async () => {
        // 🛑 Not a success to stay silent about: the user asked for a line on a map and there is
        // none. The message says which of the two steps failed.
        _provider = {
            id: "x",
            route: async () => ({
                ok: true,
                route: { distance: 1, duration: 1, legs: [], geometry: "" },
            }),
        };
        openPanel();
        captured!.handlers.onCompute([]);
        await new Promise((r) => setTimeout(r, 0));
        expect(shown).toEqual(["no-layer"]);
    });
});

describe("the itinerary, from outside the panel", () => {
    const stops: Waypoint[] = [{ coordinates: [0, 0] }, { coordinates: [1, 1], name: "B" }];

    it("replaces the stops, computes, and answers whether a route is there", async () => {
        _published = { ok: true, layerId: "x", features: 1 };
        _provider = {
            id: "x",
            route: async () => ({
                ok: true,
                route: { waypoints: stops, legs: [], geometry: "", distance: 1, duration: 1 },
            }),
        };
        expect(await replaceItinerary(stops)).toBe(true);
        expect(currentItinerary()).toEqual(stops);
        expect(await replaceItinerary([])).toBe(false);
        expect(currentItinerary()).toEqual([]);
    });

    it("answers `false` when the engine does not", async () => {
        _provider = { id: "x", route: async () => ({ ok: false, reason: "timeout" }) };
        expect(await replaceItinerary(stops)).toBe(false);
        expect(currentItinerary()).toEqual(stops);
    });

    it("hands out a copy: changing it changes nothing here", async () => {
        openPanel(stops);
        (currentItinerary() as Waypoint[]).pop();
        expect(currentItinerary()).toHaveLength(2);
    });
});

describe("the stops, on the map", () => {
    const click = (lng: number, lat: number): void => {
        for (const fn of [..._clicks]) fn({ lngLat: { lng, lat } });
    };
    const looks = (): string[] => [..._pins.values()].map((p) => p.className.split("--")[1]!);

    it("🛑 stand there from the first click, told apart by their place in the itinerary", () => {
        openPanel();
        captured!.handlers.onPickOnMap();
        click(1, 1);
        expect(looks()).toEqual(["origin"]);
        click(2, 2);
        click(3, 3);
        expect(looks()).toEqual(["origin", "via", "destination"]);
        destroyPanel();
        expect(looks()).toEqual([]);
    });

    it("are given one after the other, until the same button is pressed again", () => {
        openPanel();
        captured!.handlers.onPickOnMap();
        click(1, 1);
        click(2, 2);
        expect(pickingShown).toEqual([true]);
        captured!.handlers.onPickOnMap();
        expect(pickingShown).toEqual([true, false]);
        click(3, 3);
        expect(looks()).toHaveLength(2);
    });

    it("stop being asked for at the last one the profile allows", () => {
        _config = { maxWaypoints: 2 };
        openPanel();
        captured!.handlers.onPickOnMap();
        click(1, 1);
        click(2, 2);
        expect(pickingShown).toEqual([true, false]);
        expect(shown).toEqual(["cap-reached"]);
    });
});

describe("a failure is said over the map too", () => {
    it.each(["timeout", "network", "http"])("%s: no server to calculate", async (reason) => {
        _provider = { id: "x", route: async () => ({ ok: false, reason }) };
        openPanel();
        captured!.handlers.onCompute([]);
        await new Promise((r) => setTimeout(r, 0));
        expect(_toasts.error).toHaveBeenCalledWith("routing.error.noServer");
    });

    it("no engine at all: the same words", () => {
        openPanel();
        captured!.handlers.onCompute([]);
        expect(_toasts.error).toHaveBeenCalledWith("routing.error.noServer");
    });

    it("🛑 a route straight from end to end: the engine covers none of it", async () => {
        _published = { ok: true, layerId: "x", features: 3 };
        _provider = {
            id: "x",
            attribution: "",
            route: async () => ({ ok: false, reason: "no-route" }),
        };
        openPanel();
        captured!.handlers.onCompute([{ coordinates: [1, 2] }, { coordinates: [1, 3] }]);
        await new Promise((r) => setTimeout(r, 0));
        expect(_toasts.warning).toHaveBeenCalledWith("routing.error.notCovered");
        _published = { ok: false, reason: "no-such-layer", layerId: "x" };
    });
});

describe("go there", () => {
    const target = { coordinates: [3, 4] as [number, number], name: "Cible" };
    const route = vi.fn(async (_request: { waypoints: readonly Waypoint[] }) => ({
        ok: false,
        reason: "network",
    }));
    beforeEach(() => {
        route.mockClear();
        _toasts.warning.mockClear();
        _provider = { route };
        setTo = null;
        _origin = { ok: true, waypoint: { coordinates: [1, 2], name: "routing.origin.you" } };
    });
    afterEach(() => {
        _watching = false;
    });

    it("🛑 GPS off: says so, asks for no position, and computes nothing", async () => {
        await goTo(target);
        expect(_toasts.warning).toHaveBeenCalledWith("routing.origin.off");
        expect(setTo).toBeNull();
        expect(route).not.toHaveBeenCalled();
        // « Your position » then gives the start, and the route with it.
        captured!.handlers.onUseMyPosition();
        await vi.waitFor(() => expect(route).toHaveBeenCalledTimes(1));
        expect(route.mock.calls[0]![0].waypoints.map((w) => w.name)).toEqual([
            "routing.origin.you",
            "Cible",
        ]);
    });

    it("GPS on: leaves from the position, and computes at once", async () => {
        _watching = true;
        await goTo(target);
        await vi.waitFor(() => expect(route).toHaveBeenCalledTimes(1));
        expect(setTo?.map((w) => w.name)).toEqual(["routing.origin.you", "Cible"]);
        expect(_toasts.warning).not.toHaveBeenCalledWith("routing.origin.off");
    });
});

describe("your position", () => {
    it("PREPENDS it — the journey starts there", async () => {
        // Appending would make the user their own destination: a route of length zero.
        _origin = { ok: true, waypoint: { coordinates: [1, 2], name: "routing.origin.you" } };
        openPanel([{ coordinates: [3, 4], name: "Cible" }]);
        captured!.handlers.onUseMyPosition();
        await vi.waitFor(() => expect(setTo).not.toBeNull());
        expect(setTo?.[0]?.name).toBe("routing.origin.you");
        expect(setTo?.[1]?.name).toBe("Cible");
    });

    it("reports each refusal with its OWN reason, never folded into a routing failure", async () => {
        // 🛑 A refused permission is NOT a routing failure. Folding it onto
        // `refused` would tell the user their configuration is at fault, when
        // it is they who said no — and the next step they must know is unrelated.
        for (const [reason, expected] of [
            ["denied", "origin-denied"],
            ["no-fix", "origin-no-fix"],
            ["unavailable", "origin-unavailable"],
        ] as const) {
            shown = [];
            destroyPanel();
            captured = null;
            _origin = { ok: false, reason };
            openPanel();
            captured!.handlers.onUseMyPosition();
            await vi.waitFor(() => expect(shown).toEqual([expected]));
        }
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// The guidance trigger. Added BELOW the existing tests, which pass
// unchanged: with no reachable registry, no button is created, and that is
// the state they already measured.
// ─────────────────────────────────────────────────────────────────────────────

describe("le point d'entrée du guidage", () => {
    afterEach(() => {
        _plugins = undefined;
        _capabilityOn = true;
    });

    it("ne fournit aucun handler sans la capacité de géolocalisation", () => {
        // The guidance follows the GPS: without it, a session could only wait for a fix.
        _plugins = { isLoaded: () => false, isLazyAvailable: (n: string) => n === "navigation" };
        _capabilityOn = false;
        openPanel();
        expect(captured?.handlers.onStartGuidance).toBeUndefined();
    });

    it("🛑 ne fournit AUCUN handler quand `navigation` est introuvable", () => {
        // Its absence IS the guard: the panel then creates no button at all,
        // stronger than a hidden button. An integrator who has not installed
        // the plugin does not have this feature — showing them its greyed
        // shape would invite hunting for a setting that does not exist.
        _plugins = { isLoaded: () => false, isLazyAvailable: () => false };
        openPanel();
        expect(captured?.handlers.onStartGuidance).toBeUndefined();
    });

    it("🛑 le fournit sur `isLazyAvailable` SEUL — jamais sur `isLoaded`", () => {
        // A lazy plugin only enters the registry after loading, and the one
        // gesture that would load it is this button. Gating on `isLoaded`
        // would hide the entry point behind the condition it serves to satisfy
        // — the exact trap that forces `routing` itself to stay eager, met
        // from the other side.
        _plugins = { isLoaded: () => false, isLazyAvailable: (n: string) => n === "navigation" };
        openPanel();
        expect(typeof captured?.handlers.onStartGuidance).toBe("function");
    });

    it("le fournit aussi quand le plugin est DÉJÀ chargé", () => {
        // Reopening the panel after a guidance session must not make the
        // button vanish: at that point `isLazyAvailable` may answer `false`,
        // the plugin having moved to the loaded side.
        _plugins = { isLoaded: (n: string) => n === "navigation", isLazyAvailable: () => false };
        openPanel();
        expect(typeof captured?.handlers.onStartGuidance).toBe("function");
    });

    it("🛑 un itinéraire RECALCULÉ pendant le guidage est redessiné sur la carte", async () => {
        // The guidance adopted the recomputed route and followed it — while the map kept the
        // old line, the one the driver had just left (spec: published through the core's seam).
        const route = (tag: string) => ({
            distance: 1,
            duration: 1,
            legs: [],
            geometry: "",
            waypoints: [{ coordinates: [1, 2] }],
            tag,
        });
        _published = { ok: true, layerId: "x", features: 3 };
        let call = 0;
        _provider = {
            id: "x",
            route: async () => ({ ok: true, route: route(call++ === 0 ? "initial" : "recalculé") }),
        };
        const load = vi.fn().mockResolvedValue(undefined);
        const start = vi.fn();
        _plugins = { isLoaded: () => false, isLazyAvailable: () => true, load };
        _navigation = { start };
        try {
            openPanel();
            captured!.handlers.onCompute([]);
            await new Promise((r) => setTimeout(r, 0));
            captured?.handlers.onStartGuidance?.();
            await new Promise((r) => setTimeout(r, 0));
            const deps = start.mock.calls[0]![2] as {
                recompute(from: [number, number], remaining: unknown[]): Promise<unknown>;
            };
            _publishedRoutes.length = 0;

            await deps.recompute([1, 2], []);

            expect(_publishedRoutes).toEqual([expect.objectContaining({ tag: "recalculé" })]);
        } finally {
            _navigation = undefined;
            _published = { ok: false, reason: "no-such-layer", layerId: "x" };
        }
    });

    it("🛑 un moteur qui lève pendant un recalcul rend un échec, jamais un rejet", async () => {
        // Guidance does not catch: a rejection there is unhandled, and it asks again at once.
        const route = { distance: 1, duration: 1, legs: [], geometry: "", waypoints: [] };
        _published = { ok: true, layerId: "x", features: 3 };
        let calls = 0;
        _provider = {
            id: "x",
            route: async () => {
                if (calls++ > 0) throw new TypeError("unreadable");
                return { ok: true, route };
            },
        };
        const start = vi.fn();
        _plugins = {
            isLoaded: () => false,
            isLazyAvailable: () => true,
            load: vi.fn().mockResolvedValue(undefined),
        };
        _navigation = { start };
        try {
            openPanel();
            captured!.handlers.onCompute([]);
            await new Promise((r) => setTimeout(r, 0));
            captured?.handlers.onStartGuidance?.();
            await new Promise((r) => setTimeout(r, 0));
            const deps = start.mock.calls[0]![2] as {
                recompute(from: [number, number], remaining: unknown[]): Promise<unknown>;
            };
            _publishedRoutes.length = 0;
            await expect(deps.recompute([1, 2], [])).resolves.toEqual({
                ok: false,
                reason: "malformed",
            });
            expect(_publishedRoutes).toEqual([]);
        } finally {
            _navigation = undefined;
            _published = { ok: false, reason: "no-such-layer", layerId: "x" };
        }
    });

    it("🛑 un recalcul SANS chemin ne tire aucun trait droit, et garde le mode du départ", async () => {
        // A line to the arrival would replace the good route being followed. And the mode is the
        // one guidance left with, whatever is picked in the panel since.
        const asked: { profile: string }[] = [];
        _config = { modes: ["car", "hike"] };
        _published = { ok: true, layerId: "x", features: 3 };
        const route = { distance: 1, duration: 1, legs: [], geometry: "", waypoints: [] };
        _provider = {
            id: "x",
            route: async (r: { profile: string }) => (
                asked.push(r),
                asked.length === 1 ? { ok: true, route } : { ok: false, reason: "no-route" }
            ),
        };
        const start = vi.fn();
        _plugins = {
            isLoaded: () => false,
            isLazyAvailable: () => true,
            load: vi.fn().mockResolvedValue(undefined),
        };
        _navigation = { start };
        try {
            openPanel();
            captured!.handlers.modes!.onSelect("hike");
            captured!.handlers.onCompute([]);
            await new Promise((r) => setTimeout(r, 0));
            captured?.handlers.onStartGuidance?.();
            await new Promise((r) => setTimeout(r, 0));
            const deps = start.mock.calls[0]![2] as {
                recompute(from: [number, number], remaining: unknown[]): Promise<unknown>;
            };
            captured!.handlers.modes!.onSelect("car");
            _publishedRoutes.length = 0;

            const answer = await deps.recompute([1, 2], [{ coordinates: [3, 4] }]);

            expect(answer).toEqual({ ok: false, reason: "no-route" });
            expect(_publishedRoutes).toEqual([]);
            expect(asked.map((r) => r.profile)).toEqual(["hike", "hike"]);
        } finally {
            _navigation = undefined;
            _published = { ok: false, reason: "no-such-layer", layerId: "x" };
        }
    });

    it("🛑 un recalcul revenu APRÈS une modification des étapes n'est ni dessiné ni retenu", async () => {
        // The answer of a recompute in flight described an itinerary the user had since
        // changed: drawn, a line computed from the old GPS position came back on the map, and
        // « Démarrer le guidage » would have left on it.
        const route = (tag: string) => ({
            distance: 1,
            duration: 1,
            legs: [],
            geometry: "",
            waypoints: [{ coordinates: [1, 2] }],
            tag,
        });
        _published = { ok: true, layerId: "x", features: 3 };
        let release: (() => void) | undefined;
        let call = 0;
        _provider = {
            id: "x",
            route: async () => {
                if (call++ === 0) return { ok: true, route: route("initial") };
                await new Promise<void>((r) => (release = r));
                return { ok: true, route: route("en retard") };
            },
        };
        const load = vi.fn().mockResolvedValue(undefined);
        const start = vi.fn();
        _plugins = { isLoaded: () => false, isLazyAvailable: () => true, load };
        _navigation = { start };
        try {
            openPanel();
            captured!.handlers.onCompute([]);
            await new Promise((r) => setTimeout(r, 0));
            captured?.handlers.onStartGuidance?.();
            await new Promise((r) => setTimeout(r, 0));
            const deps = start.mock.calls[0]![2] as {
                recompute(from: [number, number], remaining: unknown[]): Promise<unknown>;
            };
            _publishedRoutes.length = 0;

            const flying = deps.recompute([1, 2], []);
            await new Promise((r) => setTimeout(r, 0));
            captured!.handlers.onChange([], false);
            release!();
            await flying;

            expect(_publishedRoutes).toEqual([]);
            // Nothing to guide on: the late route was not kept as the last one.
            start.mockClear();
            captured?.handlers.onStartGuidance?.();
            await new Promise((r) => setTimeout(r, 0));
            expect(start).not.toHaveBeenCalled();
        } finally {
            _navigation = undefined;
            _published = { ok: false, reason: "no-such-layer", layerId: "x" };
        }
    });

    it("🛑 un panneau NEUF ne garde AUCUN itinéraire d'une session précédente", async () => {
        const load = vi.fn().mockResolvedValue(undefined);
        const start = vi.fn();
        _plugins = { isLoaded: () => false, isLazyAvailable: () => true, load };
        const g = globalThis as unknown as { GeoLeaf?: unknown };
        const previous = g.GeoLeaf;
        g.GeoLeaf = { Navigation: { start } };
        try {
            openPanel();
            captured?.handlers.onStartGuidance?.();
            await new Promise((r) => setTimeout(r, 0));
            // 🛑 Defect found while writing this test: `lastRoute` is MODULE
            // state, and it survived the panel's closing. Reopening after a
            // session would have started guidance on a line the user no longer
            // sees — the new panel displays no figure, and the button would
            // have left on the old computation. A guidance following a line
            // not before your eyes is the worst of both worlds: it looks like it works.
            expect(start).not.toHaveBeenCalled();
            expect(load).not.toHaveBeenCalled();
        } finally {
            g.GeoLeaf = previous;
        }
    });
});
