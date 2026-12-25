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
    "LICENSE-DATA.md": "# Licences",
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
            // Named by nothing, asked for by its name: an export must keep the credits it owes.
            "LICENSE-DATA.md",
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

    it("takes a page the server gives for a missing file for no licence", async () => {
        configure({ "data.profilesBasePath": "../profiles" });
        serveAt(`${location.origin}/profiles/demo/`);
        const plain = fetch;
        vi.stubGlobal("fetch", (input: string) =>
            input.endsWith("/LICENSE-DATA.md")
                ? Promise.resolve(new Response("<!DOCTYPE html><title>App</title>"))
                : plain(input)
        );
        const result = await readServedProfile("demo", deps());
        expect(result.kind === "opened" && result.draft.assets.has("LICENSE-DATA.md")).toBe(false);
    });

    it("reads from another server when the base is absolute", async () => {
        configure({ "data.profilesBasePath": "https://profiles.example.org/p" });
        serveAt("https://profiles.example.org/p/demo/");
        const result = await readServedProfile("demo", deps());
        expect(result.kind).toBe("opened");
        // Written from the page, the sprite's address names this very profile: its file is there.
        expect(requested.filter((url) => url.endsWith("/icons/sprite.svg"))).toEqual([
            "https://profiles.example.org/p/demo/icons/sprite.svg",
        ]);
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

    it("reads the table a joined layer names, placed in the profile or written from the page, and none off the profile", async () => {
        const original = { ...SERVED };
        const collection = json({ type: "FeatureCollection", features: [] });
        Object.assign(SERVED, {
            "config/core/layers.json": json({
                layers: [
                    { id: "joined", configFile: "layers/joined/joined_config.json" },
                    { id: "abroad", configFile: "layers/abroad/abroad_config.json" },
                    { id: "sibling", configFile: "layers/sibling/sibling_config.json" },
                    { id: "placed", configFile: "layers/placed/placed_config.json" },
                ],
            }),
            // A relative address is read from the profile folder: it is the file's path.
            "layers/placed/placed_config.json": json({
                id: "placed",
                data: { file: "placed.geojson" },
                join: { table: { url: "layers/placed/data/rates.csv", format: "csv" } },
            }),
            "layers/placed/data/placed.geojson": collection,
            "layers/placed/data/rates.csv": "code,rate\nA,2\n",
            // The writing of before is the one the core fetches relative to the page.
            "layers/joined/joined_config.json": json({
                id: "joined",
                data: { file: "joined.geojson" },
                join: {
                    table: { url: "profiles/demo/layers/joined/data/figures.csv", format: "csv" },
                    on: { feature: "code", table: "code" },
                },
            }),
            "layers/joined/data/joined.geojson": collection,
            "layers/joined/data/figures.csv": "code,value\nA,1\n",
            // A table on another server stays an address.
            "layers/abroad/abroad_config.json": json({
                id: "abroad",
                data: { file: "abroad.geojson" },
                join: { table: { url: "https://open.example.org/figures.csv" } },
            }),
            "layers/abroad/data/abroad.geojson": collection,
            // A table of another profile is not this profile's file.
            "layers/sibling/sibling_config.json": json({
                id: "sibling",
                data: { file: "sibling.geojson" },
                join: { table: { url: "profiles/other/layers/sibling/data/figures.csv" } },
            }),
            "layers/sibling/data/sibling.geojson": collection,
        });
        try {
            configure({});
            serveAt(`${location.origin}/app/profiles/demo/`);
            const result = await readServedProfile("demo", deps());
            expect(result.kind).toBe("opened");
            if (result.kind !== "opened") return;
            expect([...result.draft.assets.keys()]).toEqual([
                "layers/joined/data/joined.geojson",
                "layers/joined/data/figures.csv",
                "layers/abroad/data/abroad.geojson",
                "layers/sibling/data/sibling.geojson",
                "layers/placed/data/placed.geojson",
                "layers/placed/data/rates.csv",
                // Written `../profiles/demo/…`: this very profile's sheet, wherever it is served.
                "icons/sprite.svg",
                "LICENSE-DATA.md",
            ]);
            expect(requested.filter((url) => url.endsWith("rates.csv"))).toEqual([
                `${location.origin}/app/profiles/demo/layers/placed/data/rates.csv`,
            ]);
            expect(requested.filter((url) => url.endsWith("figures.csv"))).toEqual([
                `${location.origin}/app/profiles/demo/layers/joined/data/figures.csv`,
            ]);
        } finally {
            for (const key of Object.keys(SERVED)) delete SERVED[key];
            Object.assign(SERVED, original);
        }
    });

    it("🛑 brings a layer's correspondence table, its legend image, and the tables of a template", async () => {
        const original = { ...SERVED };
        const collection = json({ type: "FeatureCollection", features: [] });
        Object.assign(SERVED, {
            "config/core/layers.json": json({
                layers: [{ id: "merged", configFile: "layers/merged/merged_config.json" }],
                layerTemplates: [
                    {
                        template: {
                            data: { directory: "data" },
                            join: { table: { url: "layers/jan/data/shared.csv" } },
                        },
                        instances: [
                            { id: "jan", dataFile: "jan.geojson" },
                            {
                                id: "feb",
                                dataFile: "feb.geojson",
                                join: { table: { url: "layers/feb/data/own.csv" } },
                            },
                        ],
                    },
                ],
            }),
            "layers/merged/merged_config.json": json({
                id: "merged",
                data: {
                    file: "merged.geojson",
                    raster: { legendUrl: "../profiles/demo/layers/merged/legend.svg" },
                },
                join: {
                    table: { url: "layers/merged/data/t.csv" },
                    recode: { table: { url: "profiles/demo/layers/merged/data/codes.csv" } },
                },
            }),
            "layers/merged/data/merged.geojson": collection,
            "layers/merged/data/t.csv": "code,rate\nA,2\n",
            "layers/merged/data/codes.csv": "old,new\nA,B\n",
            "layers/merged/legend.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
            "layers/jan/data/jan.geojson": collection,
            "layers/jan/data/shared.csv": "code,v\nA,1\n",
            "layers/feb/data/feb.geojson": collection,
            "layers/feb/data/own.csv": "code,v\nA,1\n",
        });
        try {
            configure({ "data.profilesBasePath": "https://profiles.example.org/p" });
            serveAt("https://profiles.example.org/p/demo/");
            const result = await readServedProfile("demo", deps());
            expect(result.kind).toBe("opened");
            const read = requested.map((url) =>
                url.replace("https://profiles.example.org/p/demo/", "")
            );
            expect(read).toEqual(
                expect.arrayContaining([
                    "layers/merged/data/t.csv",
                    "layers/merged/data/codes.csv",
                    "layers/merged/legend.svg",
                    "layers/jan/data/shared.csv",
                    "layers/feb/data/own.csv",
                ])
            );
        } finally {
            for (const key of Object.keys(SERVED)) delete SERVED[key];
            Object.assign(SERVED, original);
        }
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
