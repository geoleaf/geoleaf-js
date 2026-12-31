/**
 * @geoleaf-plugins/routing — the IGN adapter and its normaliser
 *
 * No network: `fetch` is replaced, and the bodies are answers captured from the service.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

import { createIgnProvider } from "../providers/ign.js";
import { normalizeIgn } from "../normalize-ign.js";
import { computeRoute } from "../compute-route.js";
import { decodePolyline } from "../polyline.js";
import type { RouteRequest } from "../model.js";

/** Reads one captured answer. */
function fixture(name: string) {
    const file = path.resolve(import.meta.dirname, "../../fixtures", name);
    return JSON.parse(fs.readFileSync(file, "utf8"));
}

const TRIP = fixture("ign-reunion-3-waypoints.json");
const ABROAD = fixture("ign-abroad.json");
const NO_ROUTE = fixture("ign-no-route.json") as { status: number; body: unknown };

const REQUEST: RouteRequest = {
    waypoints: [
        { coordinates: [55.4504, -20.8823] },
        { coordinates: [55.2708, -21.0096] },
        { coordinates: [55.4781, -21.3393] },
    ],
    profile: "car",
};
const BERLIN_POTSDAM: RouteRequest = {
    waypoints: [{ coordinates: [13.4, 52.5] }, { coordinates: [13.0, 52.4] }],
    profile: "car",
};

let urls: URL[] = [];

/** Installs a `fetch` that answers one text. */
function answering(text: string, status = 200): void {
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
            urls.push(new URL(url));
            return new Response(text, { status });
        })
    );
}

const provider = createIgnProvider("https://data.example/navigation/", 50, { apikey: "k" });

beforeEach(() => {
    urls = [];
});
afterEach(() => {
    vi.unstubAllGlobals();
});

describe("IGN — la question", () => {
    it("envoie les trois étapes, en mètres et en secondes, avec les paramètres de l'hôte", async () => {
        answering(JSON.stringify(TRIP));
        await provider.route(REQUEST);
        const [url] = urls;
        expect(url!.origin + url!.pathname).toBe("https://data.example/navigation/itineraire");
        expect(Object.fromEntries(url!.searchParams)).toEqual({
            apikey: "k",
            resource: "bdtopo-osrm",
            profile: "car",
            optimization: "fastest",
            start: "55.4504,-20.8823",
            intermediates: "55.2708,-21.0096",
            end: "55.4781,-21.3393",
            getSteps: "true",
            geometryFormat: "polyline",
            distanceUnit: "meter",
            timeUnit: "second",
            crs: "EPSG:4326",
        });
    });

    it("sans étape intermédiaire, n'envoie pas `intermediates`", async () => {
        answering(JSON.stringify(ABROAD));
        await provider.route(BERLIN_POTSDAM);
        expect(urls[0]!.searchParams.has("intermediates")).toBe(false);
    });

    it.each(["foot", "hike"] as const)("%s se demande à pied", async (profile) => {
        answering(JSON.stringify(TRIP));
        await provider.route({ ...REQUEST, profile });
        expect(urls[0]!.searchParams.get("profile")).toBe("pedestrian");
    });

    it("🛑 le vélo est refusé SANS requête", async () => {
        answering(JSON.stringify(TRIP));
        expect(await provider.route({ ...REQUEST, profile: "bike" })).toEqual({
            ok: false,
            reason: "unsupported-mode",
        });
        expect(urls).toEqual([]);
    });
});

describe("IGN — la réponse", () => {
    it("rend la route du normaliseur, telle quelle", async () => {
        answering(JSON.stringify(TRIP));
        expect(await provider.route(REQUEST)).toEqual({ ok: true, route: normalizeIgn(TRIP) });
    });

    it("🛑 crédite la source ET la date des données", () => {
        expect(normalizeIgn(TRIP)!.attribution).toBe("© IGN – BD TOPO®, 2026-12-31");
    });

    it("place chaque manœuvre sur la ligne, là où son pas commence", () => {
        const route = normalizeIgn(TRIP)!;
        const line = new Set(decodePolyline(route.geometry, 5).map(String));
        const steps = route.legs.flatMap((leg) => leg.steps);
        expect(steps.length).toBeGreaterThan(20);
        const off = steps.filter((s) => !line.has(String(s.location)));
        expect(off).toEqual([]);
        expect(steps[0]).toMatchObject({ maneuver: "depart", location: [55.4503, -20.882] });
    });

    it("garde le vocabulaire, le nom de voie, et n'invente aucune phrase", () => {
        const steps = normalizeIgn(TRIP)!.legs.flatMap((leg) => leg.steps);
        expect(steps.some((s) => s.maneuver === "end of road" && s.modifier === "left")).toBe(true);
        expect(steps.some((s) => s.name !== "")).toBe(true);
        expect(steps.some((s) => "instruction" in s)).toBe(false);
    });

    it("rend une randonnée d'un seul tronçon", () => {
        const route = normalizeIgn(fixture("ign-hike.json"))!;
        expect(route.legs).toHaveLength(1);
        expect(route.distance).toBeGreaterThan(2000);
    });
});

describe("IGN — les échecs", () => {
    it("🛑 un succès rattaché à un autre pays est `out-of-reach`", async () => {
        answering(JSON.stringify(ABROAD));
        const res = await computeRoute(provider, BERLIN_POTSDAM);
        expect(res).toEqual({ ok: false, reason: "out-of-reach" });
    });

    it("un point à quelques kilomètres d'une route reste accepté", async () => {
        const moved = structuredClone(ABROAD);
        moved.portions[0].start = "13.4,52.6";
        moved.portions[0].end = "13.0,52.5";
        answering(JSON.stringify(moved));
        expect((await provider.route(BERLIN_POTSDAM)).ok).toBe(true);
    });

    it("« No path found » est `no-route`, bien qu'il arrive en 404", async () => {
        answering(JSON.stringify(NO_ROUTE.body), NO_ROUTE.status);
        expect(await provider.route(REQUEST)).toEqual({ ok: false, reason: "no-route" });
    });

    it.each([
        ["une adresse fausse", 404, "<html>Not Found</html>"],
        ["le quota", 429, "{}"],
        ["une demande refusée", 400, '{"error":{"message":"Parameter \'profile\' is invalid"}}'],
    ])("%s reste `http`", async (_label, status, text) => {
        answering(text, status);
        expect(await provider.route(REQUEST)).toEqual({ ok: false, reason: "http", status });
    });

    it("un moteur muet est `timeout`", async () => {
        vi.stubGlobal(
            "fetch",
            (_url: string, init: RequestInit) =>
                new Promise((_resolve, reject) => {
                    init.signal!.addEventListener("abort", () =>
                        reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
                    );
                })
        );
        expect(await provider.route(REQUEST)).toEqual({ ok: false, reason: "timeout" });
    });

    it.each([
        ["du HTML", "<html>"],
        ["un tronçon illisible", JSON.stringify({ ...TRIP, portions: [TRIP.portions[0], null] })],
        ["aucun tronçon", JSON.stringify({ ...TRIP, portions: [] })],
        ["aucun tracé", JSON.stringify({ ...TRIP, geometry: null })],
        [
            "une étape illisible",
            JSON.stringify({ ...TRIP, portions: [{ ...TRIP.portions[0], end: "55.2," }] }),
        ],
    ])("%s est `malformed`", async (_label, text) => {
        answering(text);
        expect(await provider.route(REQUEST)).toEqual({ ok: false, reason: "malformed" });
    });

    it("un nom de voie rendu en objet donne un nom vide", () => {
        const odd = structuredClone(TRIP);
        odd.portions[0].steps[0].attributes = { name: { nom_1_gauche: "RUE X" } };
        expect(normalizeIgn(odd)!.legs[0]!.steps[0]!.name).toBe("");
    });
});
