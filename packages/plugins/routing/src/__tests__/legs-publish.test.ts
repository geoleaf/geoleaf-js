/**
 * @geoleaf-plugins/routing — per-leg summaries, and geometry publication
 *
 * Both run against the captured corpus rather than against a hand-built route: the pairing and
 * the feature shapes are only worth anything if they hold on what a real engine answers.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const _cfg: Record<string, unknown> = {};
vi.mock("@geoleaf/host-runtime", () => ({
    coreConfigGet: () => _cfg,
    // `provider.ts` warns before refusing a provider without a legal notice.
    Log: { warn: () => {}, error: () => {}, info: () => {} },
    // `publish.ts` mounts the attribution in the map container; no map here.
    getNativeMap: () => undefined,
}));

const { legSummaries, stepNumber } = await import("../legs.js");
const { routeFeatures, publishRoute, clearRoute, DEFAULT_LAYER_ID } = await import("../publish.js");
const { normalizeOsrm } = await import("../normalize-osrm.js");

const { decodePolyline, encodePolyline } = await import("../polyline.js");

const here = path.dirname(fileURLToPath(import.meta.url));
const OSRM = normalizeOsrm(
    JSON.parse(
        fs.readFileSync(path.resolve(here, "../../fixtures/osrm-reunion-3-waypoints.json"), "utf8")
    )
)!;

describe("legSummaries — the pairing that keeps the off-by-one out of the panel", () => {
    it("returns one summary per leg", () => {
        expect(legSummaries(OSRM)).toHaveLength(OSRM.legs.length);
    });

    it("pairs leg i with waypoints i and i+1", () => {
        const s = legSummaries(OSRM);
        expect(s[0].from).toEqual(OSRM.waypoints[0]);
        expect(s[0].to).toEqual(OSRM.waypoints[1]);
        expect(s[1].from).toEqual(OSRM.waypoints[1]);
        expect(s[1].to).toEqual(OSRM.waypoints[2]);
    });

    it("uses the SNAPPED waypoints, the ones the route actually runs between", () => {
        // A destination clicked in the middle of a block routes from the nearest road. Pairing
        // against the asked-for points would put the leg between two places the route never
        // touched — and the distance would look wrong for a reason nobody could find.
        const s = legSummaries(OSRM);
        for (const leg of s) {
            expect(OSRM.waypoints).toContain(leg.from);
            expect(OSRM.waypoints).toContain(leg.to);
        }
    });

    it("accumulates, so a caller does not have to hold state across rows", () => {
        const s = legSummaries(OSRM);
        expect(s[0].distanceFromStart).toBeCloseTo(s[0].distance, 6);
        expect(s[1].distanceFromStart).toBeCloseTo(s[0].distance + s[1].distance, 6);
        // And the last cumulative value is the route total — the same invariant the corpus pins.
        expect(s[s.length - 1].distanceFromStart).toBeCloseTo(OSRM.distance, 6);
    });

    it("stops rather than emitting a summary with an undefined endpoint", () => {
        // A provider answering more legs than waypoint pairs is malformed. Emitting a half-built
        // summary would move the defect into the panel, where it reads as a routing error.
        const broken = { ...OSRM, waypoints: OSRM.waypoints.slice(0, 1) };
        expect(legSummaries(broken)).toHaveLength(0);
    });

    it("numbers steps from 1, derived from the position", () => {
        expect([0, 1, 2].map(stepNumber)).toEqual([1, 2, 3]);
    });
});

describe("routeFeatures — one layer, roles on the features", () => {
    it("emits the line FIRST, then one point per waypoint", () => {
        const f = routeFeatures(OSRM);
        expect(f[0].geometry.type).toBe("LineString");
        expect(f).toHaveLength(1 + OSRM.waypoints.length);
        for (const p of f.slice(1)) expect(p.geometry.type).toBe("Point");
    });

    it("tells the features apart by `role`, not by layer", () => {
        // A sub-layer per role doubles the MapLibre sources per itinerary, which is the state
        // the `route` capability replaced. One layer, roles on the properties.
        const roles = routeFeatures(OSRM).map((f) => f.properties?.role);
        expect(roles).toEqual(["route", "origin", "via", "destination"]);
    });

    it("carries the index on every waypoint, so a style can label the stops", () => {
        // Feature order is not something a MapLibre style expression can read.
        const pts = routeFeatures(OSRM).slice(1);
        expect(pts.map((f) => f.properties?.index)).toEqual([0, 1, 2]);
        expect(pts.map((f) => f.properties?.step)).toEqual([1, 2, 3]);
    });

    it("carries the totals on the line, so a popup needs no second lookup", () => {
        const line = routeFeatures(OSRM)[0];
        expect(line.properties?.distance).toBe(OSRM.distance);
        expect(line.properties?.provider).toBe("osrm");
    });

    it("emits NO line when the geometry decodes to fewer than two points", () => {
        const f = routeFeatures({ ...OSRM, geometry: "" });
        expect(f.every((x) => x.geometry.type === "Point")).toBe(true);
    });
});

describe("routeFeatures — a route across the antimeridian", () => {
    /** Taveuni, from one side of 180° to the other. */
    const ACROSS = {
        ...OSRM,
        geometry: encodePolyline(
            [
                [179.99, -16.8],
                [179.999, -16.81],
                [-179.99, -16.82],
                [-179.97, -16.83],
            ],
            5
        ),
        waypoints: [{ coordinates: [179.99, -16.8] }, { coordinates: [-179.97, -16.83] }],
    } as unknown as typeof OSRM;

    it("runs on past 180° — no segment goes round the world", () => {
        const line = routeFeatures(ACROSS)[0].geometry as { coordinates: number[][] };
        const lngs = line.coordinates.map((c) => Number(c[0]));
        const steps = lngs.slice(1).map((lng, i) => lng - Number(lngs[i]));
        expect(Math.max(...steps.map(Math.abs))).toBeLessThan(0.1);
        expect(lngs.at(-1)).toBeCloseTo(180.03, 6);
    });

    it("puts the stops on the same copy of the world as the line", () => {
        const stops = routeFeatures(ACROSS)
            .slice(1)
            .map((f) => (f.geometry as { coordinates: number[] }).coordinates[0]);
        expect(stops[0]).toBe(179.99);
        expect(stops[1]).toBeCloseTo(180.03, 6);
    });

    it("starts the line beside the first stop, even when the engine snapped it across 180°", () => {
        const snapped = {
            ...ACROSS,
            geometry: encodePolyline(
                [
                    [-179.999, -16.8],
                    [-179.97, -16.83],
                ],
                5
            ),
        };
        const line = routeFeatures(snapped)[0].geometry as { coordinates: number[][] };
        expect(line.coordinates[0][0]).toBeCloseTo(180.001, 6);
    });

    it("leaves the numbers of any other route untouched", () => {
        const line = routeFeatures(OSRM)[0].geometry as { coordinates: number[][] };
        expect(line.coordinates).toEqual(decodePolyline(OSRM.geometry, 5));
    });
});

describe("routeFeatures — straight sections", () => {
    const at = (from: number, to: number) => ({ leg: 0, from, to, whole: false });
    /** The lines of a route drawn straight over `sections`, as [id, vertices, direct]. */
    const lines = (...sections: ReturnType<typeof at>[]) =>
        routeFeatures({ ...OSRM, directSections: sections })
            .filter((f) => f.geometry.type === "LineString")
            .map((f) => [
                f.id,
                (f.geometry as { coordinates: unknown[] }).coordinates.length,
                f.properties?.direct,
            ]);
    const COUNT = (routeFeatures(OSRM)[0]!.geometry as { coordinates: unknown[] }).coordinates
        .length;

    it("🛑 without any, one line, whose `direct` is written all the same", () => {
        // The core warns about a style rule whose field no loaded feature carries: absent, every
        // ordinary route would warn the integrator who followed the README.
        expect(lines()).toEqual([["route", COUNT, false]]);
    });

    it("cuts the line, the parts sharing their end vertex", () => {
        expect(lines(at(0, 1), at(10, 11))).toEqual([
            ["route", 2, true],
            ["route-1", 10, false],
            ["route-2", 2, true],
            ["route-3", COUNT - 11, false],
        ]);
        const last = at(COUNT - 2, COUNT - 1);
        expect(lines(last)).toEqual([
            ["route", COUNT - 1, false],
            ["route-1", 2, true],
        ]);
    });

    it("keeps the role and the totals on every part", () => {
        const parts = routeFeatures({ ...OSRM, directSections: [at(0, 1)] }).slice(0, 2);
        for (const p of parts) {
            expect(p.properties).toMatchObject({ role: "route", distance: OSRM.distance });
        }
    });

    it("a leg is said straight only when the whole of it is", () => {
        const direct = (whole: boolean) =>
            legSummaries({ ...OSRM, directSections: [{ ...at(0, 1), whole }] }).map(
                (l) => l.straight
            );
        expect(direct(true)).toEqual([true, false]);
        expect(direct(false)).toEqual([false, false]);
    });
});

describe("publishRoute — the plugin does not draw, and says so when it cannot publish", () => {
    let setData: ReturnType<typeof vi.fn>;
    let clear: ReturnType<typeof vi.fn>;

    /**
     * Installs a fake layer store.
     *
     * @param known Layer ids the store knows.
     */
    function withStore(known: string[]): void {
        setData = vi.fn();
        clear = vi.fn();
        (globalThis as Record<string, unknown>).GeoLeaf = {
            Layers: { hasLayer: (id: string) => known.includes(id), setData, clear },
        };
    }

    beforeEach(() => {
        delete (globalThis as Record<string, unknown>).GeoLeaf;
    });

    it("writes the features to the configured layer", () => {
        withStore([DEFAULT_LAYER_ID]);
        const res = publishRoute(OSRM);
        expect(res).toEqual({ ok: true, layerId: DEFAULT_LAYER_ID, features: 4 });
        expect(setData).toHaveBeenCalledWith(DEFAULT_LAYER_ID, routeFeatures(OSRM));
    });

    it("REFUSES when the profile declares no such layer, and names it", () => {
        // 🛑 `setData` on an unknown id is not an error the store reports: it simply has nowhere
        // to put the features. An integrator would then see a plugin that computes a route, says
        // nothing and draws nothing, with no way to tell which of the three steps failed.
        withStore(["some-other-layer"]);
        expect(publishRoute(OSRM)).toEqual({
            ok: false,
            reason: "no-such-layer",
            layerId: DEFAULT_LAYER_ID,
        });
        expect(setData).not.toHaveBeenCalled();
    });

    it("refuses when there is no host at all", () => {
        expect(publishRoute(OSRM)).toEqual({
            ok: false,
            reason: "no-layer-store",
            layerId: DEFAULT_LAYER_ID,
        });
    });

    it("empties through `clear`, and refuses on the same two grounds", () => {
        withStore([DEFAULT_LAYER_ID]);
        expect(clearRoute()).toEqual({ ok: true, layerId: DEFAULT_LAYER_ID, features: 0 });
        expect(clear).toHaveBeenCalledWith(DEFAULT_LAYER_ID);

        withStore(["elsewhere"]);
        expect(clearRoute().ok).toBe(false);
    });

    it("creates no MapLibre source and adds no layer — it only ever calls the seam", () => {
        // The whole point of D7: a second rendering pipeline alongside the core's is the debt
        // this replaced. The store fake exposes exactly three methods, and the plugin uses them.
        withStore([DEFAULT_LAYER_ID]);
        publishRoute(OSRM);
        const layers = (globalThis as { GeoLeaf?: { Layers?: object } }).GeoLeaf?.Layers ?? {};
        expect(Object.keys(layers).sort()).toEqual(["clear", "hasLayer", "setData"]);
    });
});
