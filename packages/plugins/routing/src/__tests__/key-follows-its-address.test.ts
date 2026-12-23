/**
 * Unit tests — a key given to `configure()` goes to the address given with it, and nowhere else.
 *
 * The real adapters, a `fetch` that records its addresses, and a profile that names an engine of
 * its own: what is observed is the request that leaves.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const warnMock = vi.fn();
vi.mock("@geoleaf/host-runtime", () => ({
    Log: { warn: (...a: unknown[]) => warnMock(...a) },
    coreConfigGet: () => undefined,
}));

const { setEngineSettings, getEngineSettings } = await import("../engine-settings.js");
const { createProvider } = await import("../provider.js");
await import("../providers/builtins.js");

/** Stands for a key: it must reach no address the host did not give. */
const KEY = "s3nt1nel-K3Y";

const REQUEST = {
    waypoints: [
        { coordinates: [55.45, -20.88] as const },
        { coordinates: [55.48, -21.33] as const },
    ],
    profile: "car" as const,
};

/** The addresses the replaced `fetch` was called with. */
let urls: string[] = [];

beforeEach(() => {
    warnMock.mockClear();
    setEngineSettings(null);
    urls = [];
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
            urls.push(String(url));
            return { ok: false, status: 500, json: async () => null } as unknown as Response;
        })
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
});

/** Routes once through what the profile declares, and answers the addresses requested. */
async function routeThrough(profile: Record<string, unknown>): Promise<string[]> {
    await createProvider(profile as never)?.route(REQUEST);
    return urls;
}

describe.each(["valhalla", "osrm"])("a key given without an address — %s", (provider) => {
    it("🛑 is refused: nothing is held", () => {
        expect(setEngineSettings({ query: { api_key: KEY } })).toBe(false);
        expect(getEngineSettings()).toBeNull();
        expect(warnMock).toHaveBeenCalledTimes(1);
        expect(warnMock.mock.calls.flat().map(String).join(" ")).not.toContain(KEY);
    });

    it("🛑 never reaches the engine the profile names", async () => {
        setEngineSettings({ query: { api_key: KEY } });
        const asked = await routeThrough({ provider, endpoint: "https://profile.example" });
        expect(asked).toHaveLength(1);
        expect(new URL(asked[0]!).host).toBe("profile.example");
        expect(asked.join(" ")).not.toContain(KEY);
    });

    it("🛑 never reaches the public engine used by default", async () => {
        setEngineSettings({ query: { api_key: KEY } });
        const asked = await routeThrough({ provider });
        expect(asked).toHaveLength(1);
        expect(asked.join(" ")).not.toContain(KEY);
    });

    it("goes to the address given with it, whatever the profile names", async () => {
        setEngineSettings({ endpoint: "https://host.example", query: { api_key: KEY } });
        const asked = await routeThrough({ provider, endpoint: "https://profile.example" });
        expect(asked).toHaveLength(1);
        const url = new URL(asked[0]!);
        expect(url.host).toBe("host.example");
        expect(url.searchParams.get("api_key")).toBe(KEY);
    });
});

describe("what `configure()` still accepts", () => {
    it("an address alone, and an empty query without one", () => {
        expect(setEngineSettings({ endpoint: "https://host.example" })).toBe(true);
        expect(setEngineSettings({ query: {} })).toBe(true);
        expect(setEngineSettings({})).toBe(true);
    });
});
