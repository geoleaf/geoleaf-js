/**
 * Unit tests — following a circuit: a line of the map, never recomputed.
 *
 * Driven through the wired runtime, from what the platform emits to what the interface receives:
 * the traps of a loop are about the ORDER in which projection, exit and arrival are decided, and a
 * test of one of them alone would not see them.
 *
 * 🛑 No network calls: `recompute` is a spy, and its count is the assertion.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createGuidanceRuntime, type GuidanceConfig } from "../engine/runtime.js";
import { buildTrack, type Position } from "../engine/snap.js";
import type { GuidanceView } from "../guidance-contract.js";

const CONFIG: GuidanceConfig = {
    arrivalRadiusMetres: 30,
    offRouteThresholdMetres: 40,
    confirmExit: 3,
    confirmReturn: 2,
    retryAfterFixes: 2,
    maxRetryFixes: 8,
};

/** Metres to degrees of latitude, and of longitude at the equator where these lines lie. */
const M = 1 / 111_195;

/** A point given in metres east and north of the origin. */
const at = (east: number, north: number): Position => [east * M, north * M];

/** A square loop of 4 km, closed: its last vertex is its first. */
const LOOP: readonly Position[] = [at(0, 0), at(1000, 0), at(1000, 1000), at(0, 1000), at(0, 0)];

/** A trail of 1 km walked out, then back on itself. */
const OUT_AND_BACK: readonly Position[] = [at(0, 0), at(1000, 0), at(0, 0)];

/** The route `routing` builds from a circuit: one leg, no step. */
function circuitRoute(line: readonly Position[]) {
    const distance = buildTrack(line).length;
    return {
        distance,
        duration: 0,
        geometry: "",
        provider: "circuit",
        waypoints: [{ coordinates: line[0] }, { coordinates: line[line.length - 1] }],
        legs: [{ distance, duration: 0, steps: [] }],
    } as unknown as import("@geoleaf-plugins/routing").RouteResult;
}

/** Follows a line, and walks on it. */
function follow(line: readonly Position[], kind: "circuit" | "route" = "circuit") {
    let emit: ((p: GeolocationPosition) => void) | null = null;
    vi.stubGlobal("navigator", {
        geolocation: {
            watchPosition: (f: (p: GeolocationPosition) => void) => ((emit = f), 1),
            clearWatch: vi.fn(),
        },
    });
    const listeners: (() => void)[] = [];
    const doc = {
        visibilityState: "visible",
        addEventListener: (_: string, f: () => void) => void listeners.push(f),
        removeEventListener: () => {},
    };
    const recompute = vi.fn(async () => ({ ok: false, reason: "refused" }) as never);
    const turned = vi.fn();
    const runtime = createGuidanceRuntime({
        kind,
        onTurnedRound: turned,
        config: CONFIG,
        recompute,
        decodeGeometry: () => line,
        doc: doc as unknown as Document,
    });
    const views: GuidanceView[] = [];
    runtime.onView((view) => views.push(view));
    runtime.start(circuitRoute(line), line);
    let clock = 1_755_800_000_000;
    return {
        runtime,
        recompute,
        turned,
        views,
        /** One fix, a minute after the previous one, and the view it yields. */
        walk(east: number, north: number, heading: number | null = null): GuidanceView {
            clock += 60_000;
            const [longitude, latitude] = at(east, north);
            const coords = { longitude, latitude, accuracy: 8, heading, speed: 1 };
            emit!({ coords, timestamp: clock } as unknown as GeolocationPosition);
            return views.at(-1) as GuidanceView;
        },
        /** The phone goes into a pocket, then comes out. */
        pocket(): void {
            doc.visibilityState = "hidden";
            listeners.forEach((f) => f());
            doc.visibilityState = "visible";
        },
    };
}

/** Walks the sides of a line, one fix every 100 m. */
function walkAlong(session: ReturnType<typeof follow>, corners: readonly [number, number][]): void {
    for (let i = 1; i < corners.length; i++) {
        const [x0, y0] = corners[i - 1]!;
        const [x1, y1] = corners[i]!;
        const steps = Math.round(Math.hypot(x1 - x0, y1 - y0) / 100);
        for (let s = 1; s <= steps; s++) {
            session.walk(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps);
        }
    }
}

afterEach(() => vi.unstubAllGlobals());

describe("🛑 une boucle — le départ et l'arrivée sont au même endroit", () => {
    let session: ReturnType<typeof follow>;
    beforeEach(() => (session = follow(LOOP)));

    it("au départ, tout reste à parcourir — et ce n'est PAS une arrivée", () => {
        // North of the start: the nearest point of the line is on its LAST side, 15 m before the end.
        const view = session.walk(2, 15);
        expect(view.state).toBe("navigating");
        expect(view.circuit?.travelled).toBeLessThan(20);
        expect(view.circuit?.remaining).toBeGreaterThan(3900);
    });

    it("le tour fait, la fin est une arrivée", () => {
        session.walk(0, 0);
        walkAlong(session, [
            [0, 0],
            [1000, 0],
            [1000, 1000],
            [0, 1000],
        ]);
        expect(session.views.at(-1)?.state).toBe("navigating");
        expect(session.views.at(-1)?.circuit?.remaining).toBeCloseTo(1000, -1);
        walkAlong(session, [
            [0, 1000],
            [0, 0],
        ]);
        expect(session.views.at(-1)?.state).toBe("arrived");
        expect(session.views.at(-1)?.circuit?.remaining).toBeLessThan(30);
    });

    it("ressorti d'une poche près du point de départ, on reprend où l'on en était", () => {
        session.walk(0, 0);
        walkAlong(session, [
            [0, 0],
            [1000, 0],
            [1000, 1000],
            [0, 1000],
        ]);
        walkAlong(session, [
            [0, 1000],
            [0, 100],
        ]);
        session.pocket();
        const view = session.walk(0, 35);
        expect(view.circuit?.travelled).toBeGreaterThan(3900);
    });
});

describe("un aller-retour — chaque point est parcouru deux fois", () => {
    it("ressorti d'une poche à l'aller, on est toujours à l'aller", () => {
        const session = follow(OUT_AND_BACK);
        session.walk(0, 0);
        walkAlong(session, [
            [0, 0],
            [300, 0],
        ]);
        session.pocket();
        expect(session.walk(400, 5).circuit?.travelled).toBeCloseTo(400, -1);
    });

    it("après le demi-tour, la progression continue — et le retour au départ est l'arrivée", () => {
        const session = follow(OUT_AND_BACK);
        // One fix every 5 m, turning 10 m short of the end of the trail.
        for (let x = 0; x <= 990; x += 5) session.walk(x, 3);
        for (let x = 985; x >= 500; x -= 5) session.walk(x, -3);
        expect(session.views.at(-1)?.circuit?.travelled).toBeCloseTo(1500, -1);
        for (let x = 495; x >= 10; x -= 5) session.walk(x, 3);
        expect(session.views.at(-1)?.state).toBe("arrived");
    });

    it("un relevé qui recule de quelques mètres n'est pas un demi-tour", () => {
        const session = follow(OUT_AND_BACK);
        for (let x = 0; x <= 950; x += 5) session.walk(x, 0);
        expect(session.walk(930, 4).circuit?.travelled).toBeCloseTo(930, -1);
    });

    it("🛑 rebrousser chemin à mi-course n'est pas avoir fini le circuit", () => {
        const session = follow(OUT_AND_BACK);
        for (let x = 0; x <= 300; x += 5) session.walk(x, 0);
        for (let x = 295; x >= 0; x -= 5) session.walk(x, 0);
        expect(session.views.at(-1)?.state).toBe("navigating");
        expect(session.views.at(-1)?.circuit?.remaining).toBeGreaterThan(1900);
    });

    it("ressorti d'une poche au retour, on est toujours au retour", () => {
        const session = follow(OUT_AND_BACK);
        session.walk(0, 0);
        walkAlong(session, [
            [0, 0],
            [1000, 0],
            [600, 0],
        ]);
        session.pocket();
        expect(session.walk(500, 5).circuit?.travelled).toBeCloseTo(1500, -1);
    });
});

describe("des lacets serrés", () => {
    it("la progression ne saute pas d'un lacet à l'autre", () => {
        // Six legs of 200 m, 25 m apart: each runs against its neighbours, all within reach.
        const corners: [number, number][] = [];
        for (let i = 0; i < 6; i++) {
            const [from, to] = i % 2 ? [200, 0] : [0, 200];
            corners.push([from, i * 25], [to, i * 25]);
        }
        const session = follow(corners.map(([x, y]) => at(x, y)));
        let walked = 0;
        session.walk(0, 0);
        for (let i = 1; i < corners.length; i++) {
            const [x0, y0] = corners[i - 1]!;
            const [x1, y1] = corners[i]!;
            const length = Math.hypot(x1 - x0, y1 - y0);
            for (let d = 5; d <= length; d += 5) {
                const view = session.walk(
                    x0 + ((x1 - x0) * d) / length,
                    y0 + ((y1 - y0) * d) / length
                );
                if (view.state === "arrived") return;
                const error = Math.abs((view.circuit?.travelled ?? 0) - walked - d);
                expect(error, `lacet ${i}, à ${d} m`).toBeLessThan(40);
            }
            walked += length;
        }
        expect.unreachable("la fin des lacets est une arrivée");
    });
});

describe("🛑 commencer loin du circuit", () => {
    it("la fin du circuit pour point le plus proche n'est pas une arrivée", () => {
        // A straight trail, joined from beyond its end: every projection falls on the last vertex.
        const session = follow([at(0, 0), at(2000, 0)]);
        for (let i = 0; i < 6; i++) expect(session.walk(2300, i).state).not.toBe("arrived");
        expect(session.views.at(-1)?.state).toBe("rerouting");
    });

    it("🛑 commencé au bout du tracé, il se suit dans l'autre sens, jusqu'à son départ", () => {
        // A summit trail is often drawn from top to bottom, and is walked up.
        const session = follow([at(0, 0), at(2000, 0)]);
        const view = session.walk(1995, 5);
        expect(view.circuit?.remaining).toBeGreaterThan(1990);
        expect(view.state).toBe("navigating");
        expect(session.turned).toHaveBeenCalledTimes(1);
        expect(session.walk(1000, 0).circuit?.remaining).toBeCloseTo(1000, -1);
        // The direction is settled: passing near the other end does not change it.
        expect(session.walk(100, 0).circuit?.remaining).toBeCloseTo(100, -1);
        expect(session.walk(5, 0).state).toBe("arrived");
        expect(session.turned).toHaveBeenCalledTimes(1);
    });

    it("venu de loin, le sens se choisit en posant le pied sur le tracé", () => {
        const session = follow([at(0, 0), at(2000, 0)]);
        session.walk(2000, 900);
        expect(session.turned).not.toHaveBeenCalled();
        expect(session.walk(2000, 10).circuit?.remaining).toBeGreaterThan(1900);
        expect(session.turned).toHaveBeenCalledTimes(1);
    });

    it("rejoint à mi-chemin, ou sur une boucle, le sens du tracé est gardé", () => {
        const midway = follow([at(0, 0), at(2000, 0)]);
        midway.walk(1500, 0);
        midway.walk(1990, 0);
        expect(midway.turned).not.toHaveBeenCalled();
        const loop = follow([...LOOP.slice(0, -1), at(0, 30)]);
        loop.walk(0, 28);
        expect(loop.turned).not.toHaveBeenCalled();
    });
});

describe("hors du circuit", () => {
    let session: ReturnType<typeof follow>;
    beforeEach(() => {
        session = follow([at(0, 0), at(2000, 0)]);
        session.walk(0, 0);
        session.walk(200, 0);
    });

    /** Goes 300 m north of the line, for as many fixes as it takes to be believed. */
    const leave = (): GuidanceView => {
        session.walk(300, 300);
        session.walk(310, 300);
        return session.walk(320, 300);
    };

    it("donne la distance et la direction du point le plus proche", () => {
        expect(session.views.at(-1)?.circuit?.wayBack).toBeNull();
        const { circuit } = leave();
        expect(circuit?.wayBack?.distance).toBeCloseTo(300, -1);
        // Due south: the circuit runs west to east below the walker.
        expect(circuit?.wayBack?.bearing).toBeCloseTo(180, 0);
    });

    it("suit le marcheur LÀ OÙ IL EST, pas sa projection", () => {
        expect(session.views.at(-1)?.position[1]).toBeCloseTo(0, 6);
        expect(leave().position).toEqual(at(320, 300));
    });

    it("n'invente pas de cap à partir de la projection", () => {
        // The projection slides east while the walker may go anywhere.
        expect(leave().heading).toBeNull();
        expect(session.walk(330, 300, 45).heading).toBe(45);
    });

    it("🛑 ne demande RIEN à un moteur, si longtemps que dure la sortie", () => {
        leave();
        for (let i = 0; i < 20; i++) session.walk(330 + i, 300);
        expect(session.views.at(-1)?.state).toBe("rerouting");
        expect(session.recompute).not.toHaveBeenCalled();
    });

    it("de retour, la session reprend sur le circuit", () => {
        leave();
        session.walk(400, 5);
        const view = session.walk(410, 5);
        expect(view.state).toBe("navigating");
        expect(view.circuit?.wayBack).toBeNull();
        expect(view.circuit?.travelled).toBeCloseTo(410, -1);
    });
});

describe("un itinéraire calculé n'est pas un circuit", () => {
    it("garde son recalcul, et ne porte rien d'un circuit", () => {
        const session = follow([at(0, 0), at(2000, 0)], "route");
        session.walk(0, 0);
        for (let i = 0; i < 4; i++) session.walk(300 + i, 300);
        expect(session.recompute).toHaveBeenCalled();
        expect(session.views.at(-1)).not.toHaveProperty("circuit");
        expect(session.views.at(-1)?.position[1]).toBeCloseTo(0, 6);
    });
});
