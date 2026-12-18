/*!
 * @geoleaf-plugins/studio — opening the profile the application serves
 * © 2026 Mattieu Pottier — MIT License
 *
 * A server in memory answers `fetch`; the walk must ask for what the core would read — no more:
 * every file it requests is listed and compared.
 */
import { MAX_FILE_BYTES } from "@geoleaf/profile-kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listServedProfiles, readServedProfile } from "../adapters/served-profile.js";
import type { OpenDeps } from "../services/open.js";
import { createMemoryAssetStore } from "../services/persistence.js";

const json = (value: unknown): string => JSON.stringify(value);

const PROFILE = {
    id: "demo",
    label: "Démo",
    bundleFile: "profile-bundle.0123456789abcdef.json",
    Files: {
        themesFile: "config/core/themes.json",
        layersFile: "config/core/layers.json",
        modules: { taxonomy: "config/plugins/taxonomy.json" },
    },
};

/** The files of the served profile, by profile-relative path. */
const SERVED: Record<string, string> = {
    "profile.json": json(PROFILE),
    "config/core/themes.json": json({ themes: [] }),
    "config/core/layers.json": json({
        layers: [
            { id: "sites", configFile: "layers/sites/sites_config.json" },
            { id: "remote", configFile: "layers/remote/remote_config.json" },
            { id: "zones", configFile: "layers/zones/zones_config.json" },
        ],
        layerTemplates: [
            {
                template: {
                    data: { directory: "data" },
                    styles: { available: [{ file: "d.json" }] },
                },
                instances: [{ id: "rain_jan", dataFile: "jan.geojson" }, { id: "../x" }],
            },
        ],
    }),
    "config/plugins/taxonomy.json": json({
        icons: { spriteUrl: "../profiles/demo/icons/sprite.svg" },
    }),
    "layers/sites/sites_config.json": json({
        id: "sites",
        data: { directory: "data", file: "sites.geojson" },
        styles: { default: "default.json", available: [{ id: "default", file: "default.json" }] },
    }),
    "layers/sites/styles/default.json": json({ style: {} }),
    "layers/sites/data/sites.geojson": json({ type: "FeatureCollection", features: [] }),
    "layers/remote/remote_config.json": json({
        id: "remote",
        data: { file: "https://open.example.org/remote.geojson" },
    }),
    "layers/rain_jan/styles/d.json": json({ style: {} }),
    // FlatGeobuf names its file by `data.url`, from the profile's root.
    "layers/zones/zones_config.json": json({
        id: "zones",
        plugin: "flatgeobuf",
        data: { url: "layers/zones/data/zones.fgb" },
    }),
    "layers/zones/data/zones.fgb": "fgb",
    "icons/sprite.svg": '<svg xmlns="http://www.w3.org/2000/svg"><symbol id="a"/></svg>',
    "profile-bundle.0123456789abcdef.json": json({ _bundleVersion: "1.0" }),
};

let requested: string[];

function serveAt(prefix: string): void {
    requested = [];
    vi.stubGlobal(
        "fetch",
        vi.fn((input: string) => {
            const url = new URL(input);
            requested.push(url.href);
            const path = url.href.startsWith(prefix) ? url.href.slice(prefix.length) : null;
            const body = path === null ? undefined : SERVED[path];
            return Promise.resolve(
                body === undefined ? new Response("", { status: 404 }) : new Response(body)
            );
        })
    );
}

function configure(values: Record<string, unknown>): void {
    vi.stubGlobal("GeoLeaf", {
        Config: { get: (key: string, fallback: unknown) => values[key] ?? fallback },
    });
}

const deps = (): OpenDeps => ({
    digest: () => Promise.resolve("a".repeat(64)),
    store: createMemoryAssetStore(),
    sanitizeSvg: (text) => text,
});

beforeEach(() => {
    window.history.replaceState(null, "", "/app/index.html");
});

afterEach(() => vi.unstubAllGlobals());

describe("listServedProfiles", () => {
    it("offers the active profile first, then the switcher's, each once and each valid", () => {
        configure({
            "data.activeProfile": "demo",
            "data.availableProfiles": [{ id: "other" }, { id: "demo" }, { id: "../etc" }, {}],
        });
        expect(listServedProfiles()).toEqual(["demo", "other"]);
    });
});

describe("readServedProfile", () => {
    it("reads what the profile names, under a relative base, and nothing else", async () => {
        configure({ "data.profilesBasePath": "../profiles" });
        serveAt(`${location.origin}/profiles/demo/`);
        const result = await readServedProfile("demo", deps());
        expect(result.kind).toBe("opened");
        if (result.kind !== "opened") return;
        expect([...result.draft.files.keys()]).toEqual([
            "profile.json",
            "config/core/themes.json",
            "config/plugins/taxonomy.json",
            "config/core/layers.json",
            "layers/sites/sites_config.json",
            "layers/sites/styles/default.json",
            "layers/remote/remote_config.json",
            "layers/zones/zones_config.json",
            "layers/rain_jan/styles/d.json",
        ]);
        expect([...result.draft.assets.keys()]).toEqual([
            "layers/sites/data/sites.geojson",
            "layers/zones/data/zones.fgb",
            "icons/sprite.svg",
        ]);
        // The remote address stays an address: never asked for, under any form.
        expect(requested.some((url) => url.includes("open.example.org"))).toBe(false);
        expect(requested.every((url) => url.startsWith(`${location.origin}/profiles/demo/`))).toBe(
            true
        );
        // An instance whose data file the server lacks is asked for once, and simply absent.
        expect(
            requested.filter((url) => url.endsWith("/layers/rain_jan/data/jan.geojson"))
        ).toHaveLength(1);
        // An instance with an unsafe id is never asked for.
        expect(requested.some((url) => url.includes("/x/"))).toBe(false);
        expect(result.bundle).toEqual({ _bundleVersion: "1.0" });
    });

    it("reads from another server when the base is absolute", async () => {
        configure({ "data.profilesBasePath": "https://profiles.example.org/p" });
        serveAt("https://profiles.example.org/p/demo/");
        const result = await readServedProfile("demo", deps());
        expect(result.kind).toBe("opened");
        // The sprite is named relative to the application, not to that server: not read.
        expect(requested.some((url) => url.endsWith("/icons/sprite.svg"))).toBe(false);
    });

    it("refuses a profile past the byte limits by its true reason", async () => {
        configure({ "data.profilesBasePath": "../profiles" });
        serveAt(`${location.origin}/profiles/demo/`);
        const heavy = new Uint8Array(MAX_FILE_BYTES + 1);
        const plain = fetch;
        vi.stubGlobal("fetch", (input: string) =>
            input.endsWith("/sites.geojson") ? Promise.resolve(new Response(heavy)) : plain(input)
        );
        expect(await readServedProfile("demo", deps())).toEqual({
            kind: "refused",
            reason: "too-large",
        });
    });

    it("refuses a folder without profile.json", async () => {
        configure({});
        serveAt("https://nowhere.invalid/");
        expect(await readServedProfile("demo", deps())).toEqual({
            kind: "refused",
            reason: "no-profile",
        });
    });

    it("follows a layer's data where the core looks for it, and never off the profile", async () => {
        const original = { ...SERVED };
        Object.assign(SERVED, {
            "config/core/layers.json": json({
                layers: [
                    { id: "named", configFile: "layers/named/named_config.json" },
                    { id: "shared", configFile: "layers/shared/shared_config.json" },
                    { id: "rooted", configFile: "layers/rooted/rooted_config.json" },
                    { id: "fled", configFile: "layers/fled/fled_config.json" },
                    { id: "absent", configFile: "layers/absent/absent_config.json" },
                    { id: "bare" },
                ],
            }),
            // `dataFile` wins over `data`, and is relative to the layer's folder.
            "layers/named/named_config.json": json({
                dataFile: "own/named.geojson",
                data: { file: "ignored.geojson" },
            }),
            "layers/named/own/named.geojson": json({ type: "FeatureCollection", features: [] }),
            // `../` steps out to the profile folder, once.
            "layers/shared/shared_config.json": json({ dataFile: "../common.geojson" }),
            "common.geojson": json({ type: "FeatureCollection", features: [] }),
            // A server-absolute path is the server's, not the profile's.
            "layers/rooted/rooted_config.json": json({ dataFile: "/data/rooted.geojson" }),
            // A FlatGeobuf address that leaves the profile is not followed.
            "layers/fled/fled_config.json": json({
                plugin: "flatgeobuf",
                data: { url: "../../elsewhere.fgb" },
            }),
        });
        try {
            configure({});
            serveAt(`${location.origin}/app/profiles/demo/`);
            const result = await readServedProfile("demo", deps());
            expect(result.kind).toBe("opened");
            if (result.kind !== "opened") return;
            // Outside the structure a profile has: listed as set aside, and not even fetched.
            expect(result.setAside).toEqual(
                expect.arrayContaining([
                    { path: "layers/named/own/named.geojson", reason: "not-in-profile" },
                    { path: "common.geojson", reason: "not-in-profile" },
                ])
            );
            const asked = requested.map((u) => new URL(u).pathname);
            expect(asked).not.toContain("/data/rooted.geojson");
            expect(asked.some((p) => p.endsWith("elsewhere.fgb"))).toBe(false);
            expect(asked.some((p) => p.endsWith("ignored.geojson"))).toBe(false);
            expect(
                asked.some((p) => p.endsWith("named.geojson") || p.endsWith("common.geojson"))
            ).toBe(false);
        } finally {
            for (const key of Object.keys(SERVED)) delete SERVED[key];
            Object.assign(SERVED, original);
        }
    });
});
