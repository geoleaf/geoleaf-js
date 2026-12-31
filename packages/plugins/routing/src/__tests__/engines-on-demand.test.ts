/**
 * Unit tests — an engine whose code is fetched at its first computation.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@geoleaf/host-runtime", async (original) => ({
    ...(await original<object>()),
    coreConfigGet: () => ({ provider: "ign", endpoint: "https://data.example/navigation" }),
}));

const REQUEST = {
    waypoints: [
        { coordinates: [55.45, -20.88] as const },
        { coordinates: [55.48, -21.33] as const },
    ],
    profile: "bike" as const,
};

afterEach(() => {
    vi.doUnmock("../providers/ign.js");
    vi.resetModules();
});

describe("un moteur chargé à la demande", () => {
    it("dit son crédit avant tout chargement, puis calcule", async () => {
        const { createProvider, getProvider } = await import("../provider.js");
        await import("../providers/builtins.js");
        expect(getProvider()).toEqual({ id: "ign", attribution: "© IGN – BD TOPO®" });
        // Refused by the adapter itself: its code did come.
        expect(await createProvider()!.route(REQUEST)).toEqual({
            ok: false,
            reason: "unsupported-mode",
        });
    });

    it("🛑 un fichier qui ne vient pas est `network`, jamais une exception", async () => {
        vi.doMock("../providers/ign.js", () => {
            throw new Error("Failed to fetch dynamically imported module");
        });
        const { createProvider } = await import("../provider.js");
        await import("../providers/builtins.js");
        expect(await createProvider()!.route(REQUEST)).toEqual({ ok: false, reason: "network" });
    });
});
