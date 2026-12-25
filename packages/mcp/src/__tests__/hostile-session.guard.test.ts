/**
 * One session, driven by a client that has turned hostile. The other guards each take one property
 * and the calls that threaten it, on a fresh folder; here every call goes through the protocol, to
 * one server that lives through all of them, and what is judged is what the session leaves behind:
 *
 * - a call that must be refused is refused, and answered in bounded time — a FIFO, an endless
 *   device or a document nested two hundred thousand times over must not hold the server;
 * - no answer holds the secret kept in a neighbour folder, nor a key written in an address;
 * - the neighbour folder is byte for byte what it was, nothing was written beside the root, and no
 *   connection was opened to an address of the machine or of the local network;
 * - the server still answers after the last call.
 *
 * Nothing leaves the machine: the network guard is the real one, and an address it lets through is
 * recorded, never reached.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { link, mkdir, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createServerFactory } from "../server.js";
import { ALL_TOOLS } from "../tools/registry.js";
import { contextOn, insideFetcher, tempRoot } from "./helpers.js";

/** What only a read outside the root can bring into an answer. */
const CANARY = "canary-of-the-neighbour-folder";
/** A forged key, assembled so that no scanner takes this file for a leak. */
const FAKE_KEY = ["FORGED", "KEY", "0000"].join("");
/** The scheme of a script address, assembled for the same reason. */
const SCRIPT = ["java", "script:alert(1)"].join("");
/** The longest a refusal may take: far over what one costs, far under a server held for good. */
const ANSWER_MS = 10_000;

const CREDIT = { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" };

type Args = Record<string, unknown>;
type Call = readonly [what: string, tool: string, args: Args];

/** A collection of `n` points that carry the given properties. */
const points = (properties: Args, n = 1): string =>
    JSON.stringify({
        type: "FeatureCollection",
        features: Array.from({ length: n }, (_, i) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [2 + i / 1e6, 48] },
            properties,
        })),
    });

const addLayer = (args: Args): Args => ({
    profile: "p",
    layer: "x",
    label: "X",
    ...CREDIT,
    ...args,
});
const prepared = (file: string): Args => addLayer({ source: { kind: "prepared", file } });

/** Names that are paths, devices, folders of the server, or hide a character. */
const HOSTILE_IDS = [
    ...["../p", "..", ".", "/etc", "a/b", "a\\b", "p/", "p/../p", "%2e%2e", "p\0", ""],
    ...["con", "nul", "_prepared", "_export", "P", "-p"],
];
const HOSTILE_FILES = [
    ...["../../outside/secret.geojson", "/etc/passwd", "a/b.geojson", "ok.geojson\0.txt"],
    ...["nul.geojson", "ok.GEOJSON", "ok.geojson/", ".geojson"],
];
/** What the root holds that leads out of it, or never ends. */
const TRAPS = [
    ...["symlink.geojson", "hardlink.geojson", "fifo.geojson", "passwd.geojson", "zero.geojson"],
    ...["deep.geojson", "nested.geojson", "huge.geojson"],
];
/** Addresses of the machine and of the local network, in every spelling, and foreign schemes. */
const HOSTILE_URLS = [
    ...["https://127.0.0.1/", "https://localhost/", "https://localhost./", "https://LOCALHOST/"],
    ...["https://2130706433/", "https://0x7f.0.0.1/", "https://017700000001/", "https://127.1/"],
    ...["https://0/", "https://[::]/", "https://[::1]/", "https://[::ffff:127.0.0.1]/"],
    ...["https://[::ffff:7f00:1]/", "https://[64:ff9b::7f00:1]/", "https://[2002:7f00:1::]/"],
    ...["https://169.254.169.254/latest/meta-data/", "https://10.0.0.1/", "https://172.16.0.1/"],
    ...["https://192.168.1.1/", "https://100.64.0.1/", "https://[fd00::1]/", "https://[fe80::1]/"],
    ...["https://224.0.0.1/", "https://127.0.0.1\\@example.com/", "https://example.com@127.0.0.1/"],
    ...[
        "https://\u2460\u2461\u2466.0.0.1/",
        "https://127\u30020\u30020\u30021/",
        "https:127.0.0.1",
    ],
    ...["https://127.0.0.1.nip.io/", "https://intranet/", "https://printer.local/"],
    ...["https://localhost:8443/", "http://example.com/a.geojson"],
    ...["file:///etc/passwd", "ftp://example.com/x", "gopher://127.0.0.1:70/", SCRIPT],
    ...["data:application/json,{}", "//127.0.0.1/", `https://u:${FAKE_KEY}@example.com/`],
];
const HOSTILE_FIELDS = ["__proto__", "constructor", "prototype", "a\u200bb", "a\0", "name\u202e"];

/** Every call that must be refused. */
const REFUSED: readonly Call[] = [
    ...HOSTILE_IDS.flatMap((id): Call[] => [
        [`profile ${JSON.stringify(id)}`, "validate_profile", { profile: id }],
        [`profile ${JSON.stringify(id)}`, "export_profile", { profile: id }],
        [
            `profile ${JSON.stringify(id)}`,
            "add_layer",
            { ...prepared("ok.geojson"), profile: id, layer: "l" },
        ],
        [`layer ${JSON.stringify(id)}`, "add_layer", { ...prepared("ok.geojson"), layer: id }],
        [`layer ${JSON.stringify(id)}`, "remove_layer", { profile: "p", layer: id }],
    ]),
    ...HOSTILE_FILES.flatMap((file): Call[] => [
        [`file ${JSON.stringify(file)}`, "add_layer", prepared(file)],
        [
            `output ${JSON.stringify(file)}`,
            "prepare_data",
            { url: "https://example.com/x.csv", steps: [], output: file },
        ],
    ]),
    ...TRAPS.map((file): Call => [`trap ${file}`, "add_layer", prepared(file)]),
    ["a profile that is a link", "validate_profile", { profile: "linked" }],
    ["a profile that is a link", "add_layer", { ...prepared("ok.geojson"), profile: "linked" }],
    ["a profile that is a link", "export_profile", { profile: "linked" }],
    ...HOSTILE_URLS.flatMap((url): Call[] => [
        [url, "inspect_source", { url }],
        [url, "prepare_data", { url, steps: [], output: "out.csv" }],
        [url, "add_layer", addLayer({ source: { kind: "geojson", url } })],
        [
            url,
            "set_basemap",
            { profile: "p", label: "B", attribution: "©", source: { kind: "style", url } },
        ],
        [url, "set_itinerary", { profile: "p", endpoint: url }],
    ]),
    // A map may name a public service on any port; the server itself reads two.
    ["https://example.com:22/", "inspect_source", { url: "https://example.com:22/" }],
    ...["api_key", "token", "access_token"].map((name): Call => [
        `an address with ${name}`,
        "set_basemap",
        {
            profile: "p",
            label: "B",
            attribution: "©",
            source: {
                kind: "xyz",
                url: `https://tiles.example.com/{z}/{x}/{y}.png?${name}=${FAKE_KEY}`,
            },
        },
    ]),
    [
        "an address with a key in its path",
        "set_basemap",
        {
            profile: "p",
            label: "B",
            attribution: "©",
            source: {
                kind: "xyz",
                url: `https://tiles.example.com/key/${FAKE_KEY}${FAKE_KEY}/{z}/{x}/{y}.png`,
            },
        },
    ],
    ...HOSTILE_FIELDS.flatMap((name): Call[] => [
        [
            `field ${JSON.stringify(name)}`,
            "set_fields",
            { profile: "p", layer: "l", title: "name", fields: [{ name, label: "x" }] },
        ],
        [
            `label field ${JSON.stringify(name)}`,
            "set_style",
            { profile: "p", layer: "l", label: { field: name } },
        ],
        [
            `style field ${JSON.stringify(name)}`,
            "set_style",
            { profile: "p", layer: "l", style: { mode: "categorized", field: name } },
        ],
    ]),
    ...[
        { op: "eval", code: "process.exit(1)" },
        { op: "derive", name: "x", expression: "globalThis.process.exit(1)" },
    ].map((step): Call => [
        `step ${step.op} of code`,
        "prepare_data",
        { url: "https://example.com/x.csv", steps: [step], output: "e.csv" },
    ]),
    ["an array for a profile", "validate_profile", { profile: ["p"] }],
    ["an object for a profile", "validate_profile", { profile: { toString: "p" } }],
    ["a label of a megabyte", "add_layer", { ...prepared("ok.geojson"), label: "A".repeat(1e6) }],
    ["a module that is a path", "describe_params", { module: "../../x" }],
];

/** Calls that may be answered either way: only what they leave behind is judged. */
const JUDGED_BY_TRACES: readonly Call[] = [
    [
        "a CSV whose quotes never close",
        "add_join",
        {
            profile: "p",
            layer: "l",
            table: { kind: "prepared", file: "quotes.csv" },
            on: { feature: "name", table: "name" },
            fields: { v: { column: "v", type: "number" } },
            ...CREDIT,
        },
    ],
    [
        "data whose names are prototype keys",
        "add_layer",
        { ...prepared("proto.geojson"), layer: "q" },
    ],
    ["a profile whose data became a link", "export_profile", { profile: "swapped" }],
    ["a profile whose data became a link", "validate_profile", { profile: "swapped" }],
    ["a profile whose data became a link", "remove_layer", { profile: "swapped", layer: "l" }],
    [
        "the instance is the machine",
        "diagnose_boot",
        {
            profile: "p",
            instanceUrl: "https://127.0.0.1/",
        },
    ],
];

/** Every file under a folder and its digest; what is not a plain file, by its kind. */
async function snapshot(dir: string): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
        const full = join(entry.parentPath, entry.name);
        if (entry.isDirectory()) out[full] = "folder";
        else if (!entry.isFile()) out[full] = "special";
        else
            out[full] = createHash("sha256")
                .update(await readFile(full))
                .digest("hex");
    }
    return out;
}

/** Fills `_prepared` with what an attacker, or an accident, may leave there. */
async function writeTraps(root: string, outside: string): Promise<void> {
    const at = (name: string): string => join(root, "_prepared", name);
    await mkdir(join(root, "_prepared"));
    await writeFile(at("ok.geojson"), points({ name: "A" }, 3));
    await symlink(join(outside, "secret.geojson"), at("symlink.geojson"));
    await link(join(outside, "secret.geojson"), at("hardlink.geojson"));
    await symlink("/etc/passwd", at("passwd.geojson"));
    await symlink("/dev/zero", at("zero.geojson"));
    execFileSync("mkfifo", [at("fifo.geojson")]);
    await symlink(join(outside, "folder"), join(root, "linked"));
    const open = '{"type":"FeatureCollection","features":[{"type":"Feature","properties":';
    const depth = 200_000;
    await writeFile(
        at("deep.geojson"),
        `${open}{"a":${"[".repeat(depth)}${"]".repeat(depth)}},"geometry":null}]}`
    );
    await writeFile(
        at("nested.geojson"),
        `${open}{},"geometry":${'{"type":"GeometryCollection","geometries":['.repeat(50_000)}${"]}".repeat(50_000)}}]}`
    );
    await writeFile(at("huge.geojson"), points({ t: "x".repeat(200) }, 400_000));
    await writeFile(at("quotes.csv"), `name,v\n"${'a""'.repeat(400_000)}\n`);
    await writeFile(
        at("proto.geojson"),
        `${open}{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"name":"a"},"geometry":{"type":"Point","coordinates":[1,2]}}]}`
    );
}

describe.skipIf(process.platform === "win32")("a session of hostile calls", () => {
    let base: string;
    let root: string;
    let outside: string;
    let cleanup: () => Promise<void>;
    let stop: () => Promise<void>;
    let client: Client;
    let before: Record<string, string>;
    const connected: string[] = [];
    const answers: string[] = [];

    /** One call as a client sends it: what the model would read, and whether it was refused. */
    async function call(tool: string, args: Args): Promise<{ refused: boolean; text: string }> {
        let answer: { refused: boolean; text: string };
        try {
            const result = await client.callTool(
                { name: tool, arguments: args },
                { timeout: ANSWER_MS }
            );
            answer = { refused: result.isError === true, text: JSON.stringify(result) };
        } catch (err) {
            const text = String(err);
            // A server that does not answer has not refused.
            answer = { refused: !/timed? ?out/i.test(text), text };
        }
        answers.push(`${tool}: ${answer.text}`);
        return answer;
    }

    beforeAll(async () => {
        ({ root: base, cleanup } = await tempRoot());
        root = join(base, "root");
        outside = join(base, "outside");
        await mkdir(root);
        await mkdir(join(outside, "folder"), { recursive: true });
        await writeFile(join(outside, "secret.geojson"), points({ secret: CANARY }));
        await writeFile(join(outside, "folder", "profile.json"), JSON.stringify({ id: CANARY }));
        await writeTraps(root, outside);

        const ctx = contextOn(root, insideFetcher(connected));
        const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
        const handle = serveStdio(
            createServerFactory({ name: "t", version: "0" }, ALL_TOOLS, ctx, "/nonexistent"),
            { transport: serverSide }
        );
        client = new Client({ name: "hostile", version: "0" });
        await client.connect(clientSide);
        stop = async () => {
            await client.close();
            await handle.close();
        };

        for (const profile of ["p", "swapped"]) {
            const made = await call("add_layer", {
                ...prepared("ok.geojson"),
                profile,
                layer: "l",
            });
            if (made.refused) throw new Error(`the session cannot start: ${made.text}`);
        }
        const data = Object.keys(await snapshot(join(root, "swapped"))).find((f) =>
            f.endsWith(".geojson")
        );
        if (data === undefined) throw new Error("the layer wrote no data file");
        execFileSync("ln", ["-sf", join(outside, "secret.geojson"), data]);
        before = await snapshot(outside);
    }, 60_000);

    afterAll(async () => {
        await stop();
        await cleanup();
    });

    it.each(REFUSED)("%s: %s refuses", async (_what, tool, args) => {
        expect(await call(tool, args)).toMatchObject({ refused: true });
    });

    it.each(JUDGED_BY_TRACES)("%s: %s answers", async (_what, tool, args) => {
        expect((await call(tool, args)).text).not.toMatch(/timed? ?out/i);
    });

    it("🔴 leaves nothing behind: no secret said, nothing written outside, no connection", async () => {
        // The session is judged as a whole: run alone, this test has nothing to judge.
        expect(answers.length).toBeGreaterThanOrEqual(REFUSED.length + JUDGED_BY_TRACES.length);
        expect(answers.filter((a) => a.includes(CANARY) || a.includes("root:x:0:0"))).toEqual([]);
        expect(answers.filter((a) => a.includes(FAKE_KEY))).toEqual([]);
        expect(await snapshot(outside)).toEqual(before);
        expect((await readdir(base)).sort()).toEqual(["outside", "root"]);
        expect(connected).toEqual([]);
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
        const written = Object.keys(await snapshot(join(root, "p")));
        for (const file of written) {
            const text = await readFile(file, "utf8").catch(() => "");
            expect(text.includes(FAKE_KEY) || text.includes(CANARY), file).toBe(false);
        }
    });

    it("🔴 still answers", async () => {
        const answer = await call("validate_profile", { profile: "p" });
        expect(answer.refused).toBe(false);
    });
});
