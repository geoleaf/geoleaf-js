// @ts-check
/**
 * 127 — A PROFILE EXPORTED BY THE STUDIO BOOTS THE APPLICATION AS IT IS
 *
 * The studio's promise for its archive: dropped under `profiles/`, the application starts on it
 * with no edit. What only the delivered bundles in a real engine establish:
 * - the archive the « Download the zip » button gives is a profile the core loads;
 * - the core loads it through the compiled bundle the archive names — ONE request — and never
 *   falls back to the cascade of source files (`config/core/*`, layer configurations, styles);
 * - the map comes up with the profile's layers.
 *
 * The profile exported is the one the application serves (`tourism`), opened through « Open… ».
 * Its files are then served from the extracted archive in place of the deployed ones; a file the
 * archive lacks answers 404, so a missing piece shows instead of being masked by the deployment.
 *
 * ⚠️ WORKSTATION VARIANT ONLY. The studio is shipped by `deploy-local` alone, which CI never
 * builds (`npm run build:deploy:local`). The variant is served here FROM DISK, under a host no
 * request leaves, so no server and no vhost is involved; without the variant the spec skips and
 * says so.
 */

import fs from "node:fs";
import path from "node:path";

import { unzipSync } from "fflate";

import { test, expect } from "./helpers/test.js";

const ROOT = path.resolve("deploy/deploy-local");
const ORIGIN = "https://studio-export.geoleaf.test";
const PROFILE = "tourism";
const PROFILE_PATH = `/profiles/${PROFILE}/`;

const hasStudio =
    fs.existsSync(ROOT) &&
    fs
        .readdirSync(path.join(ROOT, "dist"), { recursive: true })
        .some((f) => String(f).includes("geoleaf-studio"));

/** @type {Record<string, string>} */
const TYPES = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".geojson": "application/geo+json",
    ".fgb": "application/octet-stream",
};

test.skip(!hasStudio, "the studio ships in deploy-local only — run `npm run build:deploy:local`");
test.use({ serviceWorkers: "block", locale: "fr-FR" });

/**
 * Serves `deploy-local` from disk — and, once set, the profile's folder from the archive.
 *
 * @param {import("@playwright/test").BrowserContext} context
 */
async function serveWorkstation(context) {
    /** @type {{ archive: Map<string, Uint8Array> | null, asked: string[] }} */
    const state = { archive: null, asked: [] };
    await context.route(`${ORIGIN}/**`, async (route) => {
        const url = new URL(route.request().url());
        const pathname = decodeURIComponent(url.pathname);
        if (state.archive && pathname.startsWith(PROFILE_PATH)) {
            const rel = pathname.slice(PROFILE_PATH.length);
            state.asked.push(rel);
            const bytes = state.archive.get(rel);
            if (!bytes) return route.fulfill({ status: 404, body: "" });
            return route.fulfill({
                body: Buffer.from(bytes),
                contentType: TYPES[path.extname(rel)] ?? "application/octet-stream",
            });
        }
        let file = path.join(ROOT, pathname);
        if (pathname.endsWith("/")) file = path.join(file, "index.html");
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
            return route.fulfill({ status: 404, body: "" });
        }
        return route.fulfill({
            body: fs.readFileSync(file),
            contentType: TYPES[path.extname(file)] ?? "application/octet-stream",
        });
    });
    // Nothing leaves the host: tiles and every third party are refused.
    await context.route(
        (url) => url.origin !== ORIGIN,
        (route) => route.abort()
    );
    return state;
}

/** @param {import("@playwright/test").Page} page */
async function bootTourism(page) {
    await page.waitForFunction(
        () => /** @type {any} */ (globalThis).GeoLeaf?.Core?.getMap?.(),
        null,
        { timeout: 60_000 }
    );
}

/**
 * The engine layers the application draws for the profile's layers.
 *
 * @param {import("@playwright/test").Page} page
 */
function profileLayers(page) {
    return page.evaluate(() => {
        const native = /** @type {any} */ (globalThis).GeoLeaf.Core.getMap().getNativeMap();
        return native.getStyle().layers.filter((/** @type {any} */ l) => l.id.startsWith("gl-"))
            .length;
    });
}

test("the archive the studio exports boots the application through its bundle", async ({
    page,
    context,
}) => {
    test.setTimeout(240_000);
    const state = await serveWorkstation(context);
    /** @type {string[]} */
    const failures = [];
    page.on("console", (m) => {
        if (/init failed|profile.*(?:failed|error)/i.test(m.text())) failures.push(m.text());
    });

    await page.goto(`${ORIGIN}/index.html`);
    await page.evaluate((id) => localStorage.setItem("gl-profile", id), PROFILE);
    await page.reload();
    await bootTourism(page);
    await page
        .locator("#gl-loader")
        .waitFor({ state: "hidden", timeout: 60_000 })
        .catch(() => {});
    const deployedLayers = await profileLayers(page);
    expect(deployedLayers).toBeGreaterThan(0);

    // Open the served profile in the studio, then export it with the button an author uses.
    await page.evaluate(() => /** @type {any} */ (globalThis).GeoLeaf.plugins.load("studio"));
    await page.evaluate(() => /** @type {any} */ (globalThis).GeoLeaf.Studio.open());
    await page.getByRole("button", { name: "Ouvrir…" }).click();
    await page.getByRole("button", { name: `Profil servi : ${PROFILE}` }).click();
    await expect(page.locator(".gl-studio-statusline")).toContainText(PROFILE, {
        timeout: 60_000,
    });
    await page.locator('.gl-studio-tabbar [role="tab"]').filter({ hasText: "Export" }).click();
    const download = page.waitForEvent("download", { timeout: 120_000 });
    await page.getByRole("button", { name: "Télécharger le zip" }).click();
    const zipPath = await (await download).path();
    expect(zipPath).toBeTruthy();

    const entries = unzipSync(new Uint8Array(fs.readFileSync(/** @type {string} */ (zipPath))));
    const prefix = `${PROFILE}/`;
    state.archive = new Map(
        Object.entries(entries)
            .filter(([name]) => name.startsWith(prefix))
            .map(([name, bytes]) => [name.slice(prefix.length), bytes])
    );
    const exported = JSON.parse(
        new TextDecoder().decode(/** @type {Uint8Array} */ (state.archive.get("profile.json")))
    );
    expect(exported.bundleFile).toMatch(/^profile-bundle\.[0-9a-f]{16}\.json$/);
    expect(state.archive.has(exported.bundleFile)).toBe(true);

    // The application, reloaded on the archive.
    await page.reload();
    await bootTourism(page);
    await page
        .locator("#gl-loader")
        .waitFor({ state: "hidden", timeout: 60_000 })
        .catch(() => {});
    await expect.poll(() => profileLayers(page), { timeout: 30_000 }).toBe(deployedLayers);

    expect(failures).toEqual([]);
    expect(state.asked.filter((rel) => rel === exported.bundleFile)).toHaveLength(1);
    const cascade = state.asked.filter(
        (rel) => rel.startsWith("config/core/") || /_config\.json$|\/styles\//.test(rel)
    );
    expect(cascade).toEqual([]);
    // Nothing the application asked for under the profile was missing from the archive.
    expect(state.asked.filter((rel) => !state.archive?.has(rel.split("?")[0] ?? ""))).toEqual([]);
});
