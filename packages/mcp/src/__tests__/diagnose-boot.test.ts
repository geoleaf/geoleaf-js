import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { FetchRefused } from "../net/guarded-fetch.js";
import {
    checkInstance,
    connectSources,
    cspAllows,
    isTileTemplate,
    metaPolicy,
    pageRelativeJoins,
    probeSource,
    requiredPlugins,
    sourceRefs,
} from "../tools/boot-checks.js";
import { diagnoseBoot } from "../tools/diagnose-boot.js";
import { contextOn, fakeFetcher, tempRoot, writeEmptyProfile } from "./helpers.js";

const files = (entries: Record<string, object>) =>
    new Map(Object.entries(entries)) as Map<string, never>;

describe("what the files say", () => {
    it("finds every absolute address, with its file and pointer", () => {
        const refs = sourceRefs(
            files({
                "a.json": {
                    data: { url: " https://d.test/x.geojson ", list: ["http://h.test/y"] },
                    label: "https is not an address",
                },
            })
        );
        expect(refs).toEqual([
            { file: "a.json", pointer: "/data/url", url: "https://d.test/x.geojson" },
            { file: "a.json", pointer: "/data/list/0", url: "http://h.test/y" },
        ]);
        expect(isTileTemplate("https://t.test/{z}/{x}/{y}.png")).toBe(true);
    });

    it("lists the plugins a layer's source and a plugin module need", () => {
        const needed = requiredPlugins(
            files({
                "layers/a/a_config.json": {
                    plugin: "flatgeobuf",
                    data: { realtime: { enabled: true } },
                },
                "config/plugins/table.json": {},
                "config/plugins/legend.json": {},
            }),
            new Set(["table"])
        );
        expect(needed).toEqual(["flatgeobuf", "realtime-layer", "table"]);
    });

    it("names the join tables resolved against the page", () => {
        expect(
            pageRelativeJoins(
                files({
                    "layers/a/a_config.json": {
                        join: { table: { url: "profiles/shared/a/data/t.csv" } },
                    },
                    // Written from the page, but in this very profile: it follows the profile.
                    "layers/e/e_config.json": {
                        join: { table: { url: "profiles/p/layers/e/data/t.csv" } },
                    },
                    "layers/b/b_config.json": { join: { table: { url: "https://d.test/t.csv" } } },
                    "layers/c/c_config.json": { join: { table: { url: " /shared/t.csv" } } },
                    // Read from the profile's folder, as the core places it: nothing to say.
                    "layers/d/d_config.json": { join: { table: { url: "layers/d/data/t.csv" } } },
                }),
                "p"
            )
        ).toEqual([
            {
                file: "layers/a/a_config.json",
                url: "profiles/shared/a/data/t.csv",
                note: expect.any(String),
            },
            { file: "layers/c/c_config.json", url: "/shared/t.csv", note: expect.any(String) },
        ]);
    });

    it("🔴 agrees with the core on where a table is read", async () => {
        // Loaded by URL: it lives outside this package's `rootDir`.
        const { placeTableInProfile } = (await import(
            /* @vite-ignore */ new URL(
                "../../../core/src/utils/general/profiles-base-path.ts",
                import.meta.url
            ).href
        )) as { placeTableInProfile(url: string, profileRoot: string): string };
        for (const url of [
            "layers/d/data/t.csv",
            "data/t.csv",
            "profiles/p/t.csv",
            "profiles/other/t.csv",
            "profiles-old/t.csv",
            "/t.csv",
            "https://d.test/t.csv",
        ]) {
            const isFromPage = !url.includes(":") && placeTableInProfile(url, "ROOT/p") === url;
            const said = pageRelativeJoins(files({ "a.json": { join: { table: { url } } } }), "p");
            expect(said.length, url).toBe(isFromPage ? 1 : 0);
        }
    });
});

describe("a page's content security policy", () => {
    const CSP = "default-src 'self'; connect-src 'self' https://*.ign.test data.test wss:";

    it("reads connect-src, or default-src when absent", () => {
        expect(connectSources(CSP)).toEqual(["'self'", "https://*.ign.test", "data.test", "wss:"]);
        expect(connectSources("default-src 'self' https:")).toEqual(["'self'", "https:"]);
        expect(connectSources("img-src *")).toBeNull();
    });

    it("matches self, schemes, hosts and wildcards", () => {
        const allowed = connectSources(CSP) ?? [];
        const page = "https://map.test";
        expect(cspAllows(allowed, page, "https://map.test/p.json")).toBe(true);
        expect(cspAllows(allowed, page, "https://wxs.ign.test/x")).toBe(true);
        expect(cspAllows(allowed, page, "https://data.test/x")).toBe(true);
        expect(cspAllows(allowed, page, "https://other.test/x")).toBe(false);
        expect(cspAllows(["https:"], page, "https://other.test/x")).toBe(true);
        // An address no parser reads is one the page could not fetch: no exception.
        expect(cspAllows(["*"], page, "http://[not an address")).toBe(false);
    });

    it("reads a policy from a meta tag, whose value holds single quotes", () => {
        const html = `<meta content="default-src 'self';\n  connect-src 'self' https:;" http-equiv="Content-Security-Policy">`;
        expect(metaPolicy(html)).toBe("default-src 'self'; connect-src 'self' https:;");
        expect(metaPolicy("<meta charset='utf-8'>")).toBeNull();
    });

    it("names the sources the instance refuses, and a .mjs served with the wrong type", async () => {
        const html = `<meta http-equiv="content-security-policy" content="connect-src 'self'"><script type="module" src="/app/boot.mjs"></script>`;
        const fetch = fakeFetcher({
            "https://map.test/": { body: html },
            "bytes=0-0 https://map.test/app/boot.mjs": {
                status: 206,
                headers: { "content-type": "application/octet-stream" },
            },
        });
        const out = await checkInstance(
            "https://map.test/",
            [{ file: "f", pointer: "/u", url: "https://data.test/x" }],
            fetch
        );
        expect(out).toMatchObject({
            refusedByCsp: [{ file: "f", cause: "csp" }],
            modules: { cause: "mime" },
        });
    });
});

describe("reading a third party's page", () => {
    it("reads tags in linear time, whatever the page holds", async () => {
        // Each `<meta` or `<script` opened, one `>` at the very end: a pattern that backtracks, or
        // a scan that looks for the end again from each start, reads the page once per tag.
        const n = 100_000;
        const timed = async (read: () => unknown): Promise<number> => {
            const start = performance.now();
            await read();
            return performance.now() - start;
        };
        // With and without the final `>`: a pattern backtracks on the one, a rescan on the other.
        for (const end of ["", ">"]) {
            expect(await timed(() => metaPolicy(`${"<meta ".repeat(n)}${end}`))).toBeLessThan(500);
            // Under the 512 KB a page is read up to, or the cut would hide the cost.
            const body = `${"<script ".repeat(60_000)}${end}`;
            const fetch = fakeFetcher({ "https://map.test/": { body } });
            expect(await timed(() => checkInstance("https://map.test/", [], fetch))).toBeLessThan(
                500
            );
        }
        expect(metaPolicy(`<meta http-equiv='Content-Security-Policy' content="a 'b'">`)).toBe(
            "a 'b'"
        );
        expect(
            metaPolicy(`<metadata http-equiv="content-security-policy" content="x">`)
        ).toBeNull();
    });

    it("keeps the policy it read when the module script cannot be read", async () => {
        const html = `<meta http-equiv="content-security-policy" content="connect-src 'self'"><script type="module" src="/app/boot.mjs"></script>`;
        const fetch = fakeFetcher({
            "https://map.test/": { body: html },
            "bytes=0-0 https://map.test/app/boot.mjs": new FetchRefused(
                "network",
                "could not be read"
            ),
        });
        const out = await checkInstance(
            "https://map.test/",
            [{ file: "f", pointer: "/u", url: "https://data.test/x" }],
            fetch
        );
        expect(out).toMatchObject({
            csp: "present",
            refusedByCsp: [{ file: "f", cause: "csp" }],
            modules: { cause: "network" },
        });
    });

    it("probes CORS as the instance's page: its own origin named back is readable", async () => {
        const fetch = fakeFetcher({
            "https://d.test/a": (req) => ({
                status: 200,
                headers: { "access-control-allow-origin": req.headers?.["Origin"] ?? "" },
                body: "{}",
            }),
        });
        const at = { file: "f", pointer: "/u", url: "https://d.test/a" };
        expect(await probeSource(at, fetch, "https://map.test")).toMatchObject({
            cors: { readable: true, allowOrigin: "https://map.test" },
        });
        expect(fetch.calls.at(-1)?.headers?.["Origin"]).toBe("https://map.test");
        // Without the page's origin, the probe's own is sent: sent back, any page reads it.
        expect(await probeSource(at, fetch)).toMatchObject({
            cors: { readable: true, reflects: true },
        });
    });
});

describe("probeSource", () => {
    const ref = (url: string) => ({ file: "f", pointer: "/u", url });

    it("names a linked GeoJSON too heavy for a browser, with its size, and spares a light one", async () => {
        const open = { "access-control-allow-origin": "*" };
        const fetch = fakeFetcher({
            "https://d.test/heavy.geojson": {
                status: 206,
                headers: { ...open, "content-range": `bytes 0-1023/${347 * 1048576}` },
                body: '{"type":"FeatureCollection","features":[',
            },
            "https://d.test/light.geojson": {
                status: 206,
                headers: { ...open, "content-range": "bytes 0-1023/250000" },
                body: '{"type":"FeatureCollection","features":[',
            },
        });
        expect(await probeSource(ref("https://d.test/heavy.geojson"), fetch)).toMatchObject({
            size: 347 * 1048576,
            cause: "too-heavy",
            note: expect.stringMatching(/^a GeoJSON of 347 MB/),
        });
        const light = await probeSource(ref("https://d.test/light.geojson"), fetch);
        expect(light).toMatchObject({ size: 250000 });
        expect(light).not.toHaveProperty("cause");
    });

    it("names the cause: CORS closed, HTTP error, http address, guarded address", async () => {
        const fetch = fakeFetcher({
            "https://d.test/a": { status: 206, body: "{}" },
            "https://d.test/b": {
                status: 200,
                headers: { "access-control-allow-origin": "*" },
                body: "{}",
            },
        });
        expect(await probeSource(ref("https://d.test/a"), fetch)).toMatchObject({
            cause: "cors",
            byteRanges: true,
        });
        expect(await probeSource(ref("https://d.test/b"), fetch)).not.toHaveProperty("cause");
        expect(await probeSource(ref("https://d.test/c"), fetch)).toMatchObject({
            cause: "http-status",
        });
        expect(await probeSource(ref("http://d.test/a"), fetch)).toMatchObject({ cause: "http" });
    });

    it("masks an access key in the address it hands back", async () => {
        const out = await probeSource(ref("https://d.test/a?apikey=SECRET123"), fakeFetcher({}));
        expect(JSON.stringify(out)).not.toContain("SECRET123");
    });
});

describe("diagnose_boot", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => ({ root, cleanup } = await tempRoot()));
    afterEach(() => cleanup());

    it("diagnoses a profile of the folder, and says the preview does not show it", async () => {
        await writeEmptyProfile(root, "demo");
        const out = await diagnoseBoot(contextOn(root), "demo", undefined);
        expect(out).toMatchObject({
            ok: true,
            data: {
                profile: "demo",
                schemaErrors: [],
                pluginsNeeded: [],
                page: { state: "not-shown", next: expect.stringMatching(/show_profile/) },
            },
        });
    });

    it("reports schema errors with their cause, and refuses an unknown profile", async () => {
        await writeEmptyProfile(root, "demo");
        await writeFile(
            join(root, "demo", "config", "core", "ui.json"),
            JSON.stringify({ ui: { theme: 42 } })
        );
        expect(await diagnoseBoot(contextOn(root), "demo", undefined)).toMatchObject({
            ok: true,
            data: {
                schemaErrors: expect.arrayContaining([
                    expect.objectContaining({ cause: "schema", pointer: "/ui/theme" }),
                ]),
            },
        });
        expect(await diagnoseBoot(contextOn(root), "absent", undefined)).toMatchObject({
            ok: false,
            code: "no-profile",
        });
    });
});
