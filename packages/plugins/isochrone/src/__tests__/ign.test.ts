/**
 * Unit tests — IGN's isochrone service, on its captured answers.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const log = vi.hoisted(() => ({ warn: vi.fn(), debug: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("@geoleaf/host-runtime", async (original) => ({
    ...(await original<object>()),
    Log: log,
    coreConfigGet: () => ({ provider: "ign", endpoint: ENDPOINT }),
}));

const ENDPOINT = "https://data.example/navigation";

/** A captured answer: its question, its status, its body. */
interface Captured {
    readonly request: Readonly<Record<string, string>>;
    readonly status: number;
    readonly body: Record<string, unknown>;
}

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../fixtures");

function captured(name: string): Captured {
    return JSON.parse(readFileSync(path.join(FIXTURES, `${name}.json`), "utf8")) as Captured;
}

const NOMINAL = captured("ign-isochrone");
const AT_SEA = captured("ign-isochrone-off-network");
const ABROAD = captured("ign-isochrone-abroad");

const request = (extra: object = {}) => ({
    origin: [55.4504, -20.8823] as const,
    mode: "car" as const,
    minutes: [10],
    signal: new AbortController().signal,
    ...extra,
});

/** Answers every request with `body`, and keeps the addresses called. */
function answer(status: number, body: unknown): URL[] {
    const called: URL[] = [];
    vi.stubGlobal(
        "fetch",
        vi.fn((url: string) => {
            called.push(new URL(url));
            return Promise.resolve(new Response(JSON.stringify(body), { status }));
        })
    );
    return called;
}

/** The provider, as the plugin resolves it: by its name. */
async function ign() {
    await import("../providers/builtins.js");
    const { createProvider } = await import("../provider.js");
    const provider = createProvider();
    if (!provider) throw new Error("no provider");
    return provider;
}

beforeEach(() => vi.resetModules());
afterEach(() => {
    vi.doUnmock("../providers/ign.js");
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

describe("ce qui part vers le service de l'IGN", () => {
    it("pose la question capturée, à l'adresse du profil", async () => {
        const called = answer(200, NOMINAL.body);
        await (await ign()).isochrone(request());
        expect(called).toHaveLength(1);
        expect(called[0]?.origin + (called[0]?.pathname ?? "")).toBe(`${ENDPOINT}/isochrone`);
        expect(Object.fromEntries(called[0]?.searchParams ?? [])).toEqual(NOMINAL.request);
    });

    it("🛑 un piéton part en `pedestrian`, un vélo ne part pas", async () => {
        const called = answer(200, NOMINAL.body);
        const provider = await ign();
        await provider.isochrone(request({ mode: "foot" }));
        expect(called[0]?.searchParams.get("profile")).toBe("pedestrian");
        expect(await provider.isochrone(request({ mode: "bike" }))).toEqual({
            ok: false,
            reason: "unsupported-mode",
        });
        expect(called).toHaveLength(1);
    });

    it("🛑 une requête par durée, tout ou rien", async () => {
        const called: string[] = [];
        vi.stubGlobal(
            "fetch",
            vi.fn((url: string) => {
                const asked = new URL(url).searchParams.get("costValue") ?? "";
                called.push(asked);
                const body = { ...NOMINAL.body, costValue: Number(asked) };
                const isRefused = asked === "15";
                return Promise.resolve(
                    new Response(JSON.stringify(isRefused ? {} : body), {
                        status: isRefused ? 503 : 200,
                    })
                );
            })
        );
        const provider = await ign();
        const both = await provider.isochrone(request({ minutes: [5, 10] }));
        expect(both.ok && both.contours.map((c) => c.minutes)).toEqual([5, 10]);
        const cut = await provider.isochrone(request({ minutes: [5, 15, 20] }));
        expect(cut).toEqual({ ok: false, reason: "http", status: 503 });
        expect(called).toEqual(["5", "10", "5", "15"]);
    });
});

describe("ce qui en revient", () => {
    it("rend la zone, son crédit daté, et rien d'autre", async () => {
        answer(200, NOMINAL.body);
        const outcome = await (await ign()).isochrone(request());
        const { coordinates } = NOMINAL.body.geometry as { coordinates: unknown };
        expect(outcome).toEqual({
            ok: true,
            contours: [
                {
                    minutes: 10,
                    geometry: { type: "Polygon", coordinates },
                    attribution: "© IGN – BD TOPO®, 2026-12-31",
                },
            ],
        });
    });

    it("une date qui n'en est pas une n'est pas affichée", async () => {
        answer(200, { ...NOMINAL.body, resourceVersion: "<b>hier</b>" });
        const outcome = await (await ign()).isochrone(request());
        expect(outcome.ok && outcome.contours[0]).not.toHaveProperty("attribution");
    });

    it("🛑 un point hors de France est refusé, ou répondu par un carré que le greffon écarte", async () => {
        answer(ABROAD.status, ABROAD.body);
        const provider = await ign();
        expect(await provider.isochrone(request())).toEqual({ ok: false, reason: "not-covered" });
        answer(200, AT_SEA.body);
        const sea = await provider.isochrone(request());
        const { reachesNowhere } = await import("../coverage.js");
        expect(sea.ok && reachesNowhere(sea.contours)).toBe(true);
    });

    it("un autre refus reste `http` : le message du service ne sort pas", async () => {
        answer(400, { error: { message: "Parameter 'resource' is invalid." } });
        expect(await (await ign()).isochrone(request())).toEqual({
            ok: false,
            reason: "http",
            status: 400,
        });
        expect(JSON.stringify(log.warn.mock.calls)).not.toContain("resource");
    });

    it.each([
        ["une autre durée", { costValue: 5 }],
        ["une autre unité", { timeUnit: "second" }],
        ["une géométrie d'un autre genre", { geometry: { type: "LineString", coordinates: [] } }],
    ])("🛑 %s est illisible", async (_case, change) => {
        answer(200, { ...NOMINAL.body, ...change });
        expect(await (await ign()).isochrone(request())).toEqual({
            ok: false,
            reason: "malformed",
        });
    });
});

describe("chargé à la demande", () => {
    it("dit son crédit et ses limites avant tout chargement", async () => {
        const load = vi.fn(() => ({}));
        vi.doMock("../providers/ign.js", load);
        const provider = await ign();
        expect(provider).toMatchObject({
            attribution: "© IGN – BD TOPO®",
            limits: { maxMinutes: 120 },
        });
        expect(load).not.toHaveBeenCalled();
    });

    it("🛑 un fichier qui ne vient pas est `network`, jamais une exception", async () => {
        vi.doMock("../providers/ign.js", () => {
            throw new Error("Failed to fetch dynamically imported module");
        });
        expect(await (await ign()).isochrone(request())).toEqual({ ok: false, reason: "network" });
    });
});
