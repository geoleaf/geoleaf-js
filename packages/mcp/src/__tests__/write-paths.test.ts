import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { coverage, tableKeys } from "../data/coverage.js";
import { allowsEmbedding, creditOf } from "../export/licences.js";
import { FetchRefused } from "../net/guarded-fetch.js";
import { addJoin, addJoinTool } from "../tools/add-join.js";
import { addLayerTo } from "../tools/add-layer.js";
import { setStyle, setStyleTool } from "../tools/set-style.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";

const AREAS = JSON.stringify({
    type: "FeatureCollection",
    features: ["01", "02", "03"].map((code, i) => ({
        type: "Feature",
        properties: { code, pop: 100 * (i + 1) },
        geometry: { type: "Point", coordinates: [-52.6 - i / 10, 5.1] },
    })),
});
const CREDIT = { licence: "Licence Ouverte 2.0", attribution: "© Insee" };
const GEO_URL = "https://data.example.org/areas.geojson";
const CSV_URL = "https://data.example.org/rates.csv";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

async function embeddedAreas(): Promise<void> {
    await mkdir(join(root, "_prepared"), { recursive: true });
    await writeFile(join(root, "_prepared", "areas.geojson"), AREAS);
    const out = await addLayerTo(root, {
        profile: "p",
        layer: "areas",
        label: "Areas",
        ...CREDIT,
        source: { kind: "prepared", file: "areas.geojson" },
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
}

async function linkedAreas(): Promise<void> {
    const out = await addLayerTo(root, {
        profile: "p",
        layer: "areas",
        label: "Areas",
        ...CREDIT,
        source: { kind: "geojson", url: GEO_URL },
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
}

describe("credits and licences", () => {
    it("reads a credit only when both keys are there", () => {
        const both = { licence: "ODbL-1.0", attribution: "© OSM" };
        expect(creditOf(both)).toEqual(both);
        expect(creditOf({ licence: " ODbL-1.0 ", attribution: " © OSM " })).toEqual(both);
        expect(creditOf({ licence: "ODbL-1.0" })).toBeNull();
        expect(creditOf({ attribution: "© OSM" })).toBeNull();
        expect(creditOf({ licence: "  ", attribution: "© OSM" })).toBeNull();
        // The former compact form is no credit: the map would show it as a licence alone.
        expect(creditOf({ licence: "ODbL-1.0 — © OSM" })).toBeNull();
        expect(creditOf("ODbL-1.0 — © OSM")).toBeNull();
        expect(creditOf(null)).toBeNull();
    });

    it("reads an image's own credit first, as the map does", () => {
        const data = { licence: "CC-BY-4.0", attribution: "© A", raster: { attribution: "© B" } };
        expect(creditOf(data)).toEqual({ licence: "CC-BY-4.0", attribution: "© B" });
        expect(creditOf({ licence: "CC-BY-4.0", raster: { attribution: "© B" } })).toEqual({
            licence: "CC-BY-4.0",
            attribution: "© B",
        });
    });

    it("lets open licences be copied, and keeps NC, ND and unknown ones linked", () => {
        for (const ok of ["ODbL-1.0", "Licence Ouverte 2.0", "CC-BY-4.0", "CC0-1.0", "etalab-2.0"])
            expect(allowsEmbedding(ok), ok).toBe(true);
        for (const no of ["CC-BY-NC-4.0", "CC-BY-ND-4.0", "CC BY-NC-SA 4.0", "All rights reserved"])
            expect(allowsEmbedding(no), no).toBe(false);
    });

    it("knows a licence by its whole name: words added to an open licence make another one", () => {
        for (const no of [
            "CC BY NonCommercial 4.0",
            "CC-BY-NoDerivatives",
            // The spellings that passed a list of prefixes and of forbidden words.
            "CC-BY Non-Commercial 4.0",
            "CC BY No Derivatives 4.0",
            "ODbL all rights reserved, proprietary",
            "MIT-style, redistribution forbidden",
            // A name the list does not hold whole asks the user, even when it is likely open.
            "CC BY France",
        ])
            expect(allowsEmbedding(no), no).toBe(false);
        for (const ok of ["CC BY 4.0", "cc-by-sa-4.0", "ODbL", "OGL-UK-3.0", "Etalab 2.0"])
            expect(allowsEmbedding(ok), ok).toBe(true);
    });

    it("knows the licence identifiers data.gouv.fr gives, and never an unspecified one", () => {
        for (const ok of ["fr-lo", "lov2", "odc-odbl", "odc-pddl", "cc-zero", "cc-by", "cc-by-sa"])
            expect(allowsEmbedding(ok), ok).toBe(true);
        for (const no of ["notspecified", "other-closed", "fr-lov", ""])
            expect(allowsEmbedding(no), no).toBe(false);
    });

    it("allows a layer and its joined table together only when each licence allows", () => {
        expect(allowsEmbedding("Licence Ouverte 2.0 + ODbL-1.0")).toBe(true);
        expect(allowsEmbedding("Licence Ouverte 2.0 + CC-BY-NC-4.0")).toBe(false);
        expect(allowsEmbedding("ODbL-1.0 + Non spécifiée")).toBe(false);
        expect(allowsEmbedding(" + ")).toBe(false);
    });
});

describe("join coverage", () => {
    it("says what it could not measure", () => {
        expect(coverage(null, new Set(["01"]))).toMatchObject({ measured: false });
        expect(coverage(new Set(["01"]), null)).toMatchObject({ measured: false });
    });

    it("reads a linked CSV table, and gives up on a JSON one or a failed read", async () => {
        const fetch = fakeFetcher({ [CSV_URL]: { body: "code;rate\n01;1,5\n04;2\n" } });
        const linked = { url: CSV_URL, format: "csv", delimiter: ";" } as const;
        expect(await tableKeys(linked, "code", fetch)).toEqual(new Set(["01", "04"]));
        expect(await tableKeys({ ...linked, format: "json" }, "code", fetch)).toBeNull();
        const failing = fakeFetcher({ [CSV_URL]: { status: 404, body: "" } });
        expect(await tableKeys(linked, "code", failing)).toBeNull();
    });
});

describe("add_join", () => {
    it("joins a linked table to linked features and reports both sides", async () => {
        await linkedAreas();
        const fetch = fakeFetcher({
            [GEO_URL]: { body: AREAS },
            [CSV_URL]: { body: "code;rate\n01;1,5\n04;2\n" },
        });
        const out = await addJoin(
            root,
            {
                profile: "p",
                layer: "areas",
                table: { kind: "linked", url: CSV_URL, format: "csv", delimiter: ";" },
                licence: "Licence Ouverte 2.0",
                attribution: "Insee",
                on: { feature: "code", table: "code" },
                fields: { rate: { column: "rate", type: "number" } },
            },
            fetch
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                coverage: { measured: true, featureCodes: 3, matched: 1, tableCodesUnused: 1 },
            },
        });
        const config = JSON.parse(
            await readFile(join(root, "p/layers/areas/areas_config.json"), "utf8")
        );
        expect(config.join.table).toMatchObject({ url: CSV_URL, format: "csv", delimiter: ";" });
    });

    it("refuses a field under a name every object inherits", () => {
        const input = (name: string) => ({
            profile: "p",
            layer: "areas",
            table: { kind: "linked", url: CSV_URL, format: "csv" },
            licence: "Licence Ouverte 2.0",
            attribution: "Insee",
            on: { feature: "code", table: "code" },
            fields: { [name]: { column: "rate", type: "number" } },
        });
        const schema = addJoinTool.input;
        expect(schema.safeParse(input("rate")).success).toBe(true);
        for (const name of ["constructor", "toString", "hasOwnProperty", "valueOf"])
            expect(schema.safeParse(input(name)).success, name).toBe(false);
    });

    it("refuses an unknown layer, a prepared table that is not a CSV, and a private address", async () => {
        await embeddedAreas();
        const base = {
            profile: "p",
            on: { feature: "code", table: "code" },
            fields: { rate: { column: "rate", type: "number" as const } },
            licence: "Licence Ouverte 2.0",
            attribution: "Insee",
        };
        const prepared = {
            kind: "prepared" as const,
            file: "areas.geojson",
            profilesBase: "profiles",
        };
        expect(
            await addJoin(root, { ...base, layer: "nope", table: prepared }, fakeFetcher({}))
        ).toMatchObject({
            ok: false,
            code: "no-layer",
        });
        expect(
            await addJoin(root, { ...base, layer: "areas", table: prepared }, fakeFetcher({}))
        ).toMatchObject({
            ok: false,
            code: "not-csv",
        });
        const internal = {
            kind: "linked" as const,
            url: "https://127.0.0.1/t.csv",
            format: "csv" as const,
        };
        expect(
            await addJoin(root, { ...base, layer: "areas", table: internal }, fakeFetcher({}))
        ).toMatchObject({
            ok: false,
        });
    });
});

describe("set_style, other modes", () => {
    it("writes graduated classes, then proportional symbols over them", async () => {
        await embeddedAreas();
        const graduated = await setStyle(contextOn(root), {
            profile: "p",
            layer: "areas",
            style: {
                mode: "graduated",
                field: "pop",
                method: "quantile",
                count: 3,
                colors: ["#fee5d9", "#fb6a4a", "#cb181d"],
            },
        });
        expect(graduated, JSON.stringify(graduated)).toMatchObject({ ok: true });
        // As a client sends it: the schema gives the floor its default.
        const proportional = await setStyle(
            contextOn(root),
            setStyleTool.input.parse({
                profile: "p",
                layer: "areas",
                style: { mode: "proportional", field: "pop", maxRadius: 30 },
                legend: "Population (inhabitants)",
            })
        );
        expect(proportional, JSON.stringify(proportional)).toMatchObject({ ok: true });
        const style = JSON.parse(
            await readFile(join(root, "p/layers/areas/styles/default.json"), "utf8")
        );
        expect(style.classes).toMatchObject({ field: "pop", method: "quantile", count: 3 });
        expect(style.proportional).toMatchObject({ field: "pop", maxRadius: 30, minRadius: 2 });
        const exact = setStyleTool.input.parse({
            profile: "p",
            layer: "areas",
            style: { mode: "proportional", field: "pop", maxRadius: 30, minRadius: 0 },
        });
        expect(exact.style).toMatchObject({ minRadius: 0 });
        expect(style.legend).toEqual({ label: "Population (inhabitants)" });
    });

    it("refuses categories it cannot read from linked data, and takes them when given", async () => {
        await linkedAreas();
        const unknown = await setStyle(contextOn(root), {
            profile: "p",
            layer: "areas",
            style: { mode: "categorized", field: "code" },
        });
        expect(unknown).toMatchObject({ ok: false, code: "no-values" });
        const given = await setStyle(contextOn(root), {
            profile: "p",
            layer: "areas",
            style: { mode: "categorized", field: "code", values: ["01", "02"] },
        });
        expect(given, JSON.stringify(given)).toMatchObject({ ok: true });
    });

    it("refuses a profile that does not exist", async () => {
        const out = await setStyle(contextOn(root), {
            profile: "nowhere",
            layer: "areas",
            style: { mode: "simple", fillColor: "#000000" },
        });
        expect(out).toMatchObject({ ok: false });
    });
});

describe("join coverage of a source that cannot be read", () => {
    it("leaves the side unknown when the source does not answer", async () => {
        const refusing = async (): Promise<never> => {
            throw new FetchRefused("network", "could not be read");
        };
        const linked = {
            url: "https://data.example.org/t.csv",
            format: "csv" as const,
            delimiter: null,
        };
        await expect(tableKeys(linked, "code", refusing)).resolves.toBeNull();
    });

    it("leaves the side unknown when the table does not parse", async () => {
        // No header: the reader refuses it, and the measure says it does not know.
        const bytes = new TextEncoder().encode("");
        await expect(tableKeys(bytes, "code", fakeFetcher({}))).resolves.toBeNull();
    });
});
