#!/usr/bin/env node
/**
 * A site exported by the MCP server, opened in a real browser.
 *
 * What no unit suite sees: the folder `export_profile` writes with `site: true` starting the map
 * with nothing but its own files — the BUILT engine, core and plugins it copied, the profile it
 * holds, the policy its page carries. The server runs in this process and an MCP client of the
 * SDK calls its tools, as in `probe-mcp-preview.mjs`; then the server is left alone: Chromium
 * reads the folder from the disk, through a route that answers like a static host. No HTTP
 * server is started for the site.
 *
 * The site is opened at the root of a host and under a path — one that holds `/demo/`, which the
 * core reads as a hint when a page does not name its profiles' folder. Under each, the map starts,
 * a click on a feature opens its card, and the export button downloads a real PDF.
 *
 * The route answers with the headers the folder's own Apache recipe asks of a host, read from the
 * folder: the page's policy then holds the workers too, as on a host that follows the recipe, and
 * a policy too tight for the engine's worker would show here.
 *
 * Then a phone: the same folder on a small touch screen — start, a finger that moves the map, two
 * that zoom it, a tap that opens a card — and what the visit transferred.
 *
 * It VALIDATES, it does not guard: it needs the package built (`npx turbo run build
 * --filter=@geoleaf/mcp`) and a browser. No request leaves the machine: a tile asked of another
 * host is answered with a blank image — so that a policy that forbade the basemap's host would
 * show on the console — and anything else is aborted.
 *
 * A folder already exported and deposited on a real host is probed the same way with `--folder`
 * and `--host`: nothing is exported, and the requests to that host go to it — its own types and
 * headers are then what the browser gets. The folder is expected at the root of the host and
 * under `/cartes/demo/vacances/`.
 *
 * Usage:  node scripts/probe-mcp-site.mjs [--shots <folder>] [--keep] [--no-pdf]
 *         node scripts/probe-mcp-site.mjs --folder <exported> --host <origin> [--shots …]
 *         --shots writes captures of the page, desktop and phone sizes.
 *         --keep leaves the exported folder in place and prints where it is.
 *         --no-pdf skips the PDF export, the slow part.
 * Exit:   0 = every check passed · 1 = at least one failed
 */

import { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

import { chromium, devices } from "@playwright/test";

import { SOFTWARE_GL_ARGS } from "../e2e/helpers/launch-options.ts";

// The package from the registry, never a hard-coded path: `byName` throws if it moved.
const registry = createRequire(import.meta.url)("./lib/packages.cjs");
const MCP = registry.byName("@geoleaf/mcp");
if (MCP === undefined) throw new Error("the @geoleaf/mcp package is not in the workspace registry");
const fromMcp = createRequire(join(MCP.absDir, "package.json"));
const { Client, StreamableHTTPClientTransport } = await import(
    pathToFileURL(fromMcp.resolve("@modelcontextprotocol/client")).href
);
const { startServer } = await import(pathToFileURL(join(MCP.absDir, "dist", "index.js")).href);

const flag = (name) => process.argv.includes(name);
const shotsAt = process.argv.indexOf("--shots");
const SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
const valueOf = (name) => {
    const at = process.argv.indexOf(name);
    return at > 0 ? (process.argv[at + 1] ?? null) : null;
};
/** A folder exported earlier, and the real host it is deposited on. */
const FOLDER = valueOf("--folder");
const LIVE = valueOf("--host");

/** The host the site is "deposited" on: it resolves nowhere, the route answers for it. */
const HOST = LIVE ?? "https://site.geoleaf.test";
/** The paths it is opened under. */
const BASES = ["/", "/cartes/demo/vacances/"];
const TITLE = "Probe points & places";

/** What a static host answers for each extension: the server contract of the folder. */
const TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".geojson": "application/geo+json",
};

/** A transparent 1×1 PNG: what every basemap tile is answered with. */
const BLANK_TILE = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64"
);

const results = [];
const check = (name, ok, detail = "") => {
    results.push({ name, ok });
    console.log(`${ok ? "  ✓" : "  ✗"} ${name}${ok || !detail ? "" : `\n      → ${detail}`}`);
};

function points() {
    const features = [0, 1, 2, 3, 4].map((i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [2.35 + i * 0.01, 48.85 + i * 0.005] },
        properties: { name: `Point ${i}`, about: `About ${i}` },
    }));
    return JSON.stringify({ type: "FeatureCollection", features });
}

async function call(client, name, args) {
    const result = await client.callTool({ name, arguments: args });
    const text = result.content.find((c) => c.type === "text")?.text ?? "{}";
    try {
        return { ...result, json: JSON.parse(text) };
    } catch {
        return { ...result, json: { refusal: text } };
    }
}

/** Every file of a folder, by its path relative to it. */
async function filesUnder(dir, prefix = "") {
    const out = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const path = `${prefix}${entry.name}`;
        if (entry.isDirectory()) out.push(...(await filesUnder(join(dir, entry.name), `${path}/`)));
        else out.push(path);
    }
    return out;
}

/** Writes the profile through the server's tools, and exports it as a site. */
async function exportSite(client) {
    const added = await call(client, "add_layer", {
        profile: "probe",
        layer: "points",
        label: "Points",
        licence: "CC-BY-4.0",
        attribution: "GeoLeaf probe",
        source: { kind: "prepared", file: "points.geojson" },
    });
    check("add_layer writes the profile", added.isError !== true, JSON.stringify(added.json));
    const view = await call(client, "set_view", {
        profile: "probe",
        bounds: { west: 2.3, south: 48.82, east: 2.44, north: 48.9 },
    });
    check("set_view frames the points", view.isError !== true, JSON.stringify(view.json));
    const fields = await call(client, "set_fields", {
        profile: "probe",
        layer: "points",
        title: "name",
    });
    check(
        "set_fields names the card's title",
        fields.isError !== true,
        JSON.stringify(fields.json)
    );
    const titled = await call(client, "set_map", { profile: "probe", title: TITLE });
    check("set_map names the map", titled.isError !== true, JSON.stringify(titled.json));
    const exported = await call(client, "export_profile", { profile: "probe", site: true });
    check(
        "export_profile writes a site",
        exported.isError !== true && exported.json.site?.page === "_export/probe/index.html",
        JSON.stringify(exported.json).slice(0, 600)
    );
    return exported.json;
}

/** What the folder holds, read from the disk. */
async function checkFolder(folder, exported) {
    const files = await filesUnder(folder);
    const has = (path) => files.includes(path);
    check(
        "the folder holds the page, the engine, the core and the profile",
        [
            "index.html",
            "site.js",
            "site.css",
            "engine/maplibre-gl.mjs",
            "core/geoleaf.esm.js",
        ].every(has) && has("profiles/probe/profile.json"),
        files.slice(0, 40).join(" ")
    );
    const stray = files.filter((f) => /\.(?:map|d\.ts|ts)$/.test(f) || /-dev\./.test(f));
    check("no source map, type or development build", stray.length === 0, stray.join(" "));
    const plugins = [
        ...new Set(files.filter((f) => f.startsWith("plugins/")).map((f) => f.split("/")[1])),
    ];
    check(
        "only the plugins the profile needs",
        JSON.stringify(plugins.sort()) === JSON.stringify([...(exported.plugins ?? [])].sort()),
        `copied ${plugins.join(",")} — needed ${(exported.plugins ?? []).join(",")}`
    );
    const page = await readFile(join(folder, "index.html"), "utf8");
    check(
        "the page carries its title, escaped, and a policy without unsafe sources",
        page.includes("<title>Probe points &amp; places</title>") &&
            /http-equiv="Content-Security-Policy"/.test(page) &&
            !/unsafe-/.test(page),
        page.slice(0, 500)
    );
    let bytes = 0;
    for (const f of files) bytes += (await stat(join(folder, f))).size;
    console.log(`    ${files.length} files, ${(bytes / 1024).toFixed(0)} kB`);
    return files;
}

/** The headers the folder's own Apache recipe asks of a host, by lower-case name. */
async function recipeHeaders(folder) {
    const recipe = await readFile(join(folder, ".htaccess"), "utf8");
    const headers = {};
    for (const [, name, value] of recipe.matchAll(/^\s*Header always set (\S+) "([^"]*)"$/gm)) {
        headers[name.toLowerCase()] = value;
    }
    check(
        "the folder's recipe sends the page's policy on every file",
        /connect-src/.test(headers["content-security-policy"] ?? ""),
        JSON.stringify(headers)
    );
    return headers;
}

/** Opens the site under a base path; returns the page, its console and what the host lacked. */
async function open(browser, folder, base, headers, options = {}) {
    const context = await browser.newContext({ serviceWorkers: "block", ...options });
    const notFound = [];
    const aborted = [];
    const tiles = new Set();
    const sent = { files: 0, bytes: 0, gzip: 0 };
    await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== HOST) {
            if (/\.png$/.test(url.pathname)) {
                tiles.add(url.origin);
                return route.fulfill({
                    status: 200,
                    body: BLANK_TILE,
                    headers: { "content-type": "image/png", "access-control-allow-origin": "*" },
                });
            }
            aborted.push(url.href);
            return route.abort();
        }
        // A real host answers for itself: its types and its headers are what is probed.
        if (LIVE !== null) return route.continue();
        if (!url.pathname.startsWith(base)) {
            notFound.push(url.pathname);
            return route.fulfill({ status: 404, body: "" });
        }
        const rel = decodeURIComponent(url.pathname.slice(base.length)) || "index.html";
        if (rel.includes("..")) return route.fulfill({ status: 404, body: "" });
        try {
            const body = await readFile(join(folder, rel));
            sent.files++;
            sent.bytes += body.length;
            sent.gzip += gzipSync(body).length;
            return route.fulfill({
                status: 200,
                body,
                headers: {
                    ...headers,
                    "content-type": TYPES[extname(rel)] ?? "application/octet-stream",
                },
            });
        } catch {
            notFound.push(url.pathname);
            return route.fulfill({ status: 404, body: "" });
        }
    });
    const page = await context.newPage();
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("response", (r) => {
        if (LIVE === null || !r.url().startsWith(HOST)) return;
        sent.files++;
        if (r.status() >= 400) notFound.push(`${r.status()} ${new URL(r.url()).pathname}`);
    });
    await page.goto(`${HOST}${base}`);
    return { context, page, errors, notFound, aborted, tiles, sent };
}

/** The native map of the page, for what only it knows. */
const view = (page) =>
    page.evaluate(() => {
        const map = Reflect.get(window, "GeoLeaf").Core.getMap().getNativeMap();
        const rect = map.getCanvas().getBoundingClientRect();
        const p = map.project([2.35, 48.85]);
        const c = map.getCenter();
        return {
            x: rect.left + p.x,
            y: rect.top + p.y,
            zoom: map.getZoom(),
            lng: c.lng,
            lat: c.lat,
        };
    });

/** A click on the first point opens its card, titled with the data's name. */
async function checkCard(page, base, tap = false) {
    const at = await view(page);
    if (tap) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
    const popup = page.locator(".gl-poi-popup").first();
    const opened = await popup.waitFor({ state: "visible", timeout: 10_000 }).then(
        () => true,
        () => false
    );
    const text = opened ? ((await popup.textContent()) ?? "") : "";
    check(
        `under ${base}: a ${tap ? "tap" : "click"} on a feature opens its card`,
        opened && text.includes("Point 0"),
        text.slice(0, 200)
    );
    await page.keyboard.press("Escape");
}

/** The export button, an extent drawn across the map, and the PDF the browser receives. */
async function checkPdf(page, base) {
    const button = page
        .getByRole("button", { name: /Print \/ Export|Imprimer \/ Exporter/ })
        .first();
    if (!(await button.isVisible().catch(() => false))) {
        check(`under ${base}: the export button is on the map`, false);
        return;
    }
    await button.click();
    await page.locator(".gl-emprise-overlay").waitFor({ state: "visible", timeout: 10_000 });
    await page.evaluate(() => {
        Reflect.set(window, "__glPreviewReady", false);
        document.addEventListener(
            "geoleaf:print:preview:ready",
            () => Reflect.set(window, "__glPreviewReady", true),
            { once: true }
        );
    });
    const canvas = await page.locator("canvas.maplibregl-canvas").first().boundingBox();
    const pt = (fx, fy) => [canvas.x + fx * canvas.width, canvas.y + fy * canvas.height];
    await page.mouse.move(...pt(0.3, 0.3));
    await page.mouse.down();
    await page.mouse.move(...pt(0.5, 0.5));
    await page.mouse.move(...pt(0.7, 0.7));
    await page.mouse.up();
    await page.locator(".gl-emprise-ok").click({ timeout: 10_000 });
    await page.locator("#gl-print-modal").waitFor({ state: "visible", timeout: 10_000 });
    await page.waitForFunction(() => Reflect.get(window, "__glPreviewReady") === true, null, {
        timeout: 240_000,
    });
    const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 120_000 }),
        page.locator(".gl-print-btn--pdf").click(),
    ]);
    const path = await download.path();
    const bytes = path === null ? Buffer.alloc(0) : await readFile(path);
    check(
        `under ${base}: the export button downloads a PDF, a real one`,
        bytes.length > 10_000 && bytes.subarray(0, 4).toString("latin1") === "%PDF",
        `${download.suggestedFilename()} ${bytes.length} bytes`
    );
    if (SHOTS !== null) await download.saveAs(join(SHOTS, "site-export.pdf"));
}

/** Touch points sent as a browser receives them from a screen. */
async function touch(session, type, points) {
    await session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
}

/** The site on a phone: start, one finger moves the map, two zoom it, a tap opens a card. */
async function checkPhone(browser, folder, headers) {
    const site = await open(browser, folder, "/", headers, { ...devices["Pixel 7"] });
    const { page } = site;
    const drawn = await page
        .waitForFunction(
            () => Reflect.get(window, "GeoLeaf")?.Layers?.getFeatureCount?.("points") === 5,
            null,
            { timeout: 30_000 }
        )
        .then(() => true)
        .catch(() => false);
    check("on a phone: the map draws the five points", drawn);
    if (!drawn) return site;
    await page.waitForTimeout(1500);
    const loaded = { ...site.sent };
    const wide = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    check("on a phone: the page is as wide as the screen, no more", !wide);
    // The card first, while the opening view still frames the points; the gestures move them out.
    if (SHOTS !== null) await page.screenshot({ path: join(SHOTS, "site-phone.png") });
    await checkCard(page, "/ on a phone", true);
    const session = await site.context.newCDPSession(page);
    const size = page.viewportSize() ?? { width: 400, height: 800 };
    const [cx, cy] = [size.width / 2, size.height / 2];
    const before = await view(page);
    await touch(session, "touchStart", [[cx, cy + 120]]);
    for (let i = 1; i <= 8; i++) await touch(session, "touchMove", [[cx - i * 12, cy + 120]]);
    await touch(session, "touchEnd", []);
    await page.waitForTimeout(800);
    const moved = await view(page);
    check(
        "on a phone: a finger moves the map",
        Math.abs(moved.lng - before.lng) > 1e-4,
        `${before.lng} → ${moved.lng}`
    );
    const pair = (d) => [
        [cx - d, cy + 120],
        [cx + d, cy + 120],
    ];
    await touch(session, "touchStart", pair(30));
    for (let i = 1; i <= 8; i++) await touch(session, "touchMove", pair(30 + i * 12));
    await touch(session, "touchEnd", []);
    await page.waitForTimeout(800);
    const zoomed = await view(page);
    check(
        "on a phone: two fingers zoom the map",
        zoomed.zoom > moved.zoom + 0.2,
        `${moved.zoom} → ${zoomed.zoom}`
    );
    check("on a phone: no error on the console", site.errors.length === 0, site.errors.join(" | "));
    const kb = (n) => `${(n / 1024).toFixed(0)} kB`;
    console.log(
        `    phone, first visit: ${loaded.files} files, ${kb(loaded.bytes)} as stored, ${kb(loaded.gzip)} once a host compresses them (gzip)`
    );
    return site;
}

/** The map starts and draws the profile's layer. */
async function checkBoot(browser, folder, base, headers) {
    const site = await open(browser, folder, base, headers);
    const { page } = site;
    const drawn = await page
        .waitForFunction(
            () => Reflect.get(window, "GeoLeaf")?.Layers?.getFeatureCount?.("points") === 5,
            null,
            {
                timeout: 30_000,
            }
        )
        .then(() => true)
        .catch(() => false);
    const banner = await page.locator("#gl-site-banner").textContent();
    check(`under ${base}: the map draws the five points`, drawn, `banner: ${banner}`);
    check(
        `under ${base}: every file asked for is in the folder`,
        site.notFound.length === 0,
        site.notFound.join(" ")
    );
    await page.waitForFunction(() => document.querySelector(".maplibregl-canvas") !== null);
    await page.waitForTimeout(1500);
    check(
        `under ${base}: no error on the console, the policy lets the basemap through`,
        site.errors.length === 0 && site.tiles.size > 0,
        `${site.errors.join(" | ").slice(0, 600)} — tiles from ${[...site.tiles].join(",")} — aborted ${site.aborted.slice(0, 5).join(",")}`
    );
    check(
        `under ${base}: the page keeps its title and language`,
        (await page.title()) === TITLE && (await page.locator("html").getAttribute("lang")) !== "",
        await page.title()
    );
    return site;
}

/** A folder deposited on a real host: the same checks, the host answering. */
async function runLive(folder) {
    const browser = await chromium.launch({ args: SOFTWARE_GL_ARGS });
    try {
        await probe(browser, folder);
    } finally {
        await browser.close();
    }
}

/** The checks of a folder in a browser: each base path, then a phone. */
async function probe(browser, folder) {
    const headers = await recipeHeaders(folder);
    if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
    for (const base of BASES) {
        const site = await checkBoot(browser, folder, base, headers);
        if (SHOTS !== null && base === "/") {
            await site.page.screenshot({ path: join(SHOTS, "site-desktop.png") });
        }
        await checkCard(site.page, base);
        if (!flag("--no-pdf")) await checkPdf(site.page, base);
        check(
            `under ${base}: still no error on the console after the gestures`,
            site.errors.length === 0,
            site.errors.join(" | ").slice(0, 600)
        );
        await site.context.close();
    }
    await (await checkPhone(browser, folder, headers)).context.close();
}

async function run() {
    const root = await mkdtemp(join(tmpdir(), "geoleaf-mcp-site-"));
    await mkdir(join(root, "_prepared"));
    await writeFile(join(root, "_prepared", "points.geojson"), points(), "utf8");
    const token = randomBytes(32).toString("base64url");
    process.env["GEOLEAF_MCP_TOKEN"] = token;
    const server = await startServer(["--root", root, "--http", "0"]);
    const client = new Client({ name: "probe", version: "0" });
    const requestInit = { headers: { Authorization: `Bearer ${token}` } };
    await client.connect(new StreamableHTTPClientTransport(new URL(server.url), { requestInit }));
    const exported = await exportSite(client);
    // The site must start with its server gone: nothing of it is asked for from here on.
    await client.close();
    await server.close();
    const folder = join(root, "_export", "probe");
    const browser = await chromium.launch({ args: SOFTWARE_GL_ARGS });
    try {
        await checkFolder(folder, exported);
        await probe(browser, folder);
    } finally {
        await browser.close();
        if (flag("--keep")) console.log(`  kept: ${folder}`);
        else await rm(root, { recursive: true, force: true });
    }
}

if (FOLDER !== null && LIVE !== null) await runLive(FOLDER);
else await run();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed === 0 ? 0 : 1);
