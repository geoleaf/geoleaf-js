/**
 * The site `export_profile` writes with `site: true`: the closed list of files it copies, shared
 * with the preview; the closure of their imports; the entry page; the folder as a whole.
 */

import { mkdir, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { servedFile, servedListing, type ServedPackages } from "../preview/assets.js";
import { metaPolicy, pagePolicy } from "../preview/page-policy.js";
import { missingImports } from "../site/closure.js";
import { siteContract } from "../site/server-contract.js";
import { escapeHtml, sitePage } from "../site/site-page.js";
import { addLayerTo } from "../tools/add-layer.js";
import { exportProfile } from "../tools/export-profile.js";
import { fakeFetcher, tempRoot } from "./helpers.js";

let root: string;
let cleanup: () => Promise<void>;
let served: ServedPackages;

/** The packages a site copies, as a build leaves them: maps, types and dev builds beside. */
const INSTALLED: Record<string, string> = {
    "page/index.html": "<!doctype html><title>preview</title>",
    "page/page.js": 'fetch("/_preview/open");',
    "page/page.css": "body{}",
    "page/site.js": 'import(new URL("core/geoleaf.esm.js", import.meta.url).href);',
    "page/site.css": "#gl-site-banner{}",
    "engine/package.json": '{"name":"maplibre-gl","version":"6.0.0-test"}',
    "engine/LICENSE.txt": "Copyright (c) MapLibre contributors — BSD-3-Clause, test text",
    "engine/dist/maplibre-gl.mjs":
        "const t=e.endsWith(`-dev.mjs`)?`maplibre-gl-worker-dev.mjs`:`maplibre-gl-worker.mjs`;",
    "engine/dist/maplibre-gl-worker.mjs": "self.onmessage=()=>{};",
    "engine/dist/maplibre-gl-worker.mjs.map": "{}",
    "engine/dist/maplibre-gl-dev.mjs": "export const dev = 1;",
    "engine/dist/maplibre-gl.css": ".maplibregl-map{background:url(data:image/svg+xml;base64,AA)}",
    "engine/dist/maplibre-gl.d.ts": "export {};",
    "core/package.json": '{"name":"@geoleaf/core","version":"3.0.0-test"}',
    "core/LICENSE": "MIT License — the core, test text",
    "core/THIRD_PARTY_LICENSES.txt": "What the core embeds, test text",
    "core/dist/geoleaf.esm.js": 'import{a}from"./chunks/geoleaf-chunk-a.js";export{a};',
    "core/dist/geoleaf.esm.js.map": "{}",
    "core/dist/geojson-worker.js": "self.onmessage=()=>{};",
    "core/dist/geoleaf-main.min.css": ".gl-map{inset:0}",
    "core/dist/stats.html": "<html></html>",
    "core/dist/chunks/geoleaf-chunk-a.js": 'export const a=()=>import("./geoleaf-chunk-b.js");',
    "core/dist/chunks/geoleaf-chunk-b.js": "export const b=1;",
    "core/dist/chunks/geoleaf-chunk-b.js.map": "{}",
    "plugins/print/package.json": '{"name":"@geoleaf-plugins/print","version":"1.2.3-test"}',
    "plugins/print/LICENSE": "MIT License — print, test text",
    "plugins/print/THIRD_PARTY_LICENSES.txt": "What print embeds: a PDF library, test text",
    "plugins/print/dist/geoleaf-print.plugin.js": 'import("./geoleaf-print.pdf-x1.js");',
    "plugins/print/dist/geoleaf-print.pdf-x1.js": "export const pdf=1;",
    "plugins/print/dist/index.d.ts": "export {};",
    "plugins/table/package.json": '{"name":"@geoleaf-plugins/table","version":"9.9.9-test"}',
    "plugins/table/LICENSE": "MIT License — table, test text",
    "plugins/table/dist/geoleaf-table.plugin.js": "export const table=1;",
};

async function install(dir: string): Promise<ServedPackages> {
    for (const [path, text] of Object.entries(INSTALLED)) {
        await mkdir(join(dir, path, ".."), { recursive: true });
        await writeFile(join(dir, path), text, "utf8");
    }
    return {
        core: join(dir, "core/dist"),
        coreVersion: "3.0.0-test",
        engine: join(dir, "engine/dist"),
        plugins: new Map([
            ["print", join(dir, "plugins/print/dist")],
            ["table", join(dir, "plugins/table/dist")],
        ]),
        page: join(dir, "page"),
    };
}

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    served = await install(join(root, "_installed"));
});
afterEach(() => cleanup());

const bytes = (text: string) => new TextEncoder().encode(text);
const site = (files: Record<string, string>) =>
    missingImports(new Map(Object.entries(files).map(([p, t]) => [p, bytes(t)])));

/** Every file under a folder, by its path relative to it. */
async function under(dir: string, prefix = ""): Promise<string[]> {
    const out: string[] = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const path = `${prefix}${entry.name}`;
        if (entry.isDirectory()) out.push(...(await under(join(dir, entry.name), `${path}/`)));
        else out.push(path);
    }
    return out.sort();
}

async function addSites(label = "Sites"): Promise<void> {
    await mkdir(join(root, "_prepared"), { recursive: true });
    await writeFile(
        join(root, "_prepared", "sites.geojson"),
        JSON.stringify({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: { name: "Fort" },
                    geometry: { type: "Point", coordinates: [-52.6, 5.1] },
                },
            ],
        }),
        "utf8"
    );
    const out = await addLayerTo(root, {
        profile: "kourou",
        layer: "sites",
        label,
        licence: "ODbL-1.0",
        attribution: "© OpenStreetMap contributors",
        source: { kind: "prepared", file: "sites.geojson" },
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
}

const exportSite = (packages: ServedPackages = served) =>
    exportProfile(
        root,
        { profile: "kourou", embed: "auto", site: true },
        fakeFetcher({}),
        () => packages
    );

describe("the files a site copies", () => {
    it("are files the preview serves, under the same paths", () => {
        const listing = servedListing(served, ["print"]);
        expect(listing.size).toBeGreaterThan(5);
        for (const [path, file] of listing) expect(servedFile(served, `/${path}`)).toBe(file);
    });

    it("leave out maps, types, dev builds, reports and the plugins not asked for", () => {
        expect([...servedListing(served, ["print"]).keys()].sort()).toEqual([
            "core/chunks/geoleaf-chunk-a.js",
            "core/chunks/geoleaf-chunk-b.js",
            "core/geojson-worker.js",
            "core/geoleaf-main.min.css",
            "core/geoleaf.esm.js",
            "engine/maplibre-gl-worker.mjs",
            "engine/maplibre-gl.css",
            "engine/maplibre-gl.mjs",
            "plugins/print/geoleaf-print.pdf-x1.js",
            "plugins/print/geoleaf-print.plugin.js",
        ]);
    });

    it("name no plugin the preview does not serve", () => {
        expect(() => servedListing(served, ["../../etc"])).toThrow(/not served/);
    });
});

describe("the closure of a site's modules", () => {
    it("is complete when every import is among the files", () => {
        expect(
            site({
                "core/geoleaf.esm.js": 'import{a}from"./chunks/a.js";export*from"./chunks/a.js";',
                "core/chunks/a.js": 'export const a=()=>import("../geojson-worker.js?v=1");',
                "core/geojson-worker.js": "",
                "site.css": "a{background:url(data:image/png;base64,AA)}b{fill:url(#g)}",
            })
        ).toEqual([]);
    });

    it("🔴 names a static, a dynamic and a re-exported import the folder lacks", () => {
        expect(
            site({
                "core/geoleaf.esm.js":
                    'import{a}from"./chunks/a.js";import"./chunks/side.js";export{b}from"./chunks/b.js";const c=()=>import("./chunks/c.js");',
            })
        ).toEqual([
            "core/geoleaf.esm.js → ./chunks/a.js",
            "core/geoleaf.esm.js → ./chunks/b.js",
            "core/geoleaf.esm.js → ./chunks/c.js",
            "core/geoleaf.esm.js → ./chunks/side.js",
        ]);
    });

    it("names a bare import, which no browser resolves", () => {
        expect(
            site({ "plugins/x/geoleaf-x.plugin.js": 'import{z}from"zod";\nimport"side-effect";' })
        ).toEqual([
            "plugins/x/geoleaf-x.plugin.js → side-effect",
            "plugins/x/geoleaf-x.plugin.js → zod",
        ]);
    });

    it("names the worker the engine names by a string, not its dev twin", () => {
        expect(
            site({
                "engine/maplibre-gl.mjs":
                    "let t=e.endsWith(`-dev.mjs`)?`maplibre-gl-worker-dev.mjs`:`maplibre-gl-worker.mjs`",
            })
        ).toEqual(["engine/maplibre-gl.mjs → ./maplibre-gl-worker.mjs"]);
    });

    it("names an import that leaves the folder, and a style sheet's missing file", () => {
        expect(
            site({
                "site.js": 'import"../outside.js";',
                "core/geoleaf-main.min.css": "a{background:url('img/pin.png')}",
            })
        ).toEqual(["core/geoleaf-main.min.css → img/pin.png", "site.js → ../outside.js"]);
    });
});

describe("the entry page of a site", () => {
    const facts = {
        profile: "kourou",
        title: "Kourou",
        language: "fr",
        plugins: ["print", "table"],
        policy: metaPolicy(["https://tiles.example.org"]),
    };

    it("names the profile, the plugins, the language and relative addresses only", () => {
        const page = sitePage(facts);
        expect(page).toContain('<html lang="fr">');
        expect(page).toContain("<title>Kourou</title>");
        expect(page).toContain('data-profile="kourou"');
        expect(page).toContain('data-plugins="print table"');
        // No address starts at the root of the host, none names a host.
        expect(page).not.toMatch(/(?:href|src)="(?:\/|[a-z]+:)/);
        expect(page.match(/<script/g)).toHaveLength(1);
        expect(page).toContain('<script type="module" src="site.js"></script>');
    });

    it("🔴 writes a hostile title as text, in the title and in the heading", () => {
        const hostile = `</title><script>alert(1)</script><img src=x onerror="x">'&`;
        const page = sitePage({ ...facts, title: hostile });
        expect(page.match(/<script/g)).toHaveLength(1);
        expect(page).not.toContain("<img");
        expect(page).not.toContain('onerror="x"');
        expect(page.match(/<\/title>/g)).toHaveLength(1);
        expect(escapeHtml(`<b title="x">'&`)).toBe("&lt;b title=&quot;x&quot;&gt;&#39;&amp;");
    });

    it("falls back on English for a language that is no tag, on the identifier for no title", () => {
        const page = sitePage({ ...facts, language: 'fr"><script>', title: "\u202e" });
        expect(page).toContain('<html lang="en">');
        expect(page).toContain("<title>kourou</title>");
        expect(sitePage({ ...facts, language: 12 })).toContain('<html lang="en">');
        expect(sitePage({ ...facts, language: "pt-BR" })).toContain('<html lang="pt-BR">');
    });

    it("refuses a profile or a plugin that is no identifier", () => {
        expect(() => sitePage({ ...facts, profile: 'x" onload="y' })).toThrow();
        expect(() => sitePage({ ...facts, plugins: ["print", "../x"] })).toThrow();
    });

    it("carries the preview's policy, less what only a header can say", () => {
        const hosts = ["https://tiles.example.org"];
        expect(`${metaPolicy(hosts)}; frame-ancestors 'none'`).toBe(pagePolicy(hosts));
        const page = sitePage(facts);
        expect(page).toContain(`content="${escapeHtml(metaPolicy(hosts))}"`);
        expect(page).not.toContain("unsafe-");
        expect(page).not.toContain("frame-ancestors");
    });
});

describe("export_profile with site", () => {
    it("writes the page, the map's code and the profile, and nothing else", async () => {
        await addSites();
        const out = await exportSite();
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                folder: "_export/kourou",
                plugins: ["print"],
                site: {
                    page: "_export/kourou/index.html",
                    profile: "_export/kourou/profiles/kourou",
                    packages: [
                        { name: "maplibre-gl", version: "6.0.0-test" },
                        { name: "@geoleaf/core", version: "3.0.0-test" },
                        { name: "@geoleaf-plugins/print", version: "1.2.3-test" },
                    ],
                },
            },
        });
        const files = await under(join(root, "_export", "kourou"));
        const code = files.filter((f) => !f.startsWith("profiles/"));
        expect(code).toEqual([
            ".geoleaf-export.json",
            ".htaccess",
            "README.md",
            "SERVER.md",
            "THIRD_PARTY_LICENSES.txt",
            "core/chunks/geoleaf-chunk-a.js",
            "core/chunks/geoleaf-chunk-b.js",
            "core/geojson-worker.js",
            "core/geoleaf-main.min.css",
            "core/geoleaf.esm.js",
            "engine/maplibre-gl-worker.mjs",
            "engine/maplibre-gl.css",
            "engine/maplibre-gl.mjs",
            "index.html",
            "nginx.conf.example",
            "plugins/print/geoleaf-print.pdf-x1.js",
            "plugins/print/geoleaf-print.plugin.js",
            "site.css",
            "site.js",
        ]);
        expect(files).toContain("profiles/kourou/profile.json");
        expect(files.some((f) => /^profiles\/kourou\/layers\/sites\/.+\.geojson$/.test(f))).toBe(
            true
        );
        expect(
            files.filter((f) => f.startsWith("profiles/") && !f.startsWith("profiles/kourou/"))
        ).toEqual([]);
    });

    it("copies each file byte for byte, and names the copied versions in the README", async () => {
        await addSites();
        await exportSite();
        const folder = join(root, "_export", "kourou");
        expect(await readFile(join(folder, "core/geoleaf.esm.js"), "utf8")).toBe(
            INSTALLED["core/dist/geoleaf.esm.js"]
        );
        expect(await readFile(join(folder, "site.js"), "utf8")).toBe(INSTALLED["page/site.js"]);
        const readme = await readFile(join(folder, "README.md"), "utf8");
        expect(readme).toContain("`index.html` opens it");
        expect(readme).toContain("- `\\@geoleaf/core` 3.0.0-test");
        expect(readme).toContain("- `maplibre-gl` 6.0.0-test");
        expect(readme).not.toContain("scp -r");
    });

    /** Gives the profile an icon sprite, at the address its taxonomy module names. */
    async function addSprite(spriteUrl: string): Promise<void> {
        const folder = join(root, "kourou");
        await mkdir(join(folder, "icons"), { recursive: true });
        await writeFile(
            join(folder, "icons", "sprite.svg"),
            '<svg xmlns="http://www.w3.org/2000/svg"><symbol id="fort"><path d="M0 0h1"/></symbol></svg>',
            "utf8"
        );
        const manifest = join(folder, "profile.json");
        const profile = JSON.parse(await readFile(manifest, "utf8"));
        profile.Files.modules = {
            ...profile.Files.modules,
            taxonomy: "config/plugins/taxonomy.json",
        };
        await writeFile(manifest, JSON.stringify(profile), "utf8");
        await mkdir(join(folder, "config", "plugins"), { recursive: true });
        await writeFile(
            join(folder, "config", "plugins", "taxonomy.json"),
            JSON.stringify({ enabled: true, icons: { spriteUrl } }),
            "utf8"
        );
    }

    /** The sprite's address, in the module's file and in the bundle the page reads. */
    async function spriteAddresses(folder: string): Promise<unknown[]> {
        const read = async (path: string) =>
            JSON.parse(await readFile(join(root, "_export", "kourou", folder, path), "utf8"));
        const source = await read("config/plugins/taxonomy.json");
        const names = await readdir(join(root, "_export", "kourou", folder));
        const bundle = await read(names.find((name) => name.startsWith("profile-bundle.")) ?? "");
        return [source.icons.spriteUrl, bundle.modules.taxonomy.icons.spriteUrl];
    }

    it.each([
        "../profiles/kourou/icons/sprite.svg",
        "./profiles/kourou/icons/sprite.svg",
        "/profiles/kourou/icons/sprite.svg",
    ])(
        "🔴 names the icon sprite from the page, whatever path the folder is under: %s",
        async (url) => {
            await addSites();
            await addSprite(url);
            const out = await exportSite();
            expect(out.ok, JSON.stringify(out)).toBe(true);
            const own = "profiles/kourou/icons/sprite.svg";
            expect(await spriteAddresses("profiles/kourou")).toEqual([own, own]);
        }
    );

    it("leaves the sprite's address as written in a profile exported alone, and one the folder does not hold", async () => {
        await addSites();
        await addSprite("../profiles/kourou/icons/sprite.svg");
        await exportProfile(root, { profile: "kourou", embed: "auto" }, fakeFetcher({}));
        const written = "../profiles/kourou/icons/sprite.svg";
        expect(await spriteAddresses("")).toEqual([written, written]);
        for (const other of [
            "../profiles/kourou/icons/absent.svg",
            "../profiles/other/icons/sprite.svg",
            "//icons.example.org/profiles/kourou/icons/sprite.svg",
            "https://icons.example.org/profiles/kourou/icons/sprite.svg",
        ]) {
            await addSprite(other);
            const out = await exportSite();
            expect(out.ok, JSON.stringify(out)).toBe(true);
            expect(await spriteAddresses("profiles/kourou")).toEqual([other, other]);
        }
    });

    it("names a raster layer's legend image from the page of the site", async () => {
        await addSites();
        const folder = join(root, "kourou", "layers", "sites");
        const file = join(folder, "sites_config.json");
        await writeFile(join(folder, "legend.svg"), "<svg/>", "utf8");
        const config = JSON.parse(await readFile(file, "utf8"));
        const { attribution, licence } = config.data;
        const raster = {
            kind: "wms",
            url: "https://wms.example.org/wms",
            layers: "relief",
            legendUrl: "../profiles/kourou/layers/sites/legend.svg",
        };
        delete config.styles;
        config.data = { attribution, licence, raster };
        await writeFile(file, JSON.stringify(config), "utf8");
        const out = await exportSite();
        expect(out.ok, JSON.stringify(out)).toBe(true);
        const site = join(root, "_export", "kourou", "profiles", "kourou");
        const names = await readdir(site);
        const read = async (path: string) => JSON.parse(await readFile(join(site, path), "utf8"));
        const bundle = await read(names.find((name) => name.startsWith("profile-bundle.")) ?? "");
        const own = "profiles/kourou/layers/sites/legend.svg";
        const source = await read("layers/sites/sites_config.json");
        expect(source.data.raster.legendUrl).toBe(own);
        expect(bundle.layerConfigs.sites.data.raster.legendUrl).toBe(own);
    });

    it("🔴 prepared offline, says that the page itself does not reopen without the network", async () => {
        await addSites();
        const offline = {};
        const readme = () => readFile(join(root, "_export", "kourou", "README.md"), "utf8");
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "auto", site: true, offline },
            fakeFetcher({}),
            () => served
        );
        expect(JSON.stringify(out)).toContain("this site has no service worker");
        expect(await readme()).toContain("This site has no service worker");
        expect(await readme()).not.toContain("The application must run its service worker");
        const alone = await exportProfile(
            root,
            { profile: "kourou", embed: "auto", offline },
            fakeFetcher({})
        );
        expect(JSON.stringify(alone)).not.toContain("service worker");
        expect(await readme()).toContain("The application must run its service worker");
    });

    it("🔴 refuses, and writes nothing, when a chunk a module imports is not installed", async () => {
        await addSites();
        await rm(join(served.core, "chunks", "geoleaf-chunk-b.js"));
        const out = await exportSite();
        expect(out).toMatchObject({
            ok: false,
            code: "site-incomplete",
            details: { missing: ["core/chunks/geoleaf-chunk-a.js → ./geoleaf-chunk-b.js"] },
        });
        await expect(readdir(join(root, "_export"))).rejects.toThrow();
    });

    it("refuses when the engine's worker or the page's script is not installed", async () => {
        await addSites();
        await rm(join(served.engine, "maplibre-gl-worker.mjs"));
        await rm(join(served.page, "site.js"));
        expect(await exportSite()).toMatchObject({
            ok: false,
            code: "site-incomplete",
            details: {
                missing: ["engine/maplibre-gl.mjs → ./maplibre-gl-worker.mjs", "site.js"],
            },
        });
    });

    it("refuses a profile that needs a plugin that is not installed", async () => {
        await addSites();
        const without = {
            ...served,
            plugins: new Map([...served.plugins].filter(([id]) => id !== "print")),
        };
        expect(await exportSite(without)).toMatchObject({
            ok: false,
            code: "plugin-missing",
            details: { missing: ["print"] },
        });
    });

    it("replaces a profile export by a site and back, removing what the other wrote", async () => {
        await addSites();
        const plain = () =>
            exportProfile(root, { profile: "kourou", embed: "auto" }, fakeFetcher({}));
        expect(await plain()).toMatchObject({ ok: true });
        expect(await exportSite()).toMatchObject({ ok: true });
        const asSite = await under(join(root, "_export", "kourou"));
        expect(asSite).toContain("index.html");
        expect(asSite).not.toContain("profile.json");
        expect(await plain()).toMatchObject({ ok: true });
        const asProfile = await under(join(root, "_export", "kourou"));
        expect(asProfile).toContain("profile.json");
        expect(asProfile.some((f) => f.startsWith("core/") || f === "index.html")).toBe(false);
    });
});

// The workshop's own judge of a server recipe, and the recipes it writes for its deliverables:
// one reader of the shared facts on each side. Resolved through the registry, which throws.
const REPO = resolve(__dirname, "../../../..");
const fromRepo = createRequire(join(REPO, "package.json"));
const workshop = fromRepo("./scripts/lib/server-contract.cjs") as {
    declaresMjsType(body: string): boolean;
    missingSecurityHeaders(body: string): string[];
    frameContradictions(body: string): string[];
    serverContractFiles(): Record<string, string>;
    REFUSED_PATHS: string[];
    SERVED_PATHS: string[];
    refusesPath(body: string, server: "nginx" | "apache", file: string): boolean;
    textsWithoutCharset(body: string, server: "nginx" | "apache"): string[];
};

/** A recipe without one of its lines. */
const without = (body: string, line: RegExp) =>
    body
        .split("\n")
        .filter((l) => !line.test(l))
        .join("\n");

describe("the server contract of a site", () => {
    const files = siteContract("default-src 'self'");
    const recipe = (name: string) => files.get(name) ?? "";

    it("is three files, written in the folder", () => {
        expect([...files.keys()]).toEqual(["SERVER.md", "nginx.conf.example", ".htaccess"]);
        for (const name of files.keys()) expect(recipe(name).length).toBeGreaterThan(200);
    });

    it("🔴 passes the workshop's own checks: the module type and the shared headers, on active lines", () => {
        for (const name of ["nginx.conf.example", ".htaccess"]) {
            expect(workshop.declaresMjsType(recipe(name)), name).toBe(true);
            expect(workshop.missingSecurityHeaders(recipe(name)), name).toEqual([]);
            // The judge bites: the same recipe without its lines fails it.
            expect(workshop.declaresMjsType(without(recipe(name), /mjs/)), name).toBe(false);
            expect(
                workshop.missingSecurityHeaders(without(recipe(name), /frame-ancestors/)),
                name
            ).toEqual(["Content-Security-Policy"]);
        }
    });

    it("🔴 says one framing rule: the two headers agree, and a recipe where they do not is caught", () => {
        for (const name of ["nginx.conf.example", ".htaccess"]) {
            expect(workshop.frameContradictions(recipe(name)), name).toEqual([]);
            // The judge bites: the rule the recipes shipped, one answer per browser.
            const split = recipe(name).replace(/(X-Frame-Options\s+")SAMEORIGIN/, "$1DENY");
            expect(split, name).not.toBe(recipe(name));
            expect(workshop.frameContradictions(split), name).toHaveLength(1);
        }
    });

    it.each([
        ["nginx.conf.example", "nginx", /location ~ .*well-known/],
        [".htaccess", "apache", /RedirectMatch .*well-known/],
    ] as const)(
        "🔴 %s refuses what the folder holds for its keeper, and nothing else",
        (...row) => {
            const [name, server, refusal] = row;
            const refused = (body: string, paths: string[]) =>
                paths
                    .map((file) => file.replace("SERVEUR.md", "SERVER.md"))
                    .filter((file) => workshop.refusesPath(body, server, file));
            expect(refused(recipe(name), workshop.REFUSED_PATHS)).toHaveLength(
                workshop.REFUSED_PATHS.length
            );
            expect(refused(recipe(name), workshop.SERVED_PATHS)).toEqual([]);
            // The judge bites: without that line, a deposited clone serves its history.
            expect(refused(without(recipe(name), refusal), [".git/config"])).toEqual([]);
        }
    );

    it.each([
        ["nginx.conf.example", "nginx", /charset_types/],
        [".htaccess", "apache", /AddCharset/],
    ] as const)("🔴 %s names the character set of every text", (name, server, line) => {
        expect(workshop.textsWithoutCharset(recipe(name), server)).toEqual([]);
        expect(
            workshop.textsWithoutCharset(without(recipe(name), line), server).length
        ).toBeGreaterThan(5);
    });

    it("writes the directives the workshop's deliverables carry, line for line", () => {
        const shipped = workshop.serverContractFiles();
        const active = (body: string) =>
            body
                .split("\n")
                .map((l) => l.trim())
                .filter((l) => l !== "" && !l.startsWith("#"));
        const shared =
            /^(?:[\w/+-]+ (?:mjs|geojson);|AddType \S+ \.(?:mjs|geojson)$|add_header X-|Header always set X-)/;
        for (const name of ["nginx.conf.example", ".htaccess"]) {
            const theirs = new Set(active(shipped[name] ?? ""));
            const ours = active(recipe(name)).filter((l) => shared.test(l));
            expect(ours.length, name).toBeGreaterThanOrEqual(4);
            for (const line of ours) expect(theirs.has(line), `${name}: ${line}`).toBe(true);
        }
    });

    it("says in words what blocks, what a page cannot set, and that a file:// page stays empty", () => {
        const text = recipe("SERVER.md");
        expect(text).toContain("`text/javascript`");
        expect(text).toContain("engine/maplibre-gl.mjs");
        expect(text).toContain("frame-ancestors 'self'");
        expect(text).toContain("file://");
        expect(text).toContain("python3 -m http.server");
    });
});

describe("the licences and the weight of a site", () => {
    const folder = () => join(root, "_export", "kourou");

    it("joins the licences of the code copied, package by package, and of no other", async () => {
        await addSites();
        await exportSite();
        const text = await readFile(join(folder(), "THIRD_PARTY_LICENSES.txt"), "utf8");
        expect(text).toContain("maplibre-gl 6.0.0-test");
        expect(text).toContain("BSD-3-Clause, test text");
        expect(text).toContain("@geoleaf/core 3.0.0-test");
        expect(text).toContain("What the core embeds, test text");
        expect(text).toContain("@geoleaf-plugins/print 1.2.3-test");
        expect(text).toContain("a PDF library, test text");
        expect(text).not.toContain("table");
    });

    it("🔴 refuses to copy the code of a package that ships no licence", async () => {
        await addSites();
        await rm(join(served.engine, "..", "LICENSE.txt"));
        expect(await exportSite()).toMatchObject({
            ok: false,
            code: "site-incomplete",
            details: { missing: ["maplibre-gl → LICENSE"] },
        });
        await expect(readdir(join(root, "_export"))).rejects.toThrow();
    });

    it("says what the folder weighs, in the answer and in the README", async () => {
        await addSites();
        const out = await exportSite();
        const files = (await under(folder())).filter(
            (f) => f !== "README.md" && f !== ".geoleaf-export.json"
        );
        let bytes = 0;
        for (const f of files) bytes += (await stat(join(folder(), f))).size;
        expect(out).toMatchObject({ ok: true, data: { site: { bytes, files: files.length } } });
        const readme = await readFile(join(folder(), "README.md"), "utf8");
        expect(readme).toContain(
            `${Math.max(1, Math.round(bytes / 1000))} kB in ${files.length} files`
        );
        expect(readme).toContain("`SERVER.md`");
        expect(readme).toContain("file://");
        expect(readme).toContain("`THIRD_PARTY_LICENSES.txt`");
    });
});

describe("every refusal of export_profile applies to a site", () => {
    const layerConfig = () => join(root, "kourou/layers/sites/sites_config.json");
    const rewrite = async (change: (text: string) => string) =>
        writeFile(layerConfig(), change(await readFile(layerConfig(), "utf8")), "utf8");
    const linked = () =>
        addLayerTo(root, {
            profile: "kourou",
            layer: "sites",
            label: "Sites",
            licence: "ODbL-1.0",
            attribution: "© OpenStreetMap contributors",
            source: { kind: "geojson", url: "https://data.example.org/sites.geojson" },
        });

    const CASES: ReadonlyArray<[string, string, () => Promise<unknown>]> = [
        [
            "a layer without its credit",
            "missing-credit",
            async () => {
                await addSites();
                await rewrite((t) => t.replace(/"licence":\s*"[^"]*",?/, ""));
            },
        ],
        [
            "a licence that forbids copying",
            "licence-forbids-embedding",
            () =>
                addSites("Sites").then(() =>
                    rewrite((t) => t.replace("ODbL-1.0", "All rights reserved"))
                ),
        ],
        [
            "a key in an address",
            "key-in-address",
            () =>
                linked().then(() =>
                    rewrite((t) => t.replace("sites.geojson", "sites.geojson?apikey=secret123"))
                ),
        ],
        [
            "a user name and a password in an address",
            "credentials-in-address",
            () =>
                linked().then(() =>
                    rewrite((t) =>
                        t.replace("https://data.example.org", "https://user:pw@data.test")
                    )
                ),
        ],
        [
            "an address no visitor reaches",
            "unsafe-address",
            () =>
                linked().then(() =>
                    rewrite((t) => t.replace("https://data.example.org", "http://localhost:8080"))
                ),
        ],
        [
            "an invalid profile",
            "invalid-profile",
            () =>
                addSites().then(() =>
                    rewrite((t) => JSON.stringify({ ...JSON.parse(t), geometryType: 42 }))
                ),
        ],
    ];

    it.each(CASES)(
        "%s: %s, with and without site, and nothing written",
        async (_what, code, arrange) => {
            await arrange();
            const plain = await exportProfile(
                root,
                { profile: "kourou", embed: "none" },
                fakeFetcher({})
            );
            const asSite = await exportProfile(
                root,
                { profile: "kourou", embed: "none", site: true },
                fakeFetcher({}),
                () => served
            );
            expect(plain, JSON.stringify(plain)).toMatchObject({ ok: false, code });
            expect(asSite).toEqual(plain);
            await expect(readdir(join(root, "_export"))).rejects.toThrow();
        }
    );

    it("the packages are not even resolved for an export that is refused", async () => {
        await addSites();
        await rewrite((t) => t.replace("ODbL-1.0", "All rights reserved"));
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none", site: true },
            fakeFetcher({}),
            () => {
                throw new Error("resolved");
            }
        );
        expect(out).toMatchObject({ ok: false, code: "licence-forbids-embedding" });
    });
});

describe("what an adverse reading of the site found", () => {
    const folder = () => join(root, "_export", "kourou");
    const POLICY = "default-src 'self'; connect-src 'self' https://tiles.example.org";

    it("🔴 the recipes set the page's whole policy as a header: a worker takes its own answer's", () => {
        const files = siteContract(POLICY);
        expect(files.get("nginx.conf.example")).toContain(
            `add_header Content-Security-Policy "${POLICY}; frame-ancestors 'self'" always;`
        );
        expect(files.get(".htaccess")).toContain(
            `Header always set Content-Security-Policy "${POLICY}; frame-ancestors 'self'"`
        );
        expect(files.get("SERVER.md")).toContain("worker");
        // What would close the directive's quotes, or name an nginx variable, is never written.
        for (const bad of ['a"; b', "a$host", "a\nb"]) expect(() => siteContract(bad)).toThrow();
    });

    it("🔴 an exported site's header policy is its page's, word for word", async () => {
        await addSites();
        expect(await exportSite()).toMatchObject({ ok: true });
        const page = await readFile(join(folder(), "index.html"), "utf8");
        const meta = (/Content-Security-Policy" content="([^"]*)"/.exec(page)?.[1] ?? "").replace(
            /&#39;/g,
            "'"
        );
        expect(meta).toContain("connect-src 'self' https://");
        for (const name of ["nginx.conf.example", ".htaccess"]) {
            expect(await readFile(join(folder(), name), "utf8"), name).toContain(
                `Content-Security-Policy "${meta}; frame-ancestors 'self'"`
            );
        }
    });

    it("🔴 the recipes type the files of a profile no server knows, none as a document", () => {
        const files = siteContract(POLICY);
        const nginx = files.get("nginx.conf.example") ?? "";
        const apache = files.get(".htaccess") ?? "";
        // `.txt` is left to the host: every server types it, and nginx warns on a second declaration.
        for (const extension of ["qml", "md"]) {
            expect(nginx).toMatch(new RegExp(`text/plain [^;]*\\b${extension}\\b[^;]*;`));
            expect(apache).toMatch(new RegExp(`AddType text/plain [^\\n]*\\.${extension}\\b`));
        }
        expect(nginx).toMatch(/application\/octet-stream [^;]*\bfgb\b/);
        expect(apache).toMatch(/AddType application\/octet-stream [^\n]*\.fgb\b/);
    });

    it("🔴 a file the user put where the site writes stops the export, and is left as it was", async () => {
        await addSites();
        expect(
            await exportProfile(root, { profile: "kourou", embed: "auto" }, fakeFetcher({}))
        ).toMatchObject({ ok: true });
        await writeFile(join(folder(), "index.html"), "my own page", "utf8");
        const out = await exportSite();
        expect(out, JSON.stringify(out)).toMatchObject({ ok: false, code: "unknown-files" });
        expect(JSON.stringify(out)).toContain("index.html");
        expect(await readFile(join(folder(), "index.html"), "utf8")).toBe("my own page");
        expect(await under(folder())).not.toContain("site.js");
    });

    it("🔴 a manifest that lists a hidden file does not have it removed", async () => {
        await addSites();
        expect(await exportSite()).toMatchObject({ ok: true });
        await mkdir(join(folder(), ".git"), { recursive: true });
        await writeFile(join(folder(), ".git", "config"), "mine", "utf8");
        const manifest = join(folder(), ".geoleaf-export.json");
        const listed = JSON.parse(await readFile(manifest, "utf8")) as { files: string[] };
        listed.files.push(".git/config");
        await writeFile(manifest, JSON.stringify(listed), "utf8");
        const out = await exportSite();
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        expect(await readFile(join(folder(), ".git", "config"), "utf8")).toBe("mine");
    });

    it("🔴 a link among the exported files stops the export before anything moves", async () => {
        await addSites();
        expect(await exportSite()).toMatchObject({ ok: true });
        await writeFile(join(root, "target.txt"), "kept", "utf8");
        await rm(join(folder(), "site.css"));
        await symlink(join(root, "target.txt"), join(folder(), "site.css"));
        const out = await exportSite();
        expect(out, JSON.stringify(out)).toMatchObject({ ok: false });
        expect(await readFile(join(root, "target.txt"), "utf8")).toBe("kept");
        expect(await readdir(join(root, "_export"))).toEqual(["kourou"]);
        // The link removed by its owner, the next export goes through.
        await rm(join(folder(), "site.css"));
        expect(await exportSite()).toMatchObject({ ok: true });
        expect(await readdir(join(root, "_export"))).toEqual(["kourou"]);
    });

    it("🔴 the editor is not published: a profile that configures it gets a site without it", async () => {
        await addSites();
        await mkdir(join(root, "kourou", "config", "plugins"), { recursive: true });
        await writeFile(join(root, "kourou", "config", "plugins", "studio.json"), "{}", "utf8");
        const out = await exportSite();
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { site: { leftOut: ["studio"] } },
        });
        expect(await readFile(join(folder(), "index.html"), "utf8")).not.toContain("studio");
        expect((await under(folder())).filter((f) => f.startsWith("plugins/studio"))).toEqual([]);
    });

    it("the README says which files the map does not read", async () => {
        await addSites();
        await exportSite();
        expect(await readFile(join(folder(), "README.md"), "utf8")).toMatch(
            /`\.geoleaf-export\.json`[^\n]*not read by the map/
        );
    });
});
