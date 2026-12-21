import { cp, mkdir, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { addJoin } from "../tools/add-join.js";
import { addLayerTo, addLayerTool } from "../tools/add-layer.js";
import { exportProfile, exportProfileTool } from "../tools/export-profile.js";
import { setStyle } from "../tools/set-style.js";
import { validateProfile } from "../tools/validate-profile.js";
import { FetchRefused } from "../net/guarded-fetch.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";

const POINTS = JSON.stringify({
    type: "FeatureCollection",
    features: [
        {
            type: "Feature",
            properties: { code: "01", kind: "a" },
            geometry: { type: "Point", coordinates: [-52.6, 5.1] },
        },
        {
            type: "Feature",
            properties: { code: "02", kind: "b" },
            geometry: { type: "Point", coordinates: [-52.7, 5.2] },
        },
    ],
});

const CREDIT = { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" };

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

async function prepared(name: string, text: string): Promise<void> {
    await mkdir(join(root, "_prepared"), { recursive: true });
    await writeFile(join(root, "_prepared", name), text, "utf8");
}

async function addSites(profile = "kourou"): Promise<void> {
    await prepared("sites.geojson", POINTS);
    const out = await addLayerTo(root, {
        profile,
        layer: "sites",
        label: "Sites",
        ...CREDIT,
        source: { kind: "prepared", file: "sites.geojson" },
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
}

describe("add_layer", () => {
    it("creates the profile at its first layer, embeds the prepared file, and stays valid", async () => {
        await addSites();
        const config = JSON.parse(
            await readFile(join(root, "kourou/layers/sites/sites_config.json"), "utf8")
        );
        const valid = await validateProfile(root, "kourou");
        expect(valid).toMatchObject({ ok: true, data: { valid: true } });
        expect(config.data).toMatchObject({
            licence: "ODbL-1.0",
            attribution: "© OpenStreetMap contributors",
        });
    });

    it("validates a layer without credit, with a warning that names it", async () => {
        await addSites();
        const credited = await validateProfile(root, "kourou");
        expect(JSON.stringify(credited)).not.toContain("credit.missing");
        const path = join(root, "kourou/layers/sites/sites_config.json");
        const config = JSON.parse(await readFile(path, "utf8"));
        delete config.data.attribution;
        await writeFile(path, JSON.stringify(config), "utf8");
        const out = await validateProfile(root, "kourou");
        expect(out).toMatchObject({
            ok: true,
            data: {
                valid: true,
                warnings: [
                    {
                        code: "credit.missing",
                        file: "layers/sites/sites_config.json",
                        pointer: "/data",
                        // The id is the disk's: a field of its own, not a word of the sentence.
                        layer: "sites",
                        note: expect.not.stringContaining("sites"),
                    },
                    // No card yet: named too, apart from the credit.
                    { code: "no-fields", layer: "sites" },
                ],
            },
        });
    });

    it("refuses an internal address, and writes nothing", async () => {
        const out = await addLayerTo(root, {
            profile: "kourou",
            layer: "x",
            label: "X",
            ...CREDIT,
            source: { kind: "geojson", url: "https://10.0.0.1/x.geojson" },
        });
        expect(out).toMatchObject({ ok: false, code: "private-address" });
        await expect(readdir(root)).resolves.toEqual([]);
    });

    it("refuses a prepared name that climbs out of the folder", async () => {
        const out = await addLayerTo(root, {
            profile: "kourou",
            layer: "x",
            label: "X",
            ...CREDIT,
            source: { kind: "prepared", file: "../x.geojson" },
        });
        expect(out).toMatchObject({ ok: false, code: "unsafe-path" });
    });

    it("refuses a prepared file reached through a link", async () => {
        await mkdir(join(root, "_prepared"));
        await writeFile(join(root, "outside.geojson"), POINTS);
        await symlink(join(root, "outside.geojson"), join(root, "_prepared", "l.geojson"));
        const out = await addLayerTo(root, {
            profile: "kourou",
            layer: "x",
            label: "X",
            ...CREDIT,
            source: { kind: "prepared", file: "l.geojson" },
        });
        expect(out).toMatchObject({ ok: false, code: "symlink" });
    });

    it("refuses a layer that exists", async () => {
        await addSites();
        await prepared("sites.geojson", POINTS);
        const again = await addLayerTo(root, {
            profile: "kourou",
            layer: "sites",
            label: "S",
            ...CREDIT,
            source: { kind: "prepared", file: "sites.geojson" },
        });
        expect(again).toMatchObject({ ok: false, code: "layer-taken" });
    });
});

describe("add_layer, a linked GeoJSON", () => {
    it("names in its answer a source too heavy for a browser, and writes the layer", async () => {
        const fetch = fakeFetcher({
            "bytes=0-0 https://data.test/irve.geojson": {
                status: 206,
                headers: { "content-range": `bytes 0-0/${347 * 1048576}` },
                body: "{",
            },
        });
        const out = await addLayerTo(
            root,
            {
                profile: "kourou",
                layer: "irve",
                label: "IRVE",
                ...CREDIT,
                source: { kind: "geojson", url: "https://data.test/irve.geojson" },
            },
            fetch
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { source: expect.stringMatching(/^a GeoJSON of 347 MB/) },
        });
        // Unknown size, or no network: nothing said, the layer is written.
        const quiet = await addLayerTo(
            root,
            {
                profile: "kourou",
                layer: "light",
                label: "L",
                ...CREDIT,
                source: { kind: "geojson", url: "https://data.test/light.geojson" },
            },
            fakeFetcher({ "https://data.test/light.geojson": new FetchRefused("network", "down") })
        );
        expect(quiet, JSON.stringify(quiet)).toMatchObject({ ok: true });
        expect(JSON.stringify(quiet)).not.toContain('"source"');
    });
});

describe("set_style", () => {
    it("colours the categories read from the embedded data", async () => {
        await addSites();
        const out = await setStyle(contextOn(root), {
            profile: "kourou",
            layer: "sites",
            style: { mode: "categorized", field: "kind" },
            legend: "Kind",
        });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const style = await readFile(join(root, "kourou/layers/sites/styles/default.json"), "utf8");
        expect(style).toContain('"styleRules"');
        expect(out).not.toHaveProperty("data.uncoloured");
    });

    it("names the values of the data a given list leaves without a colour", async () => {
        await addSites();
        const paint = (values: string[]) =>
            setStyle(contextOn(root), {
                profile: "kourou",
                layer: "sites",
                style: { mode: "categorized", field: "kind", values },
            });
        const none = await paint(["nothing in the data"]);
        const held = none.ok
            ? ((none.data as Record<string, unknown>)["uncoloured"] as string[])
            : [];
        expect(held.length).toBeGreaterThan(0);
        expect(await paint(held)).not.toHaveProperty("data.uncoloured");
    });

    it("refuses a layer that does not exist", async () => {
        await addSites();
        const out = await setStyle(contextOn(root), {
            profile: "kourou",
            layer: "nope",
            style: { mode: "simple" },
        });
        expect(out).toMatchObject({ ok: false, code: "no-layer" });
    });
});

describe("add_join", () => {
    it("embeds a prepared table and reports the coverage", async () => {
        await addSites();
        await prepared("stats.csv", "insee,taux\n01,3.5\n09,1\n");
        const out = await addJoin(
            root,
            {
                profile: "kourou",
                layer: "sites",
                table: { kind: "prepared", file: "stats.csv", profilesBase: "profiles" },
                on: { feature: "code", table: "insee" },
                fields: { taux: { column: "taux", type: "number", kind: "rate" } },
                licence: "Licence Ouverte 2.0",
                attribution: "Insee, recensement",
            },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                coverage: {
                    measured: true,
                    matched: 1,
                    unmatched: 1,
                    unmatchedSample: ["02"],
                    tableCodesUnused: 1,
                },
            },
        });
        // The table's credit joins the layer's: the map credits it, the export decides on both.
        const config = JSON.parse(
            await readFile(join(root, "kourou/layers/sites/sites_config.json"), "utf8")
        );
        expect(config.data).toMatchObject({
            licence: "ODbL-1.0 + Licence Ouverte 2.0",
            attribution: "© OpenStreetMap contributors · Insee, recensement",
        });
        const exported = await exportProfile(
            root,
            { profile: "kourou", embed: "auto" },
            fakeFetcher({})
        );
        expect(exported, JSON.stringify(exported)).toMatchObject({ ok: true });
        const readme = await readFile(join(root, "_export/kourou/README.md"), "utf8");
        expect(readme).toContain("ODbL-1.0 \\+ Licence Ouverte 2.0");
        expect(readme).toContain("Insee, recensement");
    });

    it("does not repeat a credit the layer already gives", async () => {
        await addSites();
        await prepared("stats.csv", "insee,taux\n01,3.5\n");
        const out = await addJoin(
            root,
            {
                profile: "kourou",
                layer: "sites",
                table: { kind: "prepared", file: "stats.csv", profilesBase: "profiles" },
                on: { feature: "code", table: "insee" },
                fields: { taux: { column: "taux", type: "number" } },
                ...CREDIT,
            },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const config = JSON.parse(
            await readFile(join(root, "kourou/layers/sites/sites_config.json"), "utf8")
        );
        expect(config.data).toMatchObject(CREDIT);
    });
});

describe("export_profile", () => {
    it("writes the folder and a README crediting every layer", async () => {
        await addSites();
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "auto", offline: {} },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { folder: "_export/kourou" },
        });
        const readme = await readFile(join(root, "_export/kourou/README.md"), "utf8");
        expect(readme).toContain("© OpenStreetMap contributors");
        expect(readme).toContain("embedded");
    });

    it("marks in the README a layer whose address the sources guide does not know", async () => {
        for (const [layer, url] of [
            ["regions", "https://data.geopf.fr/wfs/ows?SERVICE=WFS&REQUEST=GetFeature&TYPENAMES=x"],
            ["found", "https://example.org/found.geojson"],
        ] as const) {
            const out = await addLayerTo(root, {
                profile: "kourou",
                layer,
                label: layer,
                ...CREDIT,
                source: { kind: "geojsonService", url },
            });
            expect(out.ok, JSON.stringify(out)).toBe(true);
        }
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const readme = await readFile(join(root, "_export/kourou/README.md"), "utf8");
        // A layer's block runs from its heading to the next heading.
        const section = (id: string): string => {
            const start = readme.indexOf(`(\`${id}\`)`);
            return readme.slice(start, readme.indexOf("\n#", start));
        };
        expect(section("found")).toContain("not in the GeoLeaf sources guide");
        expect(section("regions")).not.toContain("not in the GeoLeaf sources guide");
    });

    it("marks the embedded layers offline and writes the bounds asked for", async () => {
        await addSites();
        const bounds = { west: -52.8, south: 5.1, east: -52.6, north: 5.3 };
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "auto", offline: { bounds } },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const profile = JSON.parse(
            await readFile(join(root, "_export/kourou/profile.json"), "utf8")
        );
        expect(profile.map.bounds).toEqual([
            [5.1, -52.8],
            [5.3, -52.6],
        ]);
        const config = JSON.parse(
            await readFile(join(root, "_export/kourou/layers/sites/sites_config.json"), "utf8")
        );
        expect(config.offline).toMatchObject({ enabled: true, maxFeatures: 2 });
        // The offline engine and the button that opens its window are opt-in: both switched on.
        // The export button every new profile has, and the offline engine.
        expect(profile.Files.modules).toEqual({
            offline: "config/plugins/offline.json",
            print: "config/plugins/print.json",
        });
        const module = JSON.parse(
            await readFile(join(root, "_export/kourou/config/plugins/offline.json"), "utf8")
        );
        expect(module).toMatchObject({ enabled: true });
        const ui = JSON.parse(
            await readFile(join(root, "_export/kourou/config/core/ui.json"), "utf8")
        );
        expect(ui).toMatchObject({ ui: { showCacheButton: true } });
        // No basemap declared for offline download: the client and the README say so.
        expect(JSON.stringify(out)).toContain("no basemap declared offline: true");
        const readme = await readFile(join(root, "_export/kourou/README.md"), "utf8");
        expect(readme).toContain("The basemap is not downloaded");
        expect(readme).toContain("modules.pwa.enabled");
    });

    it("leaves the offline engine off when the export is not prepared for offline", async () => {
        await addSites();
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "auto" },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const profile = JSON.parse(
            await readFile(join(root, "_export/kourou/profile.json"), "utf8")
        );
        expect(profile.Files.modules).toEqual({ print: "config/plugins/print.json" });
        await expect(
            readFile(join(root, "_export/kourou/config/plugins/offline.json"), "utf8")
        ).rejects.toThrow();
    });

    it("keeps a GeoJSON service linked, and copies its answer in only when offline", async () => {
        const service = "https://data.test/wfs?outputFormat=application/json";
        await addLayerTo(root, {
            profile: "kourou",
            layer: "bati",
            label: "Bâti",
            ...CREDIT,
            source: { kind: "geojsonService", url: service },
        });
        const fetch = fakeFetcher({ [service]: { body: POINTS } });
        const online = await exportProfile(root, { profile: "kourou", embed: "auto" }, fetch);
        expect(online, JSON.stringify(online)).toMatchObject({
            ok: true,
            data: {
                layers: [
                    {
                        id: "bati",
                        mode: "linked",
                        note: "a GeoJSON service, read when the map opens",
                    },
                ],
            },
        });
        const offline = await exportProfile(
            root,
            { profile: "kourou", embed: "auto", offline: {} },
            fetch
        );
        expect(offline, JSON.stringify(offline)).toMatchObject({
            ok: true,
            data: { layers: [{ id: "bati", mode: "embedded" }] },
        });
        const config = JSON.parse(
            await readFile(join(root, "_export/kourou/layers/bati/bati_config.json"), "utf8")
        );
        expect(config.data).not.toHaveProperty("dataUrl");
        expect(config.offline).toMatchObject({ enabled: true, maxFeatures: 2 });
    });

    it("embeds a GeoJSON written in Windows-1252 as UTF-8, and says how it was read", async () => {
        await addLayerTo(root, {
            profile: "kourou",
            layer: "rando",
            label: "Randonnées",
            ...CREDIT,
            source: { kind: "geojson", url: "https://data.test/rando.geojson" },
        });
        const latin = Buffer.from(POINTS.replace('"a"', '"Pont Roux \u00e0 Keranvot"'), "latin1");
        const fetch = fakeFetcher({
            "https://data.test/rando.geojson": { body: Uint8Array.from(latin) },
        });
        const out = await exportProfile(root, { profile: "kourou", embed: "auto" }, fetch);
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                layers: [
                    { id: "rando", mode: "embedded", note: expect.stringMatching(/not UTF-8/) },
                ],
            },
        });
        const copied = await readFile(join(root, "_export/kourou/layers/rando/data/rando.geojson"));
        // The copy is UTF-8: the map reads the accent, not a replacement character.
        expect(new TextDecoder("utf-8", { fatal: true }).decode(copied)).toContain(
            "Pont Roux à Keranvot"
        );
    });

    it("warns of a licence it does not know as open, in its answer and in the README", async () => {
        await addLayerTo(root, {
            profile: "kourou",
            layer: "parcs",
            label: "Parcs",
            licence: "Non spécifiée",
            attribution: "Ville",
            source: { kind: "geojson", url: "https://data.test/small.geojson" },
        });
        const fetch = fakeFetcher({ "https://data.test/small.geojson": { body: POINTS } });
        const out = await exportProfile(root, { profile: "kourou", embed: "auto" }, fetch);
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { layers: [{ id: "parcs", mode: "linked" }] },
        });
        // The licence is the profile's text: a field of the warning, not a word of its sentence.
        expect(out).toMatchObject({
            ok: true,
            data: {
                warnings: expect.arrayContaining([
                    expect.objectContaining({
                        code: "licence.unknown",
                        layer: "parcs",
                        licence: "Non spécifiée",
                        note: expect.not.stringContaining("Non spécifiée"),
                    }),
                ]),
            },
        });
        const readme = await readFile(join(root, "_export/kourou/README.md"), "utf8");
        expect(readme).toContain("not recognised as an open licence");
    });

    it("refuses inverted bounds at the arguments", () => {
        const args = {
            profile: "kourou",
            offline: { bounds: { west: 1, south: 0, east: 0, north: 1 } },
        };
        expect(exportProfileTool.input.safeParse(args).success).toBe(false);
    });

    it("refuses a layer without its credit, and writes nothing", async () => {
        await addSites();
        const configPath = join(root, "kourou/layers/sites/sites_config.json");
        const config = JSON.parse(await readFile(configPath, "utf8"));
        delete config.data.licence;
        await writeFile(configPath, JSON.stringify(config));
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(out).toMatchObject({ ok: false, code: "missing-credit" });
        await expect(readdir(join(root, "_export"))).rejects.toThrow();
    });

    it("refuses to export embedded data whose licence forbids copying", async () => {
        await prepared("sites.geojson", POINTS);
        await addLayerTo(root, {
            profile: "kourou",
            layer: "sites",
            label: "S",
            licence: "All rights reserved",
            attribution: "ACME",
            source: { kind: "prepared", file: "sites.geojson" },
        });
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(out).toMatchObject({ ok: false, code: "licence-forbids-embedding" });
    });

    it("copies a small linked GeoJSON in, and keeps a large one linked", async () => {
        await addLayerTo(root, {
            profile: "kourou",
            layer: "small",
            label: "S",
            ...CREDIT,
            source: { kind: "geojson", url: "https://data.test/small.geojson" },
        });
        await addLayerTo(root, {
            profile: "kourou",
            layer: "big",
            label: "B",
            ...CREDIT,
            source: { kind: "geojson", url: "https://data.test/big.geojson" },
        });
        const fetch = fakeFetcher({
            "https://data.test/small.geojson": { body: POINTS },
            "https://data.test/big.geojson": { body: POINTS, truncated: true },
        });
        const out = await exportProfile(root, { profile: "kourou", embed: "auto" }, fetch);
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                // A reopened draft lists its layers in folder order: the set is what counts.
                layers: expect.arrayContaining([
                    { id: "small", mode: "embedded" },
                    { id: "big", mode: "linked", note: "larger than 5 MB" },
                ]),
            },
        });
    });

    it("refuses an address that carries a key", async () => {
        await addLayerTo(root, {
            profile: "kourou",
            layer: "k",
            label: "K",
            ...CREDIT,
            source: { kind: "geojson", url: "https://data.test/k.geojson?apikey=secret123" },
        });
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(out).toMatchObject({ ok: false, code: "key-in-address" });
        expect(JSON.stringify(out)).not.toContain("secret123");
    });

    it.each([
        ["http:", "http://data.test/s.geojson"],
        ["localhost", "https://localhost/s.geojson"],
        ["a local name", "https://nas.local/s.geojson"],
        ["an internal IP, as the URL parser writes it", "https://[::ffff:7f00:1]/s.geojson"],
        ["a private IPv4", "https://192.168.1.10/s.geojson"],
    ])("refuses an address a published map cannot read: %s", async (_what, address) => {
        await addLayerTo(root, {
            profile: "kourou",
            layer: "s",
            label: "S",
            ...CREDIT,
            source: { kind: "geojson", url: "https://data.test/s.geojson" },
        });
        // Written by hand afterwards, as a profile edited outside the server would be.
        const file = join(root, "kourou/layers/s/s_config.json");
        await writeFile(
            file,
            (await readFile(file, "utf8")).replaceAll("https://data.test/s.geojson", address),
            "utf8"
        );
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: false, code: "unsafe-address" });
        await expect(readdir(join(root, "_export"))).rejects.toThrow();
    });
});

describe("export_profile, the folder written", () => {
    it("replaces the previous export whole, and leaves no working folder behind", async () => {
        await addSites();
        await exportProfile(root, { profile: "kourou", embed: "none" }, fakeFetcher({}));
        await writeFile(join(root, "_export/kourou/stale.txt"), "from before", "utf8");
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(out.ok, JSON.stringify(out)).toBe(true);
        expect(await readdir(join(root, "_export"))).toEqual(["kourou"]);
        await expect(readFile(join(root, "_export/kourou/stale.txt"))).rejects.toThrow();
    });

    it("keeps a layer linked when its source does not answer now, and still exports", async () => {
        await addLayerTo(root, {
            profile: "kourou",
            layer: "far",
            label: "Far",
            ...CREDIT,
            source: { kind: "geojson", url: "https://data.test/far.geojson" },
        });
        const fetch = fakeFetcher({
            "https://data.test/far.geojson": new FetchRefused("network", "could not be read"),
        });
        const out = await exportProfile(root, { profile: "kourou", embed: "auto" }, fetch);
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                layers: [{ id: "far", mode: "linked", note: expect.stringMatching(/^not read/) }],
            },
        });
    });

    it("never embeds what is not a feature collection: a page served in place of data stays linked", async () => {
        await addLayerTo(root, {
            profile: "kourou",
            layer: "page",
            label: "Page",
            ...CREDIT,
            source: { kind: "geojson", url: "https://data.test/page.geojson" },
        });
        const fetch = fakeFetcher({
            "https://data.test/page.geojson": {
                headers: { "content-type": "text/html" },
                body: "<html><script>alert(1)</script></html>",
            },
        });
        const out = await exportProfile(root, { profile: "kourou", embed: "auto" }, fetch);
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { layers: [{ id: "page", mode: "linked", note: "not a feature collection" }] },
        });
        const written = await readdir(join(root, "_export/kourou"), { recursive: true });
        expect(written.some((f) => String(f).includes("page.geojson"))).toBe(false);
    });

    it("writes a label or a credit into the README as text, never as Markdown", async () => {
        await prepared("sites.geojson", POINTS);
        await addLayerTo(root, {
            profile: "kourou",
            layer: "sites",
            label: "Sites\n# Injected heading\n[click](https://evil.test)",
            licence: "ODbL-1.0",
            attribution: "<img src=x onerror=alert(1)> © OSM",
            source: { kind: "prepared", file: "sites.geojson" },
        });
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(out.ok, JSON.stringify(out)).toBe(true);
        const readme = await readFile(join(root, "_export/kourou/README.md"), "utf8");
        expect(readme).not.toMatch(/^# Injected/m);
        expect(readme).not.toContain("](https://evil.test)");
        expect(readme).not.toMatch(/(^|[^\\])<img/m);
        expect(readme).toContain("\\<img");
        expect(readme).toContain("\\# Injected heading \\[click\\]\\(https\\://evil.test\\)");
    });
});

describe("where a write goes", () => {
    it("writes a copied profile in its own folder, not in the one its profile.json names", async () => {
        await addSites("paris");
        await cp(join(root, "paris"), join(root, "paris-v2"), { recursive: true });
        const before = await readdir(join(root, "paris"), { recursive: true });
        await prepared("more.geojson", POINTS);
        const out = await addLayerTo(root, {
            profile: "paris-v2",
            layer: "more",
            label: "More",
            ...CREDIT,
            source: { kind: "prepared", file: "more.geojson" },
        });
        expect(out.ok, JSON.stringify(out)).toBe(true);
        expect((await readdir(join(root, "paris"), { recursive: true })).sort()).toEqual(
            before.sort()
        );
        await expect(
            readFile(join(root, "paris-v2/layers/more/more_config.json"), "utf8")
        ).resolves.toContain("more");
    });

    it("runs two writes on one profile one after the other: neither loses the other's layer", async () => {
        await addSites();
        const ctx = contextOn(root);
        const layers = ["a", "b", "c", "d"];
        for (const id of layers) await prepared(`${id}.geojson`, POINTS);
        const outs = await Promise.all(
            layers.map((id) =>
                addLayerTool.run(
                    addLayerTool.input.parse({
                        profile: "kourou",
                        layer: id,
                        label: id,
                        ...CREDIT,
                        source: { kind: "prepared", file: `${id}.geojson` },
                    }),
                    ctx
                )
            )
        );
        expect(
            outs.every((o) => o.ok),
            JSON.stringify(outs)
        ).toBe(true);
        const layersFile = await readFile(join(root, "kourou/config/core/layers.json"), "utf8");
        for (const id of ["sites", ...layers]) {
            expect(layersFile).toContain(`"${id}"`);
            await expect(
                readFile(join(root, `kourou/layers/${id}/${id}_config.json`), "utf8")
            ).resolves.toBeTruthy();
        }
        await expect(validateProfile(root, "kourou")).resolves.toMatchObject({ ok: true });
    });
});
