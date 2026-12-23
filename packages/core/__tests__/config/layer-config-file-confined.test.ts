/**
 * A layer's `configFile` stays under the profile's directory, like every other file a profile
 * declares.
 *
 * `Files.*` and `bundleFile` were confined; the `configFile` of a `layers.json` entry was not. It
 * was joined to the profile's address as written, so `../../elsewhere/x.json` was fetched from
 * outside the profile, and the same path became the directory the layer's data is resolved from.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { ProfileLoader } = await import("../../src/kernel/config/profile-loader.ts");
const { ConfigLoader } = await import("../../src/kernel/config/loader.ts");
const { beginProfileLoad, getProfileLoadReport } =
    await import("../../src/kernel/config/profile-load-report.ts");

const ESCAPES: Array<[string, string]> = [
    ["climbing", "../../elsewhere/a_config.json"],
    ["climbing, percent-encoded", "layers/%2e%2e/%2E%2E/a_config.json"],
    ["absolute", "/etc/a_config.json"],
    ["another host", "https://elsewhere.example/a_config.json"],
    ["protocol-relative", "//elsewhere.example/a_config.json"],
];

beforeEach(() => {
    beginProfileLoad("fixture");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe("layers.json — a configFile outside the profile", () => {
    it.each(ESCAPES)(
        "%s: nothing is fetched, the refusal is reported",
        async (_name, configFile) => {
            const fetchJson = vi.spyOn(ConfigLoader, "fetchJson").mockResolvedValue({ id: "a" });

            const results = await ProfileLoader._loadLayerConfigs(
                [{ id: "a", configFile }],
                "/profiles/fixture",
                0,
                {}
            );

            expect(fetchJson).not.toHaveBeenCalled();
            expect(results).toEqual([
                { id: "a", config: null, layerDirectory: null, layerManagerId: null },
            ]);
            const failures = getProfileLoadReport().failures;
            expect(failures.map((f) => f.resource)).toEqual([configFile]);
        }
    );

    it.each(ESCAPES)(
        "%s: on the bundle path, the layer keeps its own directory",
        (_name, configFile) => {
            const enriched = ProfileLoader._processBundle(
                {
                    _profileId: "fixture",
                    layersFile: { layers: [{ id: "a", configFile }] },
                    layerConfigs: { a: { id: "a", geometry: "point" } },
                },
                { id: "fixture", Files: {} },
                "/profiles/fixture",
                "fixture"
            );

            const layers = enriched.layers as Array<{ id: string; _layerDirectory?: unknown }>;
            expect(layers.map((l) => l._layerDirectory)).toEqual(["layers/a"]);
        }
    );

    it("a path under the profile is fetched as before", async () => {
        const fetchJson = vi.spyOn(ConfigLoader, "fetchJson").mockResolvedValue({ id: "a" });

        const results = await ProfileLoader._loadLayerConfigs(
            [{ id: "a", configFile: "layers/a/a_config.json" }],
            "/profiles/fixture",
            7,
            {}
        );

        expect(fetchJson).toHaveBeenCalledWith("/profiles/fixture/layers/a/a_config.json?t=7", {});
        expect(results[0]).toMatchObject({ config: { id: "a" }, layerDirectory: "layers/a" });
        expect(getProfileLoadReport().failures).toEqual([]);
    });
});
