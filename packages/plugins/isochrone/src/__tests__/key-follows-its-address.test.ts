/**
 * @geoleaf-plugins/isochrone — a key given to `configure()` goes to the address given with it
 *
 * The real adapter, a `fetch` that records its addresses, and a profile that names an engine of
 * its own: what is observed is the request that leaves.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { IsochroneRequest } from "../model.js";
import { createProvider } from "../provider.js";
import "../providers/builtins.js";
import { getOverrides, setOverrides } from "../runtime-overrides.js";

/** Stands for a key: it must reach no address the host did not give. */
const KEY = "s3nt1nel-K3Y";

/** The page's namespace, reached without assuming the core's global declaration is loaded. */
const host = globalThis as { GeoLeaf?: unknown };
const previous = host.GeoLeaf;
let warn = vi.fn();

/** The addresses the replaced `fetch` was called with. */
let urls: string[] = [];

/** Installs a namespace carrying the plugin's branch of the profile and a spied logger. */
function withProfileBranch(branch: Record<string, unknown>): void {
    host.GeoLeaf = {
        Log: { warn },
        Config: {
            get: (key: string, fallback: unknown) =>
                key === "modules.isochrone" ? branch : fallback,
        },
    };
}

/** Asks once through what the profile declares, and answers the addresses requested. */
async function askThrough(branch: Record<string, unknown>): Promise<string[]> {
    withProfileBranch(branch);
    const request: IsochroneRequest = {
        origin: [55.4504, -20.8823],
        mode: "car",
        minutes: [5],
        signal: new AbortController().signal,
    };
    await createProvider()?.isochrone(request);
    return urls;
}

beforeEach(() => {
    warn = vi.fn();
    urls = [];
    withProfileBranch({});
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
            urls.push(String(url));
            return new Response("{}", { status: 500 });
        })
    );
});

afterEach(() => {
    setOverrides(null);
    vi.unstubAllGlobals();
    host.GeoLeaf = previous;
});

describe("@geoleaf-plugins/isochrone — a key given without an address", () => {
    it("is refused: nothing is held, and the refusal does not show the key", () => {
        expect(setOverrides({ query: { api_key: KEY } })).toBe(false);
        expect(getOverrides()).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls.flat().map(String).join(" ")).not.toContain(KEY);
    });

    it("never reaches the engine the profile names", async () => {
        setOverrides({ query: { api_key: KEY } });
        const asked = await askThrough({ endpoint: "https://profile.example" });
        expect(asked).toHaveLength(1);
        expect(new URL(asked[0] ?? "").host).toBe("profile.example");
        expect(asked.join(" ")).not.toContain(KEY);
    });

    it("never reaches the public engine used by default", async () => {
        setOverrides({ query: { api_key: KEY } });
        const asked = await askThrough({});
        expect(asked).toHaveLength(1);
        expect(asked.join(" ")).not.toContain(KEY);
    });
});

describe("@geoleaf-plugins/isochrone — a key given with its address", () => {
    it("goes there, whatever the profile names", async () => {
        setOverrides({ endpoint: "https://host.example", query: { api_key: KEY } });
        const asked = await askThrough({ endpoint: "https://profile.example" });
        expect(asked).toHaveLength(1);
        const url = new URL(asked[0] ?? "");
        expect(url.host).toBe("host.example");
        expect(url.searchParams.get("api_key")).toBe(KEY);
    });

    it("an address alone is still accepted, and so is an empty query without one", () => {
        expect(setOverrides({ endpoint: "https://host.example" })).toBe(true);
        expect(setOverrides({ query: {} })).toBe(true);
        expect(setOverrides({})).toBe(true);
    });
});
