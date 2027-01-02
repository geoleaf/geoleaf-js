/**
 * A profile is a document, possibly a third party's: what it may change in the running
 * configuration is the list of keys a profile is made of, and the files it may ask for are
 * files of its own directory.
 *
 * The real `ProfileManager` and `ProfileLoader` run; only the network
 * (`ConfigLoader.fetchJson`) is scripted. Profiles are parsed from text, as the network
 * delivers them: a literal would not carry `__proto__` as a key of its own.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchJsonMock } = vi.hoisted(() => ({ fetchJsonMock: vi.fn() }));

vi.mock("../../src/kernel/config/loader.js", () => ({
    ConfigLoader: { fetchJson: fetchJsonMock },
}));

const { ProfileManager } = await import("../../src/kernel/config/profile.ts");
const { getProfileLoadReport } = await import("../../src/kernel/config/profile-load-report.ts");
const { PROFILE_ROOT_KEYS, isConfinedProfilePath } =
    await import("../../src/kernel/config/profile-authority.ts");

type ProfileConfig = Parameters<typeof ProfileManager.init>[0];

const requested: string[] = [];

/** Scripts the network from JSON texts keyed by path suffix; anything else is a 404. */
function serve(responses: Record<string, string>): void {
    fetchJsonMock.mockImplementation(async (url: string) => {
        const path = url.split("?")[0] ?? url;
        requested.push(path);
        for (const [suffix, text] of Object.entries(responses)) {
            if (path.endsWith(suffix)) return JSON.parse(text) as unknown;
        }
        throw new Error(`HTTP 404 for ${url}`);
    });
}

async function load(): Promise<Record<string, unknown>> {
    return (await ProfileManager.loadActiveProfileResources()) as unknown as Record<
        string,
        unknown
    >;
}

beforeEach(() => {
    requested.length = 0;
    fetchJsonMock.mockReset();
    ProfileManager.reset();
    ProfileManager.init({
        data: { activeProfile: "demo", profilesBasePath: "profiles" },
        debug: false,
    } as unknown as ProfileConfig);
});

describe("what a profile may set at the root of the configuration", () => {
    it("keeps the keys a profile is made of", async () => {
        serve({
            "profile.json": `{"id":"demo","label":"Demo","version":"1.0.0","listed":true,
                "map":{"center":[45,5],"zoom":6},"Files":{"uiFile":"config/core/ui.json"}}`,
            "config/core/ui.json": `{"ui":{"theme":"dark"},"layerManagerConfig":{"title":"L"}}`,
        });
        const config = await load();

        expect(config.label).toBe("Demo");
        expect(config.listed).toBe(true);
        expect(config.map).toEqual({ center: [45, 5], zoom: 6 });
        expect(config.ui).toEqual({ theme: "dark" });
        expect(config.layerManagerConfig).toEqual({ title: "L" });
    });

    it("ignores a key that belongs to the host: where profiles load from, the debug switch", async () => {
        serve({
            "profile.json": `{"id":"demo","map":{"center":[45,5],"zoom":6},
                "data":{"profilesBasePath":"https://elsewhere.example.test","activeProfile":"x"},
                "debug":true,"logging":{"level":"debug"},"profiles":{"x":{}},
                "Files":{"uiFile":"config/core/ui.json"}}`,
            "config/core/ui.json": `{"ui":{},"debug":true,"data":{"profilesBasePath":"//evil"}}`,
        });
        const config = await load();

        expect(config.data).toEqual({ activeProfile: "demo", profilesBasePath: "profiles" });
        expect(config.debug).toBe(false);
        expect(config.logging).toBeUndefined();
        expect(Object.keys(config.profiles as object)).toEqual(["demo"]);
    });

    it("does not let `__proto__` re-parent the configuration", async () => {
        serve({
            "profile.json": `{"id":"demo","map":{"center":[45,5],"zoom":6},
                "__proto__":{"debug":true,"polluted":"yes"}}`,
        });
        const config = await load();

        expect(Object.getPrototypeOf(config)).toBe(Object.prototype);
        expect((config as { polluted?: string }).polluted).toBeUndefined();
        expect(({} as { polluted?: string }).polluted).toBeUndefined();
    });

    it("the list holds every key the profile schemas declare", async () => {
        const { readFileSync } = await import("node:fs");
        const { resolve } = await import("node:path");
        const dir = resolve(__dirname, "../../../../profiles/schemas");
        for (const name of ["profile", "ui", "features", "basemaps"]) {
            const schema = JSON.parse(
                readFileSync(resolve(dir, `${name}.schema.json`), "utf-8")
            ) as { properties: Record<string, unknown> };
            const missing = Object.keys(schema.properties).filter(
                (key) => key !== "$schema" && !PROFILE_ROOT_KEYS.has(key)
            );
            expect(missing, `${name}.schema.json`).toEqual([]);
        }
    });
});

describe("the files a profile may ask for", () => {
    it.each([
        ["../other/profile.json"],
        ["config/../../other/ui.json"],
        ["/etc/ui.json"],
        ["https://elsewhere.example.test/ui.json"],
        ["//elsewhere.example.test/ui.json"],
        ["config\\..\\..\\ui.json"],
        ["config/%2e%2e/%2E%2E/ui.json"],
        [""],
    ])("refuses %j", (path) => {
        expect(isConfinedProfilePath(path)).toBe(false);
    });

    it.each([
        // A URL parser drops tabs and line ends before it reads the segments.
        ".\t./other/x.json",
        ".\n./other/x.json",
        ".\r./other/x.json",
        ".%2\te/other/x.json",
        "\t../other/x.json",
        "config/\0x.json",
        "config/x.json%00",
        "config/%09x.json",
        // A server decodes what a browser leaves encoded.
        "..%2fother/x.json",
        "%2e%2e%2Fother/x.json",
        "config%5c..%5cx.json",
        "config%5Cx.json",
        "%252e%252e/other/x.json",
        "..%252fother/x.json",
        ".%2e/other/x.json",
        // Encoded past what anything decodes: refused without following it.
        `config/%${"25".repeat(20)}2e/x.json`,
    ])("refuses %j, which a parser or a server reads as a climb", (path) => {
        expect(isConfinedProfilePath(path)).toBe(false);
    });

    it.each([
        ["config/core/ui.json"],
        ["ui.json"],
        ["config/a..b/ui.json"],
        ["./ui.json"],
        ["config/mon plan.json"],
        ["config/mon%20plan.json"],
        ["config/100%.json"],
        ["config/%C3%A9t%C3%A9.json"],
    ])("accepts %j", (path) => {
        expect(isConfinedProfilePath(path)).toBe(true);
    });

    it("a section path that leaves the profile is not requested, and is reported", async () => {
        serve({
            "profile.json": `{"id":"demo","map":{"center":[45,5],"zoom":6},
                "Files":{"uiFile":"../other/config/ui.json",
                         "featuresFile":"config/core/features.json",
                         "modules":{"legend":"../../secrets/legend.json","search":"config/plugins/search.json"}}}`,
            "config/core/features.json": `{"mapOptions":{"maxZoom":18}}`,
            "config/plugins/search.json": `{"enabled":true}`,
            "other/config/ui.json": `{"ui":{"theme":"stolen"}}`,
            "secrets/legend.json": `{"stolen":true}`,
        });
        const config = await load();

        expect(requested.filter((p) => p.includes("other") || p.includes("secrets"))).toEqual([]);
        expect(config.ui).toBeUndefined();
        expect(config.mapOptions).toEqual({ maxZoom: 18 });
        expect((config.modules as Record<string, unknown>).search).toEqual({ enabled: true });
        expect((config.modules as Record<string, unknown>).legend).toBeUndefined();
        expect(getProfileLoadReport()?.failures.map((f) => f.resource)).toEqual(
            expect.arrayContaining(["Files.uiFile", "Files.modules.legend"])
        );
    });

    it("a bundle path that leaves the profile is not requested", async () => {
        serve({
            "profile.json": `{"id":"demo","map":{"center":[45,5],"zoom":6},
                "bundleFile":"../other/profile-bundle.json","Files":{"uiFile":"config/core/ui.json"}}`,
            "config/core/ui.json": `{"ui":{"theme":"own"}}`,
            "other/profile-bundle.json": `{"ui":{"ui":{"theme":"stolen"}}}`,
        });
        const config = await load();

        expect(requested.filter((p) => p.includes("other"))).toEqual([]);
        expect(config.ui).toEqual({ theme: "own" });
    });
});
