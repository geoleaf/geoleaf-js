/**
 * The layer selector addresses a profile served by ANOTHER server like the core does.
 *
 * Its sites used to join `${profilesBasePath}/${profileId}/…` by hand: a base copied with its
 * trailing slash — `https://cdn.example.org/geoleaf/` — asked `…/geoleaf//tourism/…`, a 404 on an
 * object store, and an absolute data URL (an open-data link) got glued under the profile. They
 * now go through `@geoleaf/host-runtime`'s copy of the core rule.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

import { LS } from "../cache/layer-selector/core.js";
import "../cache/layer-selector/data-fetching.js";
import { getLayerConfig } from "../cache/layer-selector/config-cache.js";
import type { LayerLike } from "../cache/layer-selector/layer-selector-types.js";

const REMOTE_BASE = "https://cdn.test/geoleaf/";
let profileId = "";
let seq = 0;

beforeEach(() => {
    // A fresh profile id per test: the config cache is keyed by url and outlives a test.
    profileId = `remote_${++seq}`;
    const config: Record<string, unknown> = {
        "data.profilesBasePath": REMOTE_BASE,
        "data.activeProfile": profileId,
    };
    (globalThis as unknown as { GeoLeaf: unknown }).GeoLeaf = {
        Config: {
            get: (key: string, fallback: unknown) => (key in config ? config[key] : fallback),
        },
    };
    globalThis.fetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: { get: () => "1234" },
        json: async () => ({ label: "L" }),
    })) as unknown as typeof fetch;
});

afterEach(() => {
    delete (globalThis as unknown as { GeoLeaf?: unknown }).GeoLeaf;
});

const requested = (): string[] =>
    (globalThis.fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.map((c) =>
        String(c[0])
    );

describe("layer selector — a remote profile base", () => {
    test("a layer config is asked under the base without a doubled slash", async () => {
        const layer: LayerLike = { id: "a", configFile: "layers/a/a_config.json" };
        await getLayerConfig(layer);
        expect(requested()).toEqual([
            `https://cdn.test/geoleaf/${profileId}/layers/a/a_config.json`,
        ]);
    });

    test("the size of a layer is estimated under the base without a doubled slash", async () => {
        const layer: LayerLike = { id: "b", layerDir: "layers/b", dataFile: "data/b.geojson" };
        expect(await LS.estimateLayerSize(layer)).toBe(1234);
        expect(requested()).toEqual([
            `https://cdn.test/geoleaf/${profileId}/layers/b/data/b.geojson`,
        ]);
    });

    test("an absolute data URL is estimated where it points, not under the profile", async () => {
        const layer: LayerLike = {
            id: "c",
            layerDir: "layers/c",
            dataFile: "https://open-data.test/c.geojson",
        };
        await LS.estimateLayerSize(layer);
        expect(requested()).toEqual(["https://open-data.test/c.geojson"]);
    });
});
