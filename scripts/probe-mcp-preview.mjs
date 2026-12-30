#!/usr/bin/env node
/**
 * The MCP server's preview, end to end, in a real browser.
 *
 * What no unit suite sees: the page booting the BUILT core and engine served by the package, the
 * opening code traded once, the map drawing what the profile declares, a capture taken from the
 * WebGL canvas, a style repainted in place, a reload on a new profile. The server runs in this
 * process (`startServer` from the built package, HTTP on 127.0.0.1); an MCP client of the SDK
 * calls its tools; Chromium opens the URL the tool hands back.
 *
 * It VALIDATES, it does not guard: it needs the package built (`npx turbo run build
 * --filter=@geoleaf/mcp`) and a browser. The guards of the channel are unit tests of the package.
 * Requests to any host but the preview are aborted: the probe reads no third-party tile.
 *
 * Usage:  node scripts/probe-mcp-preview.mjs [--shots <folder>]
 *         --shots writes captures of the page in light, dark and phone sizes.
 * Exit:   0 = every check passed · 1 = at least one failed
 */

import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { chromium } from "@playwright/test";

import { SOFTWARE_GL_ARGS } from "../e2e/helpers/launch-options.ts";
import { openPane } from "../e2e/helpers/shell.ts";

// The package from the registry, never a hard-coded path: `byName` throws if it moved. The SDK's
// client is a dev dependency of the server, so it is resolved there, at its owner — not through
// whatever copy the root happens to hoist.
const registry = createRequire(import.meta.url)("./lib/packages.cjs");
const MCP = registry.byName("@geoleaf/mcp");
if (MCP === undefined) throw new Error("the @geoleaf/mcp package is not in the workspace registry");
const fromMcp = createRequire(join(MCP.absDir, "package.json"));
const { Client, StreamableHTTPClientTransport } = await import(
    pathToFileURL(fromMcp.resolve("@modelcontextprotocol/client")).href
);
const { startServer } = await import(pathToFileURL(join(MCP.absDir, "dist", "index.js")).href);

const shotsAt = process.argv.indexOf("--shots");
const SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;

/** A label that would run if the page rendered it as markup. */
const HOSTILE_LABEL = '<img src=x onerror="window.__glPwned=1">';
/** A link that would run if the page made an anchor of it. */
// Built in two pieces: the probe writes it into data, it never runs it.
const HOSTILE_LINK = ["java", "script:window.__glPwned=2"].join("");

const results = [];
const check = (name, ok, detail = "") => {
    results.push({ name, ok });
    console.log(`${ok ? "  ✓" : "  ✗"} ${name}${ok || !detail ? "" : `\n      → ${detail}`}`);
};

/** Five points around a centre, one of them labelled with markup. */
function points() {
    const features = [0, 1, 2, 3, 4].map((i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [2.35 + i * 0.01, 48.85 + i * 0.005] },
        properties: {
            name: i === 0 ? HOSTILE_LABEL : `Point ${i}`,
            about: i === 0 ? HOSTILE_LABEL : `About ${i}`,
            site: i === 0 ? HOSTILE_LINK : `https://example.org/${i}`,
        },
    }));
    return JSON.stringify({ type: "FeatureCollection", features });
}

async function call(client, name, args) {
    const result = await client.callTool({ name, arguments: args });
    const text = result.content.find((c) => c.type === "text")?.text ?? "{}";
    // A refusal of the arguments by the protocol is a sentence, not a JSON answer.
    try {
        return { ...result, json: JSON.parse(text) };
    } catch {
        return { ...result, json: { refusal: text } };
    }
}

/** Whether the page holds markup made of a hostile text, a script link, or ran either. */
const injected = (page) =>
    page.evaluate(() => ({
        img: document.querySelectorAll('img[src="x"]').length,
        scriptLinks: [...document.querySelectorAll("a[href]")].filter((a) =>
            /^\s*javascript:/i.test(a.getAttribute("href") ?? "")
        ).length,
        ran: Reflect.get(window, "__glPwned") ?? null,
    }));
const clean = (found) => found.img === 0 && found.scriptLinks === 0 && found.ran === null;

/** Calls diagnose_boot until the page answers in the given state, or gives up. */
async function waitForPage(client, want, tries = 40) {
    for (let i = 0; i < tries; i++) {
        const out = await call(client, "diagnose_boot", { profile: "probe" });
        if (out.json.page?.state === want) return out;
        await new Promise((r) => setTimeout(r, 500));
    }
    return call(client, "diagnose_boot", { profile: "probe" });
}

async function shoot(context, url, name, options = {}) {
    const page = await context.newPage(options);
    await page.goto(url);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
    await page.close();
}

/**
 * Turns the layer manager on, as the user would in their folder: the profile the tools write does
 * not show it, and the hostile label must be on screen for its check to mean anything.
 */
/** What the tools are given where the probe wants a hostile text: they refuse markup in a text the map shows. */
const PLAIN_LABEL = "Probe plain label";

/**
 * Makes the profile one written elsewhere: every text the tools wrote as {@link PLAIN_LABEL}
 * becomes the hostile label, in the files themselves. The tools refuse such a text; a profile
 * copied from a third party can still hold it, and the page must show it as text.
 */
async function plantHostileLabel(root) {
    const plain = JSON.stringify(PLAIN_LABEL).slice(1, -1);
    const hostile = JSON.stringify(HOSTILE_LABEL).slice(1, -1);
    let planted = 0;
    for (const entry of await readdir(join(root, "probe"), {
        recursive: true,
        withFileTypes: true,
    })) {
        if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
        const path = join(entry.parentPath, entry.name);
        const text = await readFile(path, "utf8");
        if (!text.includes(plain)) continue;
        await writeFile(path, text.split(plain).join(hostile), "utf8");
        planted++;
    }
    return planted;
}

async function showLayerManager(root) {
    const path = join(root, "probe", "config", "core", "ui.json");
    const ui = JSON.parse(await readFile(path, "utf8"));
    ui.ui = { ...ui.ui, showLayerManager: true };
    await writeFile(path, JSON.stringify(ui, null, 2), "utf8");
}

async function run() {
    const root = await mkdtemp(join(tmpdir(), "geoleaf-mcp-probe-"));
    await mkdir(join(root, "_prepared"));
    await writeFile(join(root, "_prepared", "points.geojson"), points(), "utf8");
    // The same features as FlatGeobuf, written by the library the server itself depends on.
    const { geojson: fgb } = await import(pathToFileURL(fromMcp.resolve("flatgeobuf")).href);
    await writeFile(join(root, "_prepared", "points.fgb"), fgb.serialize(JSON.parse(points())));
    // Drawn here, so that the server does not print one: every HTTP request must carry it.
    const token = randomBytes(32).toString("base64url");
    process.env["GEOLEAF_MCP_TOKEN"] = token;
    const server = await startServer(["--root", root, "--http", "0"]);
    const client = new Client({ name: "probe", version: "0" });
    const requestInit = { headers: { Authorization: `Bearer ${token}` } };
    await client.connect(new StreamableHTTPClientTransport(new URL(server.url), { requestInit }));
    const browser = await chromium.launch({ args: SOFTWARE_GL_ARGS });
    try {
        await scenario(client, browser, root);
        await checkLocalData(client, root);
        await checkTable(client, browser);
    } finally {
        await browser.close();
        await client.close();
        await server.close();
        await rm(root, { recursive: true, force: true });
    }
}

/** A map composed by the tools alone — no file written by hand — whose table opens filled. */
async function checkTable(client, browser) {
    const P = { profile: "probe-table" };
    /** @type {[string, Record<string, unknown>][]} */
    const steps = [
        [
            "add_layer",
            {
                layer: "points",
                label: "Points",
                licence: "CC-BY-4.0",
                attribution: "GeoLeaf probe",
                source: { kind: "prepared", file: "points.geojson" },
            },
        ],
        [
            "set_fields",
            {
                layer: "points",
                title: "name",
                columns: [
                    { name: "about", label: "About" },
                    { name: "site", label: "Site" },
                ],
            },
        ],
        ["set_view", {}],
        [
            "set_menu",
            { tabs: [{ name: "See", items: ["core.layers", "table.panel"] }], addPlugins: true },
        ],
    ];
    for (const [tool, args] of steps) {
        const out = await call(client, tool, { ...P, ...args });
        check(
            `${tool} composes the map with a table`,
            out.isError !== true && out.json.table === undefined,
            JSON.stringify(out.json)
        );
    }
    const shown = await call(client, "show_profile", P);
    const origin = new URL(shown.json.url).origin;
    const context = await browser.newContext({
        serviceWorkers: "block",
        viewport: { width: 1280, height: 800 },
    });
    await context.route("**/*", (route) =>
        route.request().url().startsWith(origin) ? route.continue() : route.abort()
    );
    const page = await context.newPage();
    await page.goto(shown.json.url);
    const cells = page.locator(".gl-table-panel__td");
    let text = "";
    try {
        await page.locator(".gl-shell").waitFor({ timeout: 20000 });
        await openPane(page, "table.panel", "table");
        await page
            .locator(".gl-table-panel__td", { hasText: "About 1" })
            .first()
            .waitFor({ timeout: 10000 });
        text = (await cells.allTextContents()).join("|");
    } catch (error) {
        text = String(error).slice(0, 300);
    }
    if (SHOTS !== null) await page.screenshot({ path: join(SHOTS, "table.png") });
    check(
        "the table opens filled, its five rows under the columns asked for",
        [1, 2, 3, 4].every((i) => text.includes(`About ${i}`) && text.includes(`example.org/${i}`)),
        text
    );
    check("the table shows a hostile value as text", clean(await injected(page)), text);
    await context.close();
}

/**
 * A profile on disk whose layer reads `http://127.0.0.1`: a local service must receive nothing.
 * The address is written into the file behind the tools, as a profile that came from elsewhere.
 */
async function checkLocalData(client, root) {
    const hits = [];
    const witness = createServer((req, res) => {
        hits.push(`${req.method} ${req.url}`);
        res.writeHead(200, {
            "content-type": "application/json",
            "access-control-allow-origin": "*",
        });
        res.end('{"type":"FeatureCollection","features":[]}');
    });
    await new Promise((resolve) => witness.listen(0, "127.0.0.1", () => resolve(undefined)));
    try {
        await call(client, "add_layer", {
            profile: "probe-local",
            layer: "inner",
            label: "Inner",
            licence: "CC-BY-4.0",
            attribution: "GeoLeaf probe",
            source: { kind: "prepared", file: "points.geojson" },
        });
        const path = join(root, "probe-local", "layers", "inner", "inner_config.json");
        const config = JSON.parse(await readFile(path, "utf8"));
        const { port } = /** @type {import("node:net").AddressInfo} */ (witness.address());
        config.data.file = `http://127.0.0.1:${port}/inner.geojson`;
        await writeFile(path, JSON.stringify(config, null, 2), "utf8");
        const shown = await call(client, "show_profile", { profile: "probe-local" });
        check(
            "show_profile refuses a profile whose data is a local http address",
            shown.isError === true,
            JSON.stringify(shown.json).slice(0, 300)
        );
        check("the local service received nothing", hits.length === 0, hits.join(" | "));
    } finally {
        await new Promise((resolve) => witness.close(() => resolve(undefined)));
    }
}

/** The centre of the page's map, `[lng, lat]`. */
const centreOf = (page) =>
    page.evaluate(() => {
        const c = Reflect.get(window, "GeoLeaf").Core.getMap().getNativeMap().getCenter();
        return [c.lng, c.lat];
    });

/** Calls diagnose_boot until the points are drawn: the map is ready before its data arrives. */
async function waitForPoints(client) {
    let out = null;
    for (let i = 0; i < 40; i++) {
        out = await call(client, "diagnose_boot", { profile: "probe" });
        if (out.json.page?.layers?.find((l) => l.id === "points")?.features === 5) break;
        await new Promise((r) => setTimeout(r, 250));
    }
    return out;
}

/**
 * Makes a page hidden from its first script, as a tab opened behind the AI client: `document.hidden`
 * says so and every animation frame is held — the engine loads its style in one. `__glShow()`
 * shows the tab as a browser does.
 */
function hideTab() {
    let hidden = true;
    const held = [];
    Object.defineProperty(Document.prototype, "hidden", { configurable: true, get: () => hidden });
    Object.defineProperty(Document.prototype, "visibilityState", {
        configurable: true,
        get: () => (hidden ? "hidden" : "visible"),
    });
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
        if (!hidden) return raf(cb);
        held.push(cb);
        return -held.length;
    };
    Object.assign(window, {
        __glShow: () => {
            hidden = false;
            document.dispatchEvent(new Event("visibilitychange"));
            for (const cb of held.splice(0)) raf(cb);
        },
    });
}

/** The diagnosis reads the basemap and the errors the core logged without raising. */
async function checkBasemapAndLog(client, page) {
    const diag = await call(client, "diagnose_boot", { profile: "probe" });
    const codes = (diag.json.page?.findings ?? []).map((f) => f.code);
    check(
        "diagnose_boot reports the basemap the map holds, and no no-basemap on it",
        typeof diag.json.page?.basemap?.active === "string" &&
            diag.json.page.basemap.styleLayers > 0 &&
            !codes.includes("no-basemap"),
        JSON.stringify({ basemap: diag.json.page?.basemap, codes })
    );
    await page.evaluate(() => Reflect.get(window, "GeoLeaf").Log.error("probe: refused quietly"));
    const logged = await call(client, "diagnose_boot", { profile: "probe" });
    check(
        "an error the core logged without raising reaches pageErrors",
        (logged.json.page?.pageErrors ?? []).some((e) => e.includes("probe: refused quietly")),
        JSON.stringify(logged.json.page?.pageErrors)
    );
}

/** A preview opened in a hidden tab is named so, asked no capture, and boots once shown. */
async function checkHiddenTab(client, browser, origin, linked) {
    // The page linked lets go when it closes: only then does show_profile hand a URL again.
    await linked.close();
    await waitForPage(client, "not-open");
    const context = await browser.newContext({ serviceWorkers: "block" });
    await context.route("**/*", (route) =>
        route.request().url().startsWith(origin) ? route.continue() : route.abort()
    );
    await context.addInitScript(hideTab);
    const page = await context.newPage();
    const opened = await call(client, "show_profile", { profile: "probe" });
    await page.goto(opened.json.url);
    // Past the 10 s the core used to wait on the style before going on without it.
    await page.waitForTimeout(12_000);
    const started = Date.now();
    const hidden = await call(client, "diagnose_boot", { profile: "probe" });
    const codes = (hidden.json.page?.findings ?? []).map((f) => f.code);
    check(
        "a hidden tab is named tab-hidden, alone, without a capture",
        codes.length === 1 &&
            codes[0] === "tab-hidden" &&
            !hidden.content.some((c) => c.type === "image") &&
            Date.now() - started < 5_000,
        JSON.stringify({ codes, state: hidden.json.page?.state, ms: Date.now() - started })
    );
    await page.evaluate(() => Reflect.get(window, "__glShow")());
    await waitForPage(client, "ready");
    const shown = await waitForPoints(client);
    check(
        "shown, the hidden tab boots with its layer and its basemap, without an error",
        shown.json.page?.layers?.find((l) => l.id === "points")?.features === 5 &&
            shown.json.page?.basemap?.styleLayers > 0 &&
            (shown.json.page?.pageErrors ?? []).length === 0,
        JSON.stringify(shown.json.page)
    );
    await context.close();
}

/**
 * A click on a feature opens its card, the labels and the map's title are written, and the
 * export button downloads a real PDF and a real JPG — each a text of the profile or of the data
 * made hostile, which must show as text and run nothing.
 */
async function checkCardsAndExport(client, page, root) {
    // The FlatGeobuf twin lies over the points, and a click answers for the layer on top: both.
    for (const layer of ["points", "binary"]) {
        const fields = await call(client, "set_fields", {
            profile: "probe",
            layer,
            title: "name",
            fields: [
                { name: "about", label: PLAIN_LABEL },
                // In the side panel only: a popup that says it all offers no way to the panel.
                { name: "site", label: "Site", widget: "link", surfaces: ["sidepanel"] },
            ],
        });
        const isWritten = fields.isError !== true;
        check(`set_fields writes the card of ${layer}`, isWritten, JSON.stringify(fields.json));
    }
    const labels = await call(client, "set_style", {
        profile: "probe",
        layer: "points",
        label: { field: "name" },
    });
    check(
        "set_style writes the labels, and asks for a reload",
        labels.isError !== true && labels.json.preview?.state === "reload-needed",
        JSON.stringify(labels.json)
    );
    const titled = await call(client, "set_map", { profile: "probe", title: PLAIN_LABEL });
    check(
        "set_map names the map, export button on",
        titled.json.exportButton === true,
        JSON.stringify(titled.json)
    );
    const refused = await call(client, "set_map", { profile: "probe", title: HOSTILE_LABEL });
    check("set_map refuses a title that holds markup", refused.isError === true);
    check("the hostile texts are planted in the files", (await plantHostileLabel(root)) > 0);
    const errors = [];
    const listen = (m) => {
        if (m.type() === "error" && !/Failed to load resource|tile\.openstreetmap/.test(m.text()))
            errors.push(m.text());
    };
    const thrown = (e) => errors.push(String(e));
    page.on("console", listen);
    page.on("pageerror", thrown);
    const reloaded = await call(client, "show_profile", { profile: "probe" });
    check(
        "show_profile reloads the page",
        reloaded.json.page?.state === "booted",
        JSON.stringify(reloaded.json.page)
    );
    await waitForPoints(client);
    await checkCard(page);
    await checkExport(page);
    page.off("console", listen);
    page.off("pageerror", thrown);
    check(
        "no error in the console through the card and the export",
        errors.length === 0,
        errors.join(" | ")
    );
}

/** The hostile point clicked where the map draws it: popup, then side panel. */
async function checkCard(page) {
    await page.waitForTimeout(1500);
    const at = await page.evaluate(() => {
        const map = Reflect.get(window, "GeoLeaf").Core.getMap().getNativeMap();
        const rect = map.getCanvas().getBoundingClientRect();
        const p = map.project([2.35, 48.85]);
        return { x: rect.left + p.x, y: rect.top + p.y };
    });
    await page.mouse.click(at.x, at.y);
    const popup = page.locator(".gl-fi-popup-ml").first();
    const opened = await popup.waitFor({ state: "visible", timeout: 10000 }).then(
        () => true,
        () => false
    );
    const popupText = opened ? ((await popup.textContent()) ?? "") : "";
    if (SHOTS !== null) await page.screenshot({ path: join(SHOTS, "card.png") });
    check("a click on a feature opens its card", opened);
    check(
        "the card shows the data's markup as text",
        popupText.includes(HOSTILE_LABEL),
        popupText.slice(0, 200)
    );
    const inCard = await injected(page);
    check("the card runs nothing", clean(inCard), JSON.stringify(inCard));
    const more = page.locator(".gl-poi-popup__link").first();
    if ((await more.count()) > 0) await more.click();
    const panel = page.locator(".gl-poi-sidepanel").first();
    const panelOpen = await panel.waitFor({ state: "visible", timeout: 10000 }).then(
        () => true,
        () => false
    );
    const panelText = panelOpen ? ((await panel.textContent()) ?? "") : "";
    check(
        "the side panel opens, the hostile label and value as text",
        panelOpen && panelText.includes(HOSTILE_LABEL),
        panelText.slice(0, 200)
    );
    const inPanel = await injected(page);
    check(
        "the side panel makes no link of javascript:, and runs nothing",
        clean(inPanel),
        JSON.stringify(inPanel)
    );
    await page.keyboard.press("Escape");
}

/** The print panel from its function in the menu: its page titled with the hostile title, a PDF and a JPG. */
async function checkExport(page) {
    await page.evaluate(() => {
        Reflect.set(window, "__glPreviewReady", false);
        document.addEventListener("geoleaf:print:preview:ready", () =>
            Reflect.set(window, "__glPreviewReady", true)
        );
    });
    const opened = await openPane(page, "print.panel").then(
        () => "",
        (e) => String(e).slice(0, 300)
    );
    check("the export is in the menu and opens its panel", opened === "", opened);
    if (opened !== "") return;
    const title = await page.locator("#gl-print-title").inputValue();
    check("the print panel carries the map's title, as text", title === HOSTILE_LABEL, title);
    const inPanel = await injected(page);
    check("the print panel runs nothing", clean(inPanel), JSON.stringify(inPanel));
    await page.waitForFunction(() => Reflect.get(window, "__glPreviewReady") === true, null, {
        timeout: 60000,
    });
    await download(page, "pdf", "%PDF");
    // An export closes the panel: each format goes through the menu again, as a user does.
    await openPane(page, "print.panel");
    await download(page, "jpg", "\xff\xd8\xff");
}

/** Clicks an export format and reads the file the browser receives. */
async function download(page, kind, magic) {
    const got = await Promise.all([
        page.waitForEvent("download", { timeout: 120000 }),
        page.locator(`.gl-print-btn--${kind}`).click(),
    ]).then(
        ([d]) => d,
        (e) => e
    );
    if (got instanceof Error) {
        check(`the ${kind.toUpperCase()} is downloaded`, false, got.message);
        return;
    }
    const path = await got.path();
    const bytes = path === null ? Buffer.alloc(0) : await readFile(path);
    check(
        `the ${kind.toUpperCase()} is downloaded, a real one`,
        bytes.length > 10000 && bytes.subarray(0, magic.length).toString("latin1") === magic,
        `${got.suggestedFilename()} ${bytes.length} bytes`
    );
    if (SHOTS !== null) await got.saveAs(join(SHOTS, `export.${kind}`));
}

/** `set_view` from the data: after a reload, the map starts on the points, not on the world. */
async function checkStartView(client, page) {
    // Reloading while the layer still loads aborts its request, and the page that is left logs
    // it: wait for the data, as a model reads its map before it acts.
    await waitForPoints(client);
    const [lngBefore] = await centreOf(page);
    const view = await call(client, "set_view", { profile: "probe" });
    check("set_view writes the bounds", view.isError !== true, JSON.stringify(view.json));
    const shown = await call(client, "show_profile", { profile: "probe" });
    check(
        "show_profile stops asking for a view once it is set",
        shown.json.view === undefined && shown.json.page?.state === "booted",
        JSON.stringify(shown.json)
    );
    const [lng, lat] = await centreOf(page);
    check(
        "the map starts on the data after set_view",
        Math.abs(lng - 2.37) < 0.02 &&
            Math.abs(lat - 48.86) < 0.02 &&
            Math.abs(lngBefore - lng) > 1,
        `before ${lngBefore}, after ${lng}, ${lat}`
    );
}

/**
 * A FlatGeobuf layer is read by a plugin, then held by the core like any other: the diagnosis
 * counts its features and does not report it missing from the map.
 */
async function checkFlatGeobuf(client) {
    const added = await call(client, "add_layer", {
        profile: "probe",
        layer: "binary",
        label: "FlatGeobuf",
        licence: "CC-BY-4.0",
        attribution: "GeoLeaf probe",
        source: { kind: "prepared", file: "points.fgb" },
    });
    check("add_layer takes a FlatGeobuf file", added.isError !== true, JSON.stringify(added.json));
    await call(client, "show_profile", { profile: "probe" });
    let out = null;
    for (let i = 0; i < 40; i++) {
        out = await call(client, "diagnose_boot", { profile: "probe" });
        if (out.json.page?.layers?.find((l) => l.id === "binary")?.features === 5) break;
        await new Promise((r) => setTimeout(r, 250));
    }
    const layer = out?.json.page?.layers?.find((l) => l.id === "binary");
    check(
        "the AI reads 5 features on a FlatGeobuf layer",
        layer?.features === 5,
        JSON.stringify(layer)
    );
    const missing = (out?.json.findings ?? []).filter((f) => f.code === "not-on-map");
    check(
        "a drawn FlatGeobuf layer is not reported missing",
        missing.length === 0,
        JSON.stringify(missing)
    );
}

async function scenario(client, browser, root) {
    const added = await call(client, "add_layer", {
        profile: "probe",
        layer: "points",
        label: PLAIN_LABEL,
        licence: "CC-BY-4.0",
        attribution: "GeoLeaf probe",
        source: { kind: "prepared", file: "points.geojson" },
    });
    check("add_layer writes the profile", added.isError !== true, JSON.stringify(added.json));
    await plantHostileLabel(root);
    await showLayerManager(root);

    const shown = await call(client, "show_profile", { profile: "probe" });
    const url = shown.json.url;
    check(
        "show_profile hands back an opening URL",
        /^http:\/\/127\.0\.0\.1:\d+\/#open=/.test(url ?? "")
    );
    check(
        "show_profile asks for a starting view while the profile has none",
        /set_view/.test(shown.json.view ?? ""),
        JSON.stringify(shown.json.view)
    );
    check(
        "no page open yet",
        shown.json.page?.state === "not-open",
        JSON.stringify(shown.json.page)
    );

    const origin = new URL(url).origin;
    const context = await browser.newContext({ serviceWorkers: "block" });
    await context.route("**/*", (route) =>
        route.request().url().startsWith(origin) ? route.continue() : route.abort()
    );
    const page = await context.newPage();
    // The tiles of the basemap are aborted by this probe: their errors are its own doing.
    const consoleErrors = [];
    const aborted = /tile\.openstreetmap\.org|Failed to load resource: net::ERR_FAILED/;
    page.on("console", (m) => {
        if (m.type() === "error" && !aborted.test(m.text())) consoleErrors.push(m.text());
    });
    // A worker loaded by address takes the policy of its OWN response: every script is checked.
    const unguarded = [];
    page.on("response", (r) => {
        const isScript = /javascript/.test(r.headers()["content-type"] ?? "");
        const policy = r.headers()["content-security-policy"] ?? "";
        if (isScript && !/connect-src/.test(policy)) unguarded.push(new URL(r.url()).pathname);
    });
    await page.goto(url);

    await waitForPage(client, "ready");
    const diag = await waitForPoints(client);
    const layer = diag.json.page?.layers?.find((l) => l.id === "points");
    check(
        "the page boots the profile",
        diag.json.page?.state === "ready",
        JSON.stringify(diag.json.page)
    );
    check("the AI reads 5 features on the layer", layer?.features === 5, JSON.stringify(layer));
    const image = diag.content.find((c) => c.type === "image");
    check("diagnose_boot hands back a capture", (image?.data?.length ?? 0) > 1000, image?.mimeType);
    check(
        "the code left the address bar",
        !(await page.evaluate(() => location.hash)).includes("open=")
    );
    // The label is drawn in the layer manager: as text, its markup is in the page's text and no
    // element was made of it.
    const asText = await page.evaluate(
        (label) => document.body.textContent.includes(label),
        HOSTILE_LABEL
    );
    const asMarkup = await page.evaluate(() => document.querySelectorAll('img[src="x"]').length);
    check(
        "a hostile label is shown, as text",
        asText && asMarkup === 0,
        `text: ${asText}, img: ${asMarkup}`
    );
    check(
        "a hostile label runs nothing",
        (await page.evaluate(() => Reflect.get(window, "__glPwned"))) === undefined
    );

    const second = await context.newPage();
    await second.goto(url);
    const spent = await second
        .locator("#gl-preview-banner")
        .textContent({ timeout: 10000 })
        .catch(() => "");
    check("the opening link works once", /already used|déjà servi/.test(spent ?? ""), spent);
    await second.close();

    const styled = await call(client, "set_style", {
        profile: "probe",
        layer: "points",
        style: { mode: "simple", fillColor: "#d7301f", color: "#7f0000" },
    });
    check(
        "set_style restyles the open page in place",
        styled.json.preview?.state === "restyled",
        JSON.stringify(styled.json.preview)
    );

    const again = await call(client, "show_profile", { profile: "probe" });
    check(
        "show_profile reloads the open page and reads its boot",
        again.json.page?.state === "booted",
        JSON.stringify(again.json.page)
    );

    await checkFlatGeobuf(client);
    await checkStartView(client, page);
    check("no error in the console", consoleErrors.length === 0, consoleErrors.join(" | "));
    check(
        "every script of the page carries the page's policy, workers included",
        unguarded.length === 0,
        unguarded.join(" | ")
    );
    await checkBasemapAndLog(client, page);
    await checkCardsAndExport(client, page, root);
    // Last of the page's checks: it is closed for the hidden tab to take the link.
    await checkHiddenTab(client, browser, origin, page);

    if (SHOTS !== null) {
        await mkdir(SHOTS, { recursive: true });
        const light = await call(client, "show_profile", { profile: "probe" });
        await shoot(context, light.json.url, "preview-light");
        const dark = await browser.newContext({ colorScheme: "dark", serviceWorkers: "block" });
        await dark.route("**/*", (r) =>
            r.request().url().startsWith(origin) ? r.continue() : r.abort()
        );
        await shoot(
            dark,
            (await call(client, "show_profile", { profile: "probe" })).json.url,
            "preview-dark"
        );
        const phone = await browser.newContext({
            viewport: { width: 390, height: 844 },
            deviceScaleFactor: 2,
            isMobile: true,
            hasTouch: true,
            serviceWorkers: "block",
        });
        await phone.route("**/*", (r) =>
            r.request().url().startsWith(origin) ? r.continue() : r.abort()
        );
        await shoot(
            phone,
            (await call(client, "show_profile", { profile: "probe" })).json.url,
            "preview-phone"
        );
        await writeFile(
            join(SHOTS, "capture-for-the-ai.jpg"),
            Buffer.from(image?.data ?? "", "base64")
        );
    }
    await context.close();
}

await run();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed === 0 ? 0 : 1);
