// @vitest-environment node
/*!
 * @geoleaf/profile-kit — a key without a telling parameter name, and what looks like one
 * © 2026 Mattieu Pottier — MIT License
 *
 * A key may stand in the path of an address, or under a name of the service's own. It is then
 * known by the segment before it or by its published shape, never by how random it looks: public
 * datasets carry identifiers drawn at random too. The second half of this suite holds that side,
 * on every address the shipped profiles and the sources guide name.
 */
import { readFileSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { carriesKey, checkUrl, maskUrl } from "../index.js";

// Forged, and assembled at run time: written whole, a scanner would take this file for a leak.
const forged = (head: string, length: number): string =>
    head + "Forged0".repeat(20).slice(0, length);
const JWT = [forged("eyJ", 20), forged("eyJ", 30), forged("", 20)].join(".");
const SHAPES: ReadonlyArray<readonly [string, string]> = [
    ["a JSON Web Token", JWT],
    ["a Mapbox token", ["pk", forged("eyJ", 40), forged("", 22)].join(".")],
    ["a Google API key", forged("AIza", 35)],
    ["an AWS access key id", ["AK", "IA", "FORGED0FORGED000"].join("")],
    ["an ArcGIS API key", forged("AAPK", 60)],
];

describe("a key known by its shape", () => {
    it.each(SHAPES)("%s, in the path, under any name, or in a fragment", (_what, key) => {
        for (const url of [
            `https://tiles.example.org/v1/${key}/{z}/{x}/{y}.png`,
            `https://tiles.example.org/{z}/{x}/{y}.png?u=${key}&lang=fr`,
            `https://tiles.example.org/style.json#u=${key}`,
        ]) {
            expect(carriesKey(url), url).toBe(true);
            expect(maskUrl(url), url).not.toContain(key);
            expect(maskUrl(url), url).toContain("•••");
        }
    });

    it("is warned about by the name that holds it", () => {
        const key = SHAPES[2]?.[1] ?? "";
        expect(checkUrl(`https://a.org/x?u=${key}&lang=fr`, "https")).toMatchObject({
            keyParams: ["u"],
        });
        expect(checkUrl("https://a.org/token/0a1b2c3d4e5f6a7b/x", "https")).toMatchObject({
            keyParams: ["token"],
        });
    });
});

describe("a key under a compound name", () => {
    it.each([
        "licenseKey",
        "license_key",
        "licence-key",
        "secretKey",
        "authkey",
        "auth_key",
        "pass",
    ])("%s", (name) => {
        const url = `https://a.org/x?${name}=s3cr3t&lang=fr`;
        expect(carriesKey(url)).toBe(true);
        expect(maskUrl(url)).toBe(`https://a.org/x?${name}=•••&lang=fr`);
    });

    it.each(["bypass", "compass", "passage", "code", "ticket", "mykey", "sort_key", "licence"])(
        "an ordinary parameter: %s",
        (name) => {
            expect(carriesKey(`https://a.org/x?${name}=abc`)).toBe(false);
        }
    );
});

describe("a key after the segment that names it", () => {
    it("is seen and masked, the rest of the path kept", () => {
        const url = "https://a.org/key/0a1b2c3d4e5f6a7b/{z}/{x}/{y}.png";
        expect(carriesKey(url)).toBe(true);
        expect(maskUrl(url)).toBe("https://a.org/key/•••/{z}/{x}/{y}.png");
    });

    it.each([
        "https://a.org/key/{key}/{z}/{x}/{y}.png",
        "https://a.org/key/figures/2024/data.csv",
        "https://a.org/token/2024-01-01.csv",
        "https://a.org/key/key-indicators-2024.geojson",
        "https://a.org/secret/gardens-of-the-city/x.json",
        "https://a.org/monkey/0a1b2c3d4e5f6a7b/x.png",
    ])("is not a folder, a file or a placeholder: %s", (url) => {
        expect(carriesKey(url)).toBe(false);
        expect(maskUrl(url)).toBe(url);
    });
});

describe("the key NASA FIRMS writes in the path of its services", () => {
    const key = "0f1e2d3c".repeat(4);

    it.each([
        ["https://firms.modaps.eosdis.nasa.gov/api/area/csv/", "/VIIRS_SNPP_NRT/world/1"],
        ["https://firms.modaps.eosdis.nasa.gov/mapserver/wms/fires/", "/?SERVICE=WMS"],
        ["https://FIRMS2.modaps.eosdis.nasa.gov/api/country/csv/", ""],
    ])("is seen, masked and named: %s", (head, tail) => {
        expect(carriesKey(head + key + tail)).toBe(true);
        expect(maskUrl(head + key + tail)).toBe(`${head}•••${tail}`);
        expect(checkUrl(head + key + tail, "https")).toMatchObject({ keyParams: ["MAP_KEY"] });
    });

    it.each([
        // The file the sources guide names, and the same digits where they are a dataset.
        "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J2_VIIRS_C2_Global_24h.csv",
        "https://firms.modaps.eosdis.nasa.gov/api/area/csv/{MAP_KEY}/VIIRS_SNPP_NRT/world/1",
        `https://data.example.org/api/area/csv/${key}/world/1`,
        `https://firms.modaps.eosdis.nasa.gov.example.org/api/area/csv/${key}/world`,
    ])("is not looked for elsewhere: %s", (url) => {
        expect(carriesKey(url)).toBe(false);
        expect(maskUrl(url)).toBe(url);
    });
});

describe("a key in a fragment written as a query", () => {
    it("is warned about by its name, as one in the query is", () => {
        expect(checkUrl("https://a.org/style.json#access_token=abc", "https")).toMatchObject({
            keyParams: ["access_token"],
        });
        const key = SHAPES[2]?.[1] ?? "";
        expect(checkUrl(`https://a.org/s.json?token=a#u=${key}&lang=fr`, "https")).toMatchObject({
            keyParams: ["token", "u"],
        });
        expect(checkUrl("https://a.org/x#map=5/48/2", "https")).toMatchObject({ keyParams: [] });
    });
});

describe("a name that carries a credential, by itself or by its last word", () => {
    it.each([
        ...["map_key", "MAP_KEY", "user_key", "sas", "auth_token", "api-token", "private-token"],
        ...["accessToken", "X-Amz-Signature", "X-Amz-Credential", "maps-apikey"],
    ])("%s", (name) => {
        const url = `https://a.org/{z}/{x}/{y}.png?lang=fr&${name}=abc`;
        expect(carriesKey(url)).toBe(true);
        expect(maskUrl(url)).toBe(`https://a.org/{z}/{x}/{y}.png?lang=fr&${name}=•••`);
        expect(checkUrl(url, "https")).toMatchObject({ keyParams: [name] });
    });
});

describe("a name that ends like a key's and is none", () => {
    it.each(["pageToken", "next_page_token", "nextToken", "continuationToken", "sync-token"])(
        "%s places a reader in a list",
        (name) => {
            expect(carriesKey(`https://a.org/items?${name}=abc`)).toBe(false);
        }
    );

    it.each(["tokens", "tokenize", "sort_key", "primary-key", "signatures", "sasanian"])(
        "%s names a value of the data",
        (name) => {
            expect(carriesKey(`https://a.org/items?${name}=abc`)).toBe(false);
        }
    );
});

describe("an identifier drawn at random is not a key", () => {
    it.each([
        "https://data.example.org/api/v1/datasets/2ne0caym1gcwtbpsdtb3u511/lines?size=100",
        "https://data.example.org/fr/datasets/r/2b52bb1f-8676-43f2-b883-f673e7015ed9",
        "https://data.example.org/datasets/5b598be088ee387c0c353714",
        "https://tiles.example.org/{z}/{x}/{y}.png?sha=9f86d081884c7d659a2feaa0c55ad015a3bf4f1b",
    ])("%s", (url) => {
        expect(carriesKey(url)).toBe(false);
    });

    it("no address of the shipped profiles, nor of the sources guide, is taken for one", () => {
        const profiles = new URL("../../../../../profiles/", import.meta.url);
        const guide = new URL("../../../../mcp/guide/", import.meta.url);
        const texts = [profiles, guide].flatMap((dir) =>
            readdirSync(dir, { recursive: true, encoding: "utf8" })
                // Data files hold features, not addresses of sources.
                .filter((f) => /\.(json|md)$/.test(f) && !/(^|[/\\])data[/\\]/.test(f))
                .map((f) => readFileSync(new URL(f.replaceAll("\\", "/"), dir), "utf8"))
        );
        const found = new Set(texts.flatMap((t) => t.match(/https?:\/\/[^\s"'`<>\\)|]+/g) ?? []));
        expect(found.size).toBeGreaterThan(150);
        expect([...found].filter(carriesKey)).toEqual([]);
    });
});
