/**
 * The photos of the cards: their hosts reach the policy of the preview and of an exported site,
 * for images only, and their credits reach the README.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { metaPolicy, pagePolicy } from "../preview/page-policy.js";
import { openProfile } from "../profile/open-profile.js";
import { photoHosts, photosOf, type LayerPhotos } from "../profile/photo-fields.js";
import type { Outcome } from "../tool.js";
import { contextOn, tempRoot } from "./helpers.js";
import { tool } from "./write-cases.js";

const OWN = "https://photos.example.org/a.jpg";
const JOINED = "https://autres.example.net/b.jpg";
const CREDIT = { licence: "ODbL-1.0", attribution: "© Example" };
const L = { profile: "demo", layer: "lieux" };

let root: string;
let cleanup: () => Promise<void>;

const call = async (name: string, args: object): Promise<Outcome> => {
    const def = tool(name);
    const out = await def.run(def.input.parse(args), contextOn(root));
    expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
    return out;
};

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    await mkdir(join(root, "_prepared"));
    const feature = (properties: object): object => ({
        type: "Feature",
        properties,
        geometry: { type: "Point", coordinates: [-2.3, 48.6] },
    });
    const features = [
        feature({
            code: "A",
            photo: OWN,
            photo_credit: "Ann, CC BY-SA 4.0",
            photo_page: "https://photos.example.org/page-a",
            site: "https://lien.example.com",
        }),
        feature({ code: "B", photo: null, photo_credit: null, site: null }),
        feature({
            code: "C",
            photo: "http://clair.example.org/c.jpg",
            photo_credit: "x",
            site: null,
        }),
    ];
    const write = (file: string, text: string) => writeFile(join(root, "_prepared", file), text);
    await write("lieux.geojson", JSON.stringify({ type: "FeatureCollection", features }));
    await write("photos.csv", `code,adresse\nB,${JOINED}\n`);
    const source = { kind: "prepared", file: "lieux.geojson" };
    await call("add_layer", { ...L, label: "Lieux", ...CREDIT, source });
});
afterEach(() => cleanup());

const photos = async (): Promise<LayerPhotos[]> => {
    const { draft, bytes } = await openProfile(root, "demo");
    return photosOf(draft, bytes);
};
const asImage = (name: string): object => ({ name, label: "Photo", widget: "image" });

describe("the photos of the cards", () => {
    it("are those of the fields shown as images, and no other address", async () => {
        expect(await photos()).toEqual([]);
        const link = { name: "site", label: "Site", widget: "link" };
        await call("set_fields", { ...L, title: "code", fields: [asImage("photo"), link] });
        const found = await photos();
        expect(found).toEqual([
            {
                layer: "lieux",
                photos: [
                    {
                        address: OWN,
                        credit: "Ann, CC BY-SA 4.0",
                        page: "https://photos.example.org/page-a",
                    },
                ],
            },
        ]);
        expect(photoHosts(found)).toEqual(["https://photos.example.org"]);
    });

    it("are read from a joined table, warned of without a credit, and listed in the README", async () => {
        await call("add_join", {
            ...L,
            ...CREDIT,
            table: { kind: "prepared", file: "photos.csv", profilesBase: "profiles" },
            on: { feature: "code", table: "code" },
            fields: { vue: { column: "adresse", type: "string" } },
        });
        await call("set_fields", {
            ...L,
            title: "code",
            fields: [asImage("vue"), asImage("photo")],
        });
        expect(photoHosts(await photos())).toEqual([
            "https://autres.example.net",
            "https://photos.example.org",
        ]);
        const out = await call("export_profile", { profile: "demo" });
        const warnings = (out as unknown as { data: { warnings: unknown[] } }).data.warnings;
        expect(warnings).toContainEqual(
            expect.objectContaining({ code: "photo.no-credit", layer: "lieux", count: 1 })
        );
        const readme = await readFile(join(root, "_export", "demo", "README.md"), "utf8");
        expect(readme).toContain("The cards show 2 photos that stay where they are published");
        expect(readme).toMatch(/^- Ann, CC BY-SA 4\.0 — .*page-a$/m);
        expect(readme).toContain("- NO CREDIT: add one before publishing — ");
    });

    it("are drawn, and nothing else is read from their hosts", () => {
        for (const policy of [pagePolicy, metaPolicy]) {
            const directives = policy(["https://data.example.org"], ["https://photos.example.org"])
                .split("; ")
                .map((d): [string, string] => [d.split(" ")[0] ?? "", d]);
            const allowing = directives.filter(([, d]) => d.includes("photos.example.org"));
            expect(allowing.map(([name]) => name)).toEqual(["img-src"]);
        }
    });
});

describe("the photos of a gallery", () => {
    const FORT = {
        src: "https://fort.example.org/1.jpg",
        credit: "Bob, CC0",
        page: "https://fort.example.org/page-1",
    };
    const BARE = { src: "https://autres.example.net/2.jpg" };
    const M = { profile: "demo", layer: "etapes" };

    /** Two stages written in the call, one with two photos, as a layer with its card. */
    const stages = async (): Promise<Outcome> => {
        const rows = [
            { jour: "J1", lat: 48.6, lon: -2.3, photos: [FORT, BARE] },
            { jour: "J2", lat: 48.7, lon: -2.4, photos: null },
        ];
        const points = { op: "points", latitude: "lat", longitude: "lon" };
        await call("prepare_data", { rows, steps: [points], output: "etapes.geojson" });
        const source = { kind: "prepared", file: "etapes.geojson" };
        await call("add_layer", { ...M, label: "Étapes", ...CREDIT, source });
        const fields = [{ name: "photos", label: "Photos", widget: "gallery" }];
        return call("set_fields", { ...M, title: "jour", fields });
    };

    it("are written as a list, declared as one, and shown in the side panel", async () => {
        const out = await stages();
        expect((out as unknown as { data: object }).data).not.toHaveProperty("typeMismatch");
        const file = await readFile(join(root, "_prepared", "etapes.geojson"), "utf8");
        const doc = JSON.parse(file) as { features: { properties: { photos: unknown } }[] };
        expect(doc.features.map((f) => f.properties.photos)).toEqual([[FORT, BARE], null]);
        const { draft } = await openProfile(root, "demo");
        const config = draft.files.get("layers/etapes/etapes_config.json");
        expect(JSON.stringify(config)).toContain(
            '"primitive":"object[]","widget":"gallery","display":{"surfaces":["sidepanel"]'
        );
    });

    it("reach the image policy and the README, a photo without credit being said", async () => {
        await stages();
        const found = (await photos()).filter(({ layer }) => layer === "etapes");
        expect(found[0]?.photos).toEqual([
            { address: FORT.src, credit: FORT.credit, page: FORT.page },
            { address: BARE.src, credit: "", page: "" },
        ]);
        expect(photoHosts(found)).toEqual([
            "https://fort.example.org",
            "https://autres.example.net",
        ]);
        const out = await call("export_profile", { profile: "demo" });
        const warnings = (out as unknown as { data: { warnings: unknown[] } }).data.warnings;
        expect(warnings).toContainEqual(
            expect.objectContaining({ code: "photo.no-credit", layer: "etapes", count: 1 })
        );
        const readme = await readFile(join(root, "_export", "demo", "README.md"), "utf8");
        expect(readme).toMatch(/^- Bob, CC0 — .*page-1$/m);
    });
});
