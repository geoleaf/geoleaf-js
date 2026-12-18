// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — publishing, cut at every step
 * © 2026 Mattieu Pottier — MIT License
 *
 * The server is a map in memory that serves what was written to it. A publication is cut at each
 * of its steps in turn, and after every cut the profile the server serves is read back the way
 * the application reads it — `profile.json`, its bundle, the data the bundle names: it must be
 * whole, the old one or the new one, never a mix that names a missing file. Seen red by writing
 * `profile.json` before the bundle (mutation of `publishOrder`).
 */
import { gzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import type { DataAsset, JsonObject } from "@geoleaf/profile-kit";
import {
    type PublishTransport,
    planPublication,
    removeOrphans,
    runPublication,
} from "../services/publish.js";
import { createMemoryAssetStore } from "../services/persistence.js";

const enc = (text: string): Uint8Array => new TextEncoder().encode(text);
const dec = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

async function digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A server in memory, which can refuse every write after the n-th. */
function memoryServer(initial: Record<string, Uint8Array> = {}) {
    const files = new Map(Object.entries(initial));
    const log: string[] = [];
    let writesLeft = Infinity;
    const transport: PublishTransport = {
        read: (path) => Promise.resolve(files.get(path) ?? null),
        exists: (path) => Promise.resolve(files.has(path)),
        write: (path, bytes) => {
            log.push(`PUT ${path}`);
            if (writesLeft-- <= 0) return Promise.resolve(false);
            files.set(path, bytes);
            return Promise.resolve(true);
        },
        remove: (path) => {
            log.push(`DELETE ${path}`);
            files.delete(path);
            return Promise.resolve(true);
        },
    };
    return { files, log, transport, cutAfter: (n: number) => (writesLeft = n) };
}

/** Reads the served profile the way the application does, and lists what it names but lacks. */
function servedProfile(files: Map<string, Uint8Array>): {
    id: string;
    missing: string[];
    data: string[];
} {
    const profile = JSON.parse(dec(files.get("profile.json") as Uint8Array)) as JsonObject;
    const bundleFile = profile["bundleFile"] as string;
    const missing: string[] = [];
    if (!files.has(bundleFile))
        return { id: profile["id"] as string, missing: [bundleFile], data: [] };
    const bundle = JSON.parse(dec(files.get(bundleFile) as Uint8Array)) as JsonObject;
    const data: string[] = [];
    for (const [id, config] of Object.entries(bundle["layerConfigs"] as JsonObject)) {
        const d = (config as JsonObject)["data"] as JsonObject;
        const path = `layers/${id}/${d["directory"] as string}/${d["file"] as string}`;
        data.push(path);
        if (!files.has(path)) missing.push(path);
    }
    return { id: profile["id"] as string, missing, data };
}

function sourcesOf(dataFile: string, label: string): Map<string, JsonObject> {
    return new Map<string, JsonObject>([
        ["profile.json", { id: "demo", label, Files: { layersFile: "config/core/layers.json" } }],
        [
            "config/core/layers.json",
            { layers: [{ id: "sites", configFile: "layers/sites/sites_config.json" }] },
        ],
        [
            "layers/sites/sites_config.json",
            { id: "sites", data: { directory: "data", file: dataFile } },
        ],
    ]);
}

async function assetOf(
    store: ReturnType<typeof createMemoryAssetStore>,
    path: string,
    text: string
): Promise<DataAsset> {
    const bytes = enc(text);
    const key = await digest(new Uint8Array(bytes));
    await store.put(key, new Blob([new Uint8Array(bytes)]));
    return { path, key, size: bytes.byteLength, mediaType: "application/geo+json" };
}

/** Publishes version `label` with data `text` on the server, in full. */
async function publishAll(server: ReturnType<typeof memoryServer>, label: string, text: string) {
    const store = createMemoryAssetStore();
    const asset = await assetOf(store, "layers/sites/data/sites.geojson", text);
    const plan = await planPublication("demo", sourcesOf("sites.geojson", label), [asset], {
        transport: server.transport,
        store,
        digest,
        gzip: (b) => gzipSync(b),
    });
    return { plan, report: await runPublication(plan, server.transport) };
}

describe("publication order — a cut anywhere leaves a whole profile", () => {
    it("publishes a new profile, profile.json last", async () => {
        const server = memoryServer();
        const { report } = await publishAll(server, "v1", '{"v":1}');
        expect(report.failed).toBeUndefined();
        expect(server.log[server.log.length - 1]).toBe("PUT profile.json");
        expect(servedProfile(server.files).missing).toEqual([]);
    });

    it("never overwrites a data file the served profile reads: new content, new name", async () => {
        const server = memoryServer();
        await publishAll(server, "v1", '{"v":1}');
        const { plan } = await publishAll(server, "v2", '{"v":2}');
        expect([...plan.renamed.values()][0]).toMatch(
            /^layers\/sites\/data\/sites-[0-9a-f]{8}\.geojson$/
        );
        const served = servedProfile(server.files);
        expect(served.missing).toEqual([]);
        expect(dec(server.files.get(served.data[0] as string) as Uint8Array)).toBe('{"v":2}');
        expect(dec(server.files.get("layers/sites/data/sites.geojson") as Uint8Array)).toBe(
            '{"v":1}'
        );
        expect(plan.orphans).toContain("layers/sites/data/sites.geojson");
    });

    it("lists the compressed copy of a file left unread with it", async () => {
        const server = memoryServer();
        await publishAll(server, "v1", '{"v":1}');
        server.files.set("layers/sites/data/sites.geojson.gz", gzipSync(enc('{"v":1}')));
        const { plan } = await publishAll(server, "v2", '{"v":2}');
        expect(plan.orphans).toContain("layers/sites/data/sites.geojson.gz");
    });

    it("sends no data the server already holds, and renames none", async () => {
        const server = memoryServer();
        await publishAll(server, "v1", '{"v":1}');
        const before = server.log.length;
        const { plan } = await publishAll(server, "v2", '{"v":1}');
        expect(plan.renamed.size).toBe(0);
        expect(plan.unchanged).toBe(1);
        expect(server.log.slice(before).filter((l) => l.includes("/data/"))).toEqual([]);
        expect(servedProfile(server.files).missing).toEqual([]);
    });

    it("cut at each step, the server serves the old profile or the new one, whole", async () => {
        const first = memoryServer();
        await publishAll(first, "v1", '{"v":1}');
        const steps = (
            await publishAll(memoryServer(new Map(first.files) as never), "v2", '{"v":2}')
        ).plan.steps.length;
        for (let cut = 0; cut <= steps; cut++) {
            const server = memoryServer(Object.fromEntries(first.files));
            server.cutAfter(cut);
            const { report } = await publishAll(server, "v2", '{"v":2}');
            const served = servedProfile(server.files);
            expect(served.missing, `cut after ${cut} write(s)`).toEqual([]);
            const label = JSON.parse(dec(server.files.get("profile.json") as Uint8Array)).label;
            expect(label).toBe(report.failed && report.failed.role !== "compressed" ? "v1" : "v2");
        }
    });

    it("refreshes a compressed copy the server holds, after the file it duplicates", async () => {
        const server = memoryServer();
        await publishAll(server, "v1", '{"v":1}');
        server.files.set("profile.json.gz", gzipSync(enc("stale")));
        await publishAll(server, "v2", '{"v":2}');
        const at = (line: string) => server.log.lastIndexOf(line);
        expect(at("PUT profile.json.gz")).toBeGreaterThan(at("PUT profile.json"));
    });

    it("removes nothing until asked, then only what it listed", async () => {
        const server = memoryServer();
        await publishAll(server, "v1", '{"v":1}');
        const { plan } = await publishAll(server, "v2", '{"v":2}');
        expect(server.log.some((l) => l.startsWith("DELETE"))).toBe(false);
        await removeOrphans(plan.orphans, server.transport);
        expect(servedProfile(server.files).missing).toEqual([]);
    });

    it.each([
        "layers/sites/data/../../../index.html",
        "/etc/passwd",
        "icons/run.js",
        "layers/sites/data/page.html",
        ".htaccess",
        "config/core/sw.js",
    ])("refuses %s before any request", async (path) => {
        const server = memoryServer();
        const store = createMemoryAssetStore();
        const asset = await assetOf(store, path, "x");
        await expect(
            planPublication("demo", sourcesOf("x.geojson", "v1"), [asset], {
                transport: server.transport,
                store,
                digest,
                gzip: (b) => gzipSync(b),
            })
        ).rejects.toThrow(/Refused/);
        expect(server.log).toEqual([]);
    });

    it("never sends a file the profile structure does not name", async () => {
        await expect(removeOrphans([".htaccess"], memoryServer().transport)).rejects.toThrow(
            /Refused/
        );
    });
});

describe("the served profile — read as untrusted", () => {
    const deps = (server: ReturnType<typeof memoryServer>, store = createMemoryAssetStore()) => ({
        transport: server.transport,
        store,
        digest,
        gzip: (b: Uint8Array) => gzipSync(b),
    });
    const json = (value: unknown): Uint8Array => enc(JSON.stringify(value));

    it("treats a profile.json that is not an object as no profile at all", async () => {
        const server = memoryServer({ "profile.json": json([1, 2]) });
        const plan = await planPublication("demo", sourcesOf("x.geojson", "v1"), [], deps(server));
        expect(plan.otherProfile).toBeNull();
        expect(plan.orphans).toEqual([]);
    });

    it("lists as orphans only the files of a profile, whatever the served one names", async () => {
        const bundle = {
            layersFile: { layers: [{ id: "old" }, { id: "roads", configFile: 3 }] },
            layerConfigs: {
                old: { data: { directory: "", file: "old.geojson" } },
                bad: { data: { file: "../../../../etc/passwd" } },
            },
        };
        const server = memoryServer({
            "profile.json": json({
                label: "no id",
                bundleFile: "profile-bundle.0123abcd.json",
                Files: {
                    layersFile: 3,
                    uiFile: "index.html",
                    themesFile: "config/core/themes.json",
                    modules: { legend: "config/plugins/legend.json", bad: "../x.json" },
                },
            }),
            "profile-bundle.0123abcd.json": json(bundle),
        });
        const plan = await planPublication("demo", sourcesOf("x.geojson", "v1"), [], deps(server));
        expect(plan.otherProfile).toBeNull();
        expect(plan.orphans).toEqual([
            "config/core/themes.json",
            "config/plugins/legend.json",
            "layers/old/old.geojson",
            "profile-bundle.0123abcd.json",
        ]);
    });

    it("renames a data file the server holds when it cannot read the served bundle", async () => {
        const server = memoryServer({
            "profile.json": json({ id: "demo", bundleFile: "profile-bundle.0123abcd.json" }),
            "profile-bundle.0123abcd.json": enc("{not json"),
            "layers/sites/data/sites.geojson": enc('{"v":1}'),
        });
        const store = createMemoryAssetStore();
        const asset = await assetOf(store, "layers/sites/data/sites.geojson", '{"v":2}');
        const plan = await planPublication(
            "demo",
            sourcesOf("sites.geojson", "v2"),
            [asset],
            deps(server, store)
        );
        expect(plan.renamed.get("layers/sites/data/sites.geojson")).toMatch(
            /^layers\/sites\/data\/sites-[0-9a-f]{8}\.geojson$/
        );
    });
});
