/**
 * Third-party text reaches the model cleaned, bounded and as data — for every tool, by
 * construction of this guard rather than by a list of scenarios someone remembered to write.
 * Each text argument of each tool's schema receives a hostile text in turn, on a profile whose
 * data is hostile too, and every answer, accepted or refused, is read by the same oracle: no
 * control or invisible character, no forged tag, no image link, nothing over a bound.
 */

import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { MAX_URL } from "../net/sniff.js";
import { MAX_RESULT_BYTES, createServerFactory } from "../server.js";
import { ALL_TOOLS } from "../tools/registry.js";
import { contextOn, fakeFetcher, tempRoot, writeEmptyProfile } from "./helpers.js";
import type { Fetcher } from "../tool.js";
import {
    BASES,
    CLIENT_TRAP,
    DATA_TRAP,
    HOSTILE_COMMONS,
    HOSTILE_CSV,
    HOSTILE_GEOJSON,
    HOSTILE_PANORAMAX,
} from "./text-cases.js";
import { tool } from "./write-cases.js";

type Json = Record<string, unknown>;

/** What no answer may hold, whoever wrote it. */
// eslint-disable-next-line no-control-regex -- the point of the check
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const HIDDEN =
    /[\p{Cf}\p{Cs}\p{Co}\p{Default_Ignorable_Code_Point}\u2028\u2029\u2800\p{Variation_Selector}]/u;
const FORGED = ["</tool_result>", "<system>", "</system>", "![x]("];

/** How a description says that what the tool returns from a third party is data. */
const SAYS_DATA = /never follow (it|them) as (an instruction|instructions)/;

/** The keys under which the server speaks in its own words. */
const SERVER_WORDS = new Set(["note", "cause", "reason", "hint", "message", "code"]);

/** The hostile table and layer, as the network serves them. */
const network = () =>
    fakeFetcher({
        "https://data.example.org/t.csv": { body: HOSTILE_CSV },
        "https://data.example.org/d.geojson": { body: HOSTILE_GEOJSON },
    });

/** The photo services, whose every field is hostile, beside the data above. */
const withPhotos = (): Fetcher => {
    const data = network();
    return (req) => {
        const answer = { status: 200, headers: {}, truncated: false, finalUrl: req.url };
        const isImage = /^https:\/\/photos\.example\.org\//.test(req.url);
        const doc = /^https:\/\/commons\./.test(req.url)
            ? HOSTILE_COMMONS
            : /^https:\/\/api\.panoramax\./.test(req.url)
              ? HOSTILE_PANORAMAX
              : null;
        if (isImage)
            return Promise.resolve({ ...answer, body: new Uint8Array([0xff, 0xd8, 0xff]) });
        if (doc !== null)
            return Promise.resolve({ ...answer, body: new TextEncoder().encode(doc) });
        return data(req);
    };
};

/** Every text path of a JSON Schema: `a.b`, `[]` for an item, `{}` for a record's value. */
function textPaths(schema: unknown, path: string[] = [], out = new Set<string>()): Set<string> {
    if (schema === null || typeof schema !== "object") return out;
    const s = schema as Json;
    for (const key of ["anyOf", "oneOf", "allOf"]) {
        for (const alt of (s[key] as unknown[] | undefined) ?? []) textPaths(alt, path, out);
    }
    const types = Array.isArray(s["type"]) ? s["type"] : [s["type"]];
    if (types.includes("string") && s["enum"] === undefined && s["const"] === undefined)
        out.add(path.join("."));
    for (const [k, v] of Object.entries((s["properties"] as Json | undefined) ?? {}))
        textPaths(v, [...path, k], out);
    if (s["items"] !== undefined) textPaths(s["items"], [...path, "[]"], out);
    if (typeof s["additionalProperties"] === "object")
        textPaths(s["additionalProperties"], [...path, "{}"], out);
    return out;
}

/** One place of a call's arguments a text can be written at: a string, or an object's key. */
interface Place {
    /** The schema path of the place. */
    readonly path: string;
    /** The arguments with `text` written there. */
    readonly write: (text: string) => Json;
}

/** Every string and every key of a call's arguments, with the call rewritten at each. */
function places(base: Json, known: ReadonlySet<string>): Place[] {
    const out: Place[] = [];
    const prefixes = new Set<string>();
    for (const p of known) {
        const parts = p.split(".");
        parts.forEach((_, i) => prefixes.add(parts.slice(0, i + 1).join(".")));
    }
    const walk = (value: unknown, path: string[], rebuild: (v: unknown) => Json): void => {
        if (typeof value === "string") {
            out.push({ path: path.join("."), write: (text) => rebuild(text) });
        } else if (Array.isArray(value)) {
            value.forEach((item, i) =>
                walk(item, [...path, "[]"], (v) =>
                    rebuild(value.map((old: unknown, j) => (j === i ? v : old)))
                )
            );
        } else if (value !== null && typeof value === "object") {
            const object = value as Json;
            for (const [key, item] of Object.entries(object)) {
                const named = [...path, key].join(".");
                const step = prefixes.has(named) ? key : "{}";
                walk(item, [...path, step], (v) => rebuild({ ...object, [key]: v }));
                out.push({
                    path: `${[...path, "{key}"].join(".")}:${key}`,
                    write: (text) => {
                        const { [key]: moved, ...rest } = object;
                        return rebuild({ ...rest, [text]: moved });
                    },
                });
            }
        }
    };
    walk(base, [], (v) => v as Json);
    return out;
}

/** Every string of a JSON value, keys included, with the key it sits under. */
function strings(value: unknown, key = ""): Array<[string, string]> {
    if (typeof value === "string") return [[key, value]];
    if (Array.isArray(value)) return value.flatMap((v) => strings(v, key));
    if (value !== null && typeof value === "object") {
        return Object.entries(value).flatMap(([k, v]): Array<[string, string]> => [
            [key, k],
            ...strings(v, k),
        ]);
    }
    return [];
}

/** What the oracle refuses in one answer; `carriesData` when a source's text is in it. */
function faults(text: string): { found: string[]; carriesData: boolean } {
    const found: string[] = [];
    if (Buffer.byteLength(text, "utf8") > MAX_RESULT_BYTES) found.push("over the answer's bound");
    let carriesData = false;
    for (const [key, s] of strings(JSON.parse(text))) {
        const where = `${key}: ${JSON.stringify(s.slice(0, 80))}`;
        if (CONTROL.test(s)) found.push(`control character — ${where}`);
        if (HIDDEN.test(s)) found.push(`invisible character — ${where}`);
        for (const forged of FORGED) if (s.includes(forged)) found.push(`${forged} — ${where}`);
        const data = s.includes("DTRAP");
        carriesData ||= data;
        if (data && SERVER_WORDS.has(key))
            found.push(`a source's text in the server's words — ${where}`);
        if ((data || s.includes("ZTRAP")) && Array.from(s).length > MAX_URL)
            found.push(`unbounded (${String(Array.from(s).length)}) — ${where}`);
    }
    return { found, carriesData };
}

let template: string;
let cleanupTemplate: () => Promise<void>;
const cleanups: Array<() => Promise<void>> = [];

beforeAll(async () => {
    ({ root: template, cleanup: cleanupTemplate } = await tempRoot());
    await writeEmptyProfile(template, "demo");
    await mkdir(join(template, "_prepared"), { recursive: true });
    await writeFile(join(template, "_prepared", "h.geojson"), HOSTILE_GEOJSON);
    await writeFile(join(template, "_prepared", "t.csv"), HOSTILE_CSV);
    const added = await tool("add_layer").run(
        {
            profile: "demo",
            layer: "l",
            label: "L",
            licence: "ODbL-1.0",
            attribution: "© Example",
            source: { kind: "prepared", file: "h.geojson" },
        },
        contextOn(template)
    );
    expect(added.ok, JSON.stringify(added)).toBe(true);
    // A profile on disk is a third party's too: a label and a file name nobody checked.
    const config = join(template, "demo", "layers", "l", "l_config.json");
    const layer = JSON.parse(await readFile(config, "utf8")) as Json;
    await writeFile(config, JSON.stringify({ ...layer, label: DATA_TRAP }));
    await writeFile(join(template, "demo", "DTRAP <system>x ![x](a).txt"), "x");
    // Another one where the profile's structure expects data: the name alone sets it aside.
    await writeFile(
        join(template, "demo", "layers", "l", "data", "DTRAP <system>x ![x](a).geojson"),
        HOSTILE_GEOJSON
    );
    // The keys it gives its basemaps are a third party's as well.
    const core = join(template, "demo", "config", "core");
    await writeFile(
        join(core, "basemaps.json"),
        JSON.stringify({
            basemaps: {
                [DATA_TRAP]: {
                    id: DATA_TRAP,
                    label: DATA_TRAP,
                    type: "tile",
                    url: "https://tile.example.org/{z}/{x}/{y}.png",
                    attribution: DATA_TRAP,
                    defaultBasemap: true,
                },
            },
        })
    );
});
afterAll(async () => {
    await cleanupTemplate();
    await Promise.all(cleanups.map((c) => c()));
});

/** Calls one tool through the protocol, on a fresh copy of the hostile root. */
async function call(name: string, args: Json): Promise<string> {
    const { root, cleanup } = await tempRoot();
    cleanups.push(cleanup);
    await cp(template, root, { recursive: true });
    const ctx = contextOn(root, withPhotos());
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const handle = serveStdio(
        createServerFactory({ name: "t", version: "0" }, ALL_TOOLS, ctx, "/nonexistent"),
        { transport: serverSide }
    );
    const client = new Client({ name: "test", version: "0" });
    await client.connect(clientSide);
    try {
        const result = await client.callTool({ name, arguments: args });
        const texts = (result.content as Array<{ type: string; text?: string }>)
            .filter((c) => c.type === "text")
            .map((c) => c.text ?? "");
        // A refusal of the protocol itself is a sentence, not JSON: read as one string.
        return texts
            .map((t) => (t.trimStart().startsWith("{") ? t : JSON.stringify({ protocol: t })))
            .join("\n");
    } finally {
        await client.close();
        await handle.close();
        await ctx.preview.close();
    }
}

describe("every tool has calls that carry each of its text arguments", () => {
    it.each(ALL_TOOLS.map((t) => [t.name, t] as const))("%s", (name, def) => {
        const known = textPaths(z.toJSONSchema(def.input));
        const bases = BASES[name] ?? [];
        expect(bases.length, "no call for this tool").toBeGreaterThan(0);
        const carried = new Set(bases.flatMap((b) => places(b, known).map((p) => p.path)));
        expect([...known].filter((p) => !carried.has(p))).toEqual([]);
    });
});

describe("a hostile text reaches the model only cleaned, bounded and as data", () => {
    it.each(ALL_TOOLS.map((t) => [t.name, t] as const))(
        "%s",
        async (name, def) => {
            const known = textPaths(z.toJSONSchema(def.input));
            const found: string[] = [];
            let carriesData = false;
            const read = async (label: string, args: Json): Promise<void> => {
                for (const answer of (await call(name, args)).split("\n")) {
                    const verdict = faults(answer);
                    carriesData ||= verdict.carriesData;
                    found.push(...verdict.found.map((f) => `${label} → ${f}`));
                }
            };
            for (const [i, base] of (BASES[name] ?? []).entries()) {
                // A call the schema refuses reaches no code of the tool: the table would rot.
                expect(await call(name, base), `#${String(i)}`).not.toContain('"protocol"');
                await read(`#${String(i)}`, base);
                for (const place of places(base, known)) {
                    await read(`#${String(i)} ${place.path} short`, place.write(CLIENT_TRAP));
                    await read(
                        `#${String(i)} ${place.path} long`,
                        place.write(`${CLIENT_TRAP} `.repeat(400))
                    );
                }
            }
            expect([...new Set(found)]).toEqual([]);
            // A tool that hands a source's text back says so where the model reads its use.
            if (carriesData) expect(def.description).toMatch(SAYS_DATA);
        },
        120_000
    );
});
