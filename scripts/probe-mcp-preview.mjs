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

import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { chromium } from "@playwright/test";

import { SOFTWARE_GL_ARGS } from "../e2e/helpers/launch-options.js";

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
        properties: { name: i === 0 ? HOSTILE_LABEL : `Point ${i}` },
    }));
    return JSON.stringify({ type: "FeatureCollection", features });
}

async function call(client, name, args) {
    const result = await client.callTool({ name, arguments: args });
    const text = result.content.find((c) => c.type === "text")?.text ?? "{}";
    return { ...result, json: JSON.parse(text) };
}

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
    } finally {
        await browser.close();
        await client.close();
        await server.close();
        await rm(root, { recursive: true, force: true });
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

async function scenario(client, browser, root) {
    const added = await call(client, "add_layer", {
        profile: "probe",
        layer: "points",
        label: HOSTILE_LABEL,
        licence: "CC-BY-4.0",
        attribution: "GeoLeaf probe",
        source: { kind: "prepared", file: "points.geojson" },
    });
    check("add_layer writes the profile", added.isError !== true, JSON.stringify(added.json));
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

    await checkStartView(client, page);
    check("no error in the console", consoleErrors.length === 0, consoleErrors.join(" | "));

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
