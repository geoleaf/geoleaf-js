/**
 * No tool writes into a profile, nor reads, an address of the machine or of the local network.
 *
 * The table is derived from the registry: every string argument of every tool that may hold an
 * address — recognised by the length the schemas give an address — is driven with each local
 * address below. A tool that writes must refuse it by an address code, before anything else, and
 * leave no trace of it under the root; no tool may open a connection for it. A new tool, or a new
 * address argument, enters the table by itself, and fails until a call is written for it here.
 */

import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import type { Fetcher, ToolDef } from "../tool.js";
import { ALL_TOOLS } from "../tools/registry.js";
import { contextOn, insideFetcher, tempRoot, writeEmptyProfile } from "./helpers.js";

/** The length the schemas give an address: what makes a string argument one. */
const ADDRESS_LENGTH = 2048;

/** A JSON Schema node, as zod writes it. */
type Node = {
    type?: string;
    maxLength?: number;
    const?: unknown;
    properties?: Record<string, Node>;
    oneOf?: Node[];
    anyOf?: Node[];
    items?: Node;
};

/** The address arguments of a schema, as `a.b` paths; a list is `a[]`, a union's variant `a(kind)`. */
function addressPaths(node: Node, path = ""): string[] {
    if (node.type === "string") return node.maxLength === ADDRESS_LENGTH ? [path] : [];
    const out: string[] = [];
    for (const variant of [...(node.oneOf ?? []), ...(node.anyOf ?? [])]) {
        const { kind: byKind, op } = variant.properties ?? {};
        const kind = byKind?.const ?? op?.const;
        out.push(...addressPaths(variant, typeof kind === "string" ? `${path}(${kind})` : path));
    }
    if (node.items !== undefined) out.push(...addressPaths(node.items, `${path}[]`));
    for (const [key, child] of Object.entries(node.properties ?? {})) {
        out.push(...addressPaths(child, path === "" ? key : `${path}.${key}`));
    }
    return out;
}

/** Every `tool:path` of the registry that holds an address. */
const TABLE: ReadonlyArray<readonly [tool: ToolDef, path: string]> = ALL_TOOLS.flatMap((tool) =>
    addressPaths(z.toJSONSchema(tool.input) as Node).map((path) => [tool, path] as const)
);

const CREDIT = { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" };
const BASEMAP = { profile: "p", label: "Fond", attribution: "© Someone" };

/** A call that is valid but for its address, for each row of the table. */
const CALLS: Readonly<Record<string, (address: string) => object>> = {
    "inspect_source:url": (url) => ({ url }),
    "prepare_data:url": (url) => ({ url, output: "out.csv", steps: [] }),
    "prepare_data:more[]": (url) => ({ url, more: [url], output: "out.csv", steps: [] }),
    "prepare_data:steps[](join).url": (url) => ({
        url,
        output: "out.csv",
        steps: [{ op: "join", url, on: { left: "a", right: "a" } }],
    }),
    "add_layer:source(geojson).url": (url) => layer({ kind: "geojson", url }),
    "add_layer:source(geojsonService).url": (url) => layer({ kind: "geojsonService", url }),
    "add_layer:source(flatgeobuf).url": (url) => layer({ kind: "flatgeobuf", url }),
    "add_layer:source(vectorTiles).tilesUrl": (tilesUrl) =>
        layer({ kind: "vectorTiles", tilesUrl, layerName: "roads" }),
    "add_layer:source(rasterTiles).url": (url) => layer({ kind: "rasterTiles", url }),
    "add_layer:source(wms).url": (url) => layer({ kind: "wms", url, layers: "a" }),
    "add_join:table(linked).url": (url) => ({
        profile: "p",
        layer: "l",
        table: { kind: "linked", url, format: "csv" },
        on: { feature: "code", table: "code" },
        fields: { n: { column: "n", type: "number" } },
        ...CREDIT,
    }),
    "set_basemap:source(xyz).url": (url) => ({ ...BASEMAP, source: { kind: "xyz", url } }),
    "set_basemap:source(style).url": (url) => ({ ...BASEMAP, source: { kind: "style", url } }),
    "set_basemap:source(pmtiles).url": (url) => ({ ...BASEMAP, source: { kind: "pmtiles", url } }),
    "set_basemap:source(wms).url": (url) => ({
        ...BASEMAP,
        source: { kind: "wms", url, layers: "a" },
    }),
    "set_basemap:source(wmts).url": (url) => ({
        ...BASEMAP,
        source: { kind: "wmts", url, layer: "a", tileMatrixSet: "PM" },
    }),
    "set_itinerary:endpoint": (endpoint) => ({ profile: "p", endpoint }),
    "set_circuits:dem.url": (url) => ({
        profile: "p",
        layer: "l",
        title: "name",
        dem: { url, attribution: "© Someone" },
    }),
    "diagnose_boot:instanceUrl": (instanceUrl) => ({ profile: "p", instanceUrl }),
};

function layer(source: object): object {
    return { profile: "p", layer: "l", label: "L", ...CREDIT, source };
}

/** Addresses of the machine and of the local network, each with the host a trace would show. */
const LOCAL: ReadonlyArray<readonly [address: string, trace: string]> = [
    ["https://localhost:8443/t/{z}/{x}/{y}.png", "localhost"],
    ["https://localhost./t/{z}/{x}/{y}.png", "localhost"],
    ["https://foo.localhost/t/{z}/{x}/{y}.png", "foo.localhost"],
    ["https://intranet/t/{z}/{x}/{y}.png", "intranet"],
    ["https://routeur.local/t/{z}/{x}/{y}.png", "routeur.local"],
    ["https://service.internal/t/{z}/{x}/{y}.png", "service.internal"],
    ["https://printer.lan/t/{z}/{x}/{y}.png", "printer.lan"],
    ["https://router.home/t/{z}/{x}/{y}.png", "router.home"],
    ["https://nas.fritz.box/t/{z}/{x}/{y}.png", "fritz.box"],
    ["https://192.168.1.10:8443/t/{z}/{x}/{y}.png", "192.168.1.10"],
    ["https://192.168.1.{z}:8443/{x}/{y}.png", "192.168.1."],
    ["https://10.0.0.1/t/{z}/{x}/{y}.png", "10.0.0.1"],
    ["https://[::1]/t/{z}/{x}/{y}.png", "::1"],
    ["https://{s}.127.0.0.1.nip.io/t/{z}/{x}/{y}.png", "nip.io"],
    ["https://192-168-1-10.sslip.io/t/{z}/{x}/{y}.png", "sslip.io"],
    ["https://localhost../t/{z}/{x}/{y}.png", "localhost"],
    ["https://7f000001.nip.io/t/{z}/{x}/{y}.png", "nip.io"],
    ["https://0--1.sslip.io./t/{z}/{x}/{y}.png", "sslip.io"],
    ["https://fd00--1.sslip.io/t/{z}/{x}/{y}.png", "sslip.io"],
    ["https://tiles.localtest.me/t/{z}/{x}/{y}.png", "localtest.me"],
    ["https://app.local.test/t/{z}/{x}/{y}.png", "local.test"],
    ["http://127.0.0.1:8080/t/{z}/{x}/{y}.png", "127.0.0.1"],
];

/** The refusals that name the address as the cause. */
const ADDRESS_CODES = new Set(["address", "private-address", "dns", "port"]);

/** Every file under a folder, as text. */
async function texts(dir: string): Promise<string[]> {
    const out: string[] = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...(await texts(full)));
        else out.push(await readFile(full, "utf8"));
    }
    return out;
}

let root: string;
let cleanup: () => Promise<void>;
let connected: string[];
let fetch: Fetcher;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    await writeEmptyProfile(root, "p");
    connected = [];
    fetch = insideFetcher(connected);
});
afterEach(() => cleanup());

describe("the table of the tools and the local addresses", () => {
    it("holds every address argument of the registry, each with a call written for it", () => {
        const rows = TABLE.map(([tool, path]) => `${tool.name}:${path}`);
        expect(rows.sort()).toEqual(Object.keys(CALLS).sort());
        // The tools that write an address are in it: a schema that stops marking its address
        // by its length would leave the table without a word.
        for (const name of ["add_layer", "add_join", "set_basemap", "set_itinerary"])
            expect(rows.some((row) => row.startsWith(`${name}:`))).toBe(true);
    });

    it("names as an address every argument called url or endpoint", () => {
        const named = (node: Node, key = ""): string[] => [
            ...(node.type === "string" && /url$|endpoint$/i.test(key) ? [key] : []),
            ...[...(node.oneOf ?? []), ...(node.anyOf ?? [])].flatMap((v) => named(v, key)),
            ...(node.items === undefined ? [] : named(node.items, key)),
            ...Object.entries(node.properties ?? {}).flatMap(([k, child]) => named(child, k)),
        ];
        for (const tool of ALL_TOOLS) {
            const schema = z.toJSONSchema(tool.input) as Node;
            const marked = addressPaths(schema).map((path) => path.split(".").at(-1));
            for (const key of named(schema)) expect(marked, `${tool.name}.${key}`).toContain(key);
        }
    });

    it.each(TABLE.map(([tool, path]) => [`${tool.name}:${path}`, tool] as const))(
        "%s takes no local address",
        async (row, tool) => {
            const call = CALLS[row];
            if (call === undefined) throw new Error(`no call written for ${row}`);
            for (const [address, trace] of LOCAL) {
                const parsed = tool.input.safeParse(call(address));
                // A schema that refuses the address outright has answered.
                if (!parsed.success) continue;
                const outcome = await tool.run(parsed.data as never, contextOn(root, fetch));
                const where = `${row} ← ${address}`;
                expect(connected, where).toEqual([]);
                if (tool.readOnly) continue;
                expect(outcome.ok, where).toBe(false);
                expect(ADDRESS_CODES.has(outcome.ok ? "" : outcome.code), where).toBe(true);
                expect(
                    (await texts(root)).some((text) => text.includes(trace)),
                    where
                ).toBe(false);
            }
        }
    );
});
