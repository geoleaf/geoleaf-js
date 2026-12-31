/**
 * What must never leave with an exported site.
 *
 * A site is deposited on a public host by someone who did not read its files. Three properties
 * are guarded here, each on the files an export WRITES, read back from the disk:
 *
 * 1. Nothing of the preview's channel: no session secret, opening code, data key or address of
 *    the local server, and none of the page that talks to it — the site's script is another
 *    script, which holds none of the channel's words.
 * 2. A text of the profile is text: a title that holds markup, a quote or a hidden character adds
 *    no element, no attribute and no directive to the page.
 * 3. The page's policy holds no `'unsafe-*'` source, whatever the hosts the profile names.
 */

import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { declaredHosts, metaPolicy } from "../preview/page-policy.js";
import { Preview } from "../preview/preview.js";
import { sitePage } from "../site/site-page.js";
import { addLayerTo } from "../tools/add-layer.js";
import { exportProfile } from "../tools/export-profile.js";
import { showProfile } from "../tools/show-profile.js";
import { tool } from "./write-cases.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";
import { codeOf, fakePage, fakeServed, openSession, urlOf } from "./preview-helpers.js";

const SRC = resolve(__dirname, "..");
const SITE_SCRIPT = join(SRC, "preview", "page", "site.ts");
const BUILT_SITE_SCRIPT = resolve(SRC, "..", "dist", "preview", "site.js");

/**
 * The words of the channel and of anything that sends or keeps data: the site's script starts a
 * map from files, and needs none of them. A word, not a call form: refused whole.
 */
const CHANNEL_WORDS =
    /_preview|#open|session|EventSource|WebSocket|XMLHttpRequest|sendBeacon|postMessage|localStorage|indexedDB|\bcookie|\bfetch\b|127\.0\.0\.1|localhost|keepalive|authorization|x-geoleaf/i;

let root: string;
let cleanup: () => Promise<void>;
let preview: Preview;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    const served = await fakeServed(join(root, "_served"));
    // What a build adds to the fixture for a site: its page's files, and a licence per package.
    const extra: Record<string, string> = {
        "page/site.js": "export {};",
        "page/site.css": "#gl-site-banner{}",
        "core/geojson-worker.js": "self.onmessage=()=>{};",
        "core/geoleaf-main.min.css": ".gl-map{}",
        "engine/maplibre-gl.css": ".maplibregl-map{}",
        LICENSE: "MIT License, test text",
        "plugins/LICENSE": "MIT License, test text",
    };
    for (const [path, text] of Object.entries(extra)) {
        await mkdir(join(root, "_served", path, ".."), { recursive: true });
        await writeFile(join(root, "_served", path), text, "utf8");
    }
    preview = new Preview(root, { served, replyTimeoutMs: 300, bootWaitMs: 500 });
});
afterEach(async () => {
    await preview.close();
    await cleanup();
});

async function addSites(more: object = {}): Promise<void> {
    await mkdir(join(root, "_prepared"), { recursive: true });
    await writeFile(
        join(root, "_prepared", "sites.geojson"),
        JSON.stringify({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: { name: "Fort", ...more },
                    geometry: { type: "Point", coordinates: [-52.6, 5.1] },
                },
            ],
        }),
        "utf8"
    );
    const out = await addLayerTo(root, {
        profile: "kourou",
        layer: "sites",
        label: "Sites",
        licence: "ODbL-1.0",
        attribution: "© OpenStreetMap contributors",
        source: { kind: "prepared", file: "sites.geojson" },
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
}

const exportSite = () =>
    exportProfile(root, { profile: "kourou", embed: "auto", site: true }, fakeFetcher({}), () =>
        preview.packages()
    );

/** Every file of the exported folder, by its path in it. */
async function written(): Promise<Map<string, string>> {
    const folder = join(root, "_export", "kourou");
    const entries = await readdir(folder, { withFileTypes: true, recursive: true });
    const out = new Map<string, string>();
    for (const e of entries.filter((e) => e.isFile())) {
        const file = join(e.parentPath, e.name);
        out.set(file.slice(folder.length + 1), await readFile(file, "utf8"));
    }
    return out;
}

describe("nothing of the preview's channel leaves with a site", () => {
    it("🔴 no written file holds the session secret, the opening code, the data key or the server's address", async () => {
        await addSites();
        const ctx = contextOn(root, fakeFetcher({}), preview);
        const shown = await showProfile(ctx, "kourou");
        const url = urlOf(shown);
        const origin = new URL(url).origin;
        const code = codeOf(url);
        const secret = (await openSession(origin, code)) ?? "";
        expect(secret).toMatch(/^[\w-]{22}$/);
        const page = await fakePage(origin, secret, () => undefined);
        let out: unknown;
        try {
            // Exported while a page holds the session: the worst moment to copy the wrong thing.
            out = await exportSite();
        } finally {
            page.close();
        }
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const files = await written();
        expect(files.size).toBeGreaterThan(10);
        const host = new URL(origin).host;
        for (const [path, text] of files) {
            expect(text, path).not.toContain(secret);
            expect(text, path).not.toContain(code);
            expect(text, path).not.toContain(host);
            expect(text, path).not.toMatch(/127\.0\.0\.1:\d|_preview\/|#open=|\/s\/[\w-]{16,}/);
            // Nor a path of the machine that exported it.
            expect(text, path).not.toContain(root);
        }
        expect(JSON.stringify(out)).not.toContain(secret);
    });

    it("🔴 the preview's own page is not copied: neither its script, its style sheet nor its document", async () => {
        await addSites();
        expect(await exportSite()).toMatchObject({ ok: true });
        const files = await written();
        expect([...files.keys()].filter((p) => /(?:^|\/)page\.(?:js|css)$/.test(p))).toEqual([]);
        // The fixture's preview page: its document is titled so, its script is one line.
        for (const [path, text] of files) {
            expect(text, path).not.toContain("<title>preview</title>");
        }
        expect(files.get("index.html")).toContain('src="site.js"');
    });

    it("🔴 the site's script holds none of the channel's words, and imports nothing by name", () => {
        const scripts = [
            SITE_SCRIPT,
            ...(existsSync(BUILT_SITE_SCRIPT) ? [BUILT_SITE_SCRIPT] : []),
        ];
        for (const file of scripts) {
            // Its comments say what it is NOT: only the code is read.
            const code = readFileSync(file, "utf8")
                .replace(/\/\*[\s\S]*?\*\//g, "")
                .replace(/^\s*\/\/.*$/gm, "");
            expect(code.match(CHANNEL_WORDS)?.[0], file).toBeUndefined();
            expect(code, file).not.toMatch(/^\s*import\s[^(]/m);
            expect(code, file).not.toMatch(/\bfrom\s*["']/);
        }
    });
});

describe("a text of the profile is text in the page", () => {
    const HOSTILE = `</title></head><script src=//evil.test/x.js></script><img src=x onerror="alert(1)">'"&\u202e\u0000 ${"T".repeat(5000)}`;

    it("🔴 a hostile title, written behind the tools, adds no element and no attribute", async () => {
        await addSites();
        const path = join(root, "kourou", "profile.json");
        const profile = JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>;
        profile["label"] = HOSTILE;
        await writeFile(path, JSON.stringify(profile), "utf8");
        const out = await exportSite();
        // Whether the export goes through or the profile is refused, no page carries the markup.
        if ((out as { ok: boolean }).ok) {
            const page = (await written()).get("index.html") ?? "";
            expect(page.match(/<script/g)).toHaveLength(1);
            expect(page.match(/<\/title>/g)).toHaveLength(1);
            expect(page.match(/<\/head>/g)).toHaveLength(1);
            expect(page).not.toMatch(/<img|onerror="|evil\.test\/x\.js>/);
            for (const hidden of [0, 0x202e])
                expect(page).not.toContain(String.fromCodePoint(hidden));
            expect(Math.max(...page.split("\n").map((l) => Array.from(l).length))).toBeLessThan(
                4000
            );
        } else {
            await expect(readdir(join(root, "_export"))).rejects.toThrow();
        }
    });

    it("a language that is no tag does not reach the page", async () => {
        await addSites();
        const path = join(root, "kourou", "config", "core", "ui.json");
        await mkdir(join(path, ".."), { recursive: true });
        const ui = existsSync(path)
            ? (JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>)
            : {};
        ui["ui"] = {
            ...(ui["ui"] as object | undefined),
            language: 'fr"><script>alert(1)</script>',
        };
        await writeFile(path, JSON.stringify(ui), "utf8");
        const out = await exportSite();
        if ((out as { ok: boolean }).ok) {
            const page = (await written()).get("index.html") ?? "";
            expect(page).toMatch(/<html lang="[a-zA-Z-]{2,20}">/);
            expect(page.match(/<script/g)).toHaveLength(1);
        }
    });
});

describe("the policy of a site's page", () => {
    /** Hosts as a profile could write them, to break out of a source list. */
    const TRAPS = [
        "https://tiles.example.org",
        "https://evil.test; script-src 'unsafe-inline' *",
        "https://evil.example.org 'unsafe-eval'",
        'https://evil.example.org"><meta http-equiv=refresh content=0>',
        "'unsafe-inline'",
        "data:",
        "*",
    ];

    const DIRECTIVES = [
        "default-src",
        "script-src",
        "style-src",
        "img-src",
        "connect-src",
        "font-src",
        "worker-src",
        "child-src",
        "object-src",
        "base-uri",
        "form-action",
    ];
    const facts = { profile: "kourou", title: "Kourou", language: "fr", plugins: ["print"] };
    /** The policy a browser reads: the attribute's value, its character references decoded. */
    const policyOf = (page: string) =>
        (/http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(page)?.[1] ?? "")
            .replace(/&#39;/g, "'")
            .replace(/&quot;/g, '"')
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&amp;/g, "&");

    it("🔴 the hosts of the photos its cards show are allowed, in the preview as in the site", async () => {
        await addSites({ photo: "https://photos.example.org/fort.jpg" });
        const imagesOf = (policy: string) =>
            policy.split("; ").find((d) => d.startsWith("img-src")) ?? "";
        const pageOf = async () => (await written()).get("index.html") ?? "";
        expect((await exportSite()).ok).toBe(true);
        expect(policyOf(await pageOf())).not.toContain("photos.example.org");
        const fields = tool("set_fields").input.parse({
            profile: "kourou",
            layer: "sites",
            title: "name",
            fields: [{ name: "photo", label: "Photo", widget: "image" }],
        });
        expect(await tool("set_fields").run(fields, contextOn(root))).toMatchObject({ ok: true });
        expect((await exportSite()).ok).toBe(true);
        expect(imagesOf(policyOf(await pageOf()))).toContain("https://photos.example.org");
        const shown = await showProfile(contextOn(root, fakeFetcher({}), preview), "kourou");
        const answer = await fetch(new URL(urlOf(shown)).origin);
        expect(imagesOf(answer.headers.get("content-security-policy") ?? "")).toContain(
            "https://photos.example.org"
        );
    });

    it("🔴 an address written to break out of the policy stops the export", async () => {
        await addSites();
        const path = join(root, "kourou", "layers", "sites", "sites_config.json");
        const config = JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>;
        config["_comment_hosts"] = TRAPS;
        await writeFile(path, JSON.stringify(config), "utf8");
        expect(await exportSite()).toMatchObject({ ok: false, code: "unsafe-address" });
        await expect(readdir(join(root, "_export"))).rejects.toThrow();
    });

    it("🔴 holds no unsafe source and no directive of its own making, whatever hosts a profile names", () => {
        // The hosts as the export reads them from a profile's documents.
        const hosts = declaredHosts({ anything: TRAPS, nested: { deeper: TRAPS } });
        const page = sitePage({ ...facts, policy: metaPolicy(hosts) });
        const policy = policyOf(page);
        expect(policy).not.toBe("");
        expect(policy).not.toMatch(/unsafe-|\*(?!\.)|data:[^ ;]|refresh/);
        expect(policy.split("; ").map((d) => d.split(" ")[0])).toEqual(DIRECTIVES);
        expect(policy).toContain("; script-src 'self'; style-src 'self'; ");
        expect(page.match(/<meta /g)).toHaveLength(4);
    });

    it("🔴 a policy text cannot close its attribute, even given as is", () => {
        const page = sitePage({ ...facts, policy: metaPolicy(TRAPS) });
        expect(page.match(/<meta /g)).toHaveLength(4);
        expect(page).not.toContain("<meta http-equiv=refresh");
        expect(page).toContain("&quot;&gt;&lt;meta http-equiv=refresh");
    });

    it("the function itself writes script-src 'self' alone, and a declared host only where data is read", () => {
        const policy = metaPolicy(["https://tiles.example.org"]);
        expect(policy).toContain("script-src 'self';");
        expect(policy).toContain("style-src 'self';");
        expect(policy).toContain("object-src 'none'");
        expect(policy).toContain("base-uri 'none'");
        const withHost = policy.split("; ").filter((d) => d.includes("tiles.example.org"));
        expect(withHost.map((d) => d.split(" ")[0])).toEqual(["img-src", "connect-src"]);
    });
});
