// @ts-check
/**
 * 134 — AN IMAGE LAYER MADE IN THE STUDIO STACKS WHERE ITS AUTHOR PUT IT, AND COMES BACK AS IT WAS
 *
 * The author's journey, by the buttons an author uses: a new profile, two layers of points, and a
 * third layer turned into XYZ tiles from its Data tab, ranked between the two by its `zIndex`.
 * What only the delivered bundles in a real engine establish:
 * - the « all layers » tab lists the three layers in the order the map will draw them;
 * - the archive boots the application, and the engine draws the tiles between the two layers;
 * - the archive, opened again in the studio, gives back the same files.
 *
 * The tiles and the profile folder are answered by the route, from the page's own origin; the
 * variant's files come from disk.
 *
 * ⚠️ WORKSTATION VARIANT ONLY — see `helpers/studio-workstation.js`.
 */

import fs from "node:fs";

import { unzipSync } from "fflate";

import { test, expect } from "./helpers/test.js";
import {
    NO_STUDIO,
    hasStudio,
    openStudio,
    serveWorkstation,
    typeOf,
    waitForMap,
    watchCsp,
} from "./helpers/studio-workstation.js";

const ORIGIN = "https://studio-raster.geoleaf.test";
/** The identifier the studio gives a new profile. */
const PROFILE = "profil";
const FOLDER = `/profiles/${PROFILE}/`;
const TILES = `${ORIGIN}/tiles/{z}/{x}/{y}.png`;
/** Bottom to top, with the rank the author gives each. */
const STACK = [
    { id: "dessous", zIndex: 1 },
    { id: "relief", zIndex: 2 },
    { id: "dessus", zIndex: 3 },
];

/** A 1×1 transparent PNG — a valid tile for any address. */
const TILE = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64"
);

/** @param {number} shift */
const points = (shift) => ({
    type: "FeatureCollection",
    features: Array.from({ length: 6 }, (_, i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [5 + i * 0.4 + shift, 45 + shift] },
        properties: { nom: `p${i}` },
    })),
});

test.skip(!hasStudio, NO_STUDIO);
test.use({ serviceWorkers: "block", locale: "fr-FR" });

/**
 * @typedef {{ archive: Map<string, Uint8Array> | null, asked: string[], tiles: number }} ServerState
 */

/**
 * Serves the variant, the tiles, and the profile folder from the archive once set.
 *
 * @param {import("@playwright/test").BrowserContext} context
 * @returns {Promise<ServerState>}
 */
async function serveRaster(context) {
    /** @type {ServerState} */
    const state = { archive: null, asked: [], tiles: 0 };
    await serveWorkstation(context, ORIGIN, (pathname) => {
        if (pathname.startsWith("/tiles/")) {
            state.tiles += 1;
            return { body: TILE, contentType: "image/png" };
        }
        if (!pathname.startsWith(FOLDER) || !state.archive) return null;
        const rel = pathname.slice(FOLDER.length);
        state.asked.push(rel);
        const bytes = state.archive.get(rel);
        if (!bytes) return { status: 404, body: "" };
        return { body: Buffer.from(bytes), contentType: typeOf(rel) };
    });
    return state;
}

/**
 * Clicks a tab by its label, at a depth of the tab bars.
 *
 * @param {import("@playwright/test").Page} page
 * @param {number} depth
 * @param {string} label
 */
async function tab(page, depth, label) {
    await page
        .locator(".gl-studio-tabbar")
        .nth(depth)
        .locator('[role="tab"]')
        .filter({ hasText: label })
        .first()
        .click();
}

/**
 * Adds a layer, gives it its data — points from a file, or the tiles — and its rank.
 *
 * @param {import("@playwright/test").Page} page
 * @param {{ id: string, zIndex: number }} layer
 * @param {number} index
 */
async function addLayer(page, layer, index) {
    await tab(page, 0, "layers");
    await page
        .locator(".gl-studio-tabbar")
        .nth(1)
        .locator('[role="tab"][aria-label="Ajouter une couche"]')
        .click();
    await page.fill("#gl-studio-new-layer", layer.id);
    await page.locator("#gl-studio-new-layer").press("Enter");
    await tab(page, 2, "Données");
    if (layer.id === "relief") {
        await page.selectOption(`#gl-studio-src-${layer.id}-kind`, "raster");
        await page.selectOption(`#gl-studio-src-${layer.id}-raster-kind`, "xyz");
        await page.fill(`#gl-studio-src-${layer.id}-raster-url`, TILES);
        await page
            .locator(`#gl-studio-src-${layer.id}`)
            .getByRole("button", { name: "Déclarer cette source" })
            .click();
        await expect(page.locator(".gl-studio-source")).toContainText("Image");
    } else {
        await page
            .locator('.gl-studio input[type="file"]')
            .first()
            .setInputFiles({
                name: `${layer.id}.geojson`,
                mimeType: "application/geo+json",
                buffer: Buffer.from(JSON.stringify(points(index * 0.2))),
            });
        await expect(page.locator(".gl-studio")).toContainText("p5");
    }
    await tab(page, 2, "Config");
    const row = page.locator('[data-gl-pointer="/zIndex"]');
    await row.locator(".gl-studio-param__switch").check();
    const rank = row.locator("input:not(.gl-studio-param__switch)").first();
    await rank.fill(String(layer.zIndex));
    await rank.press("Tab");
}

/**
 * Downloads the archive from the export tab.
 *
 * @param {import("@playwright/test").Page} page
 * @returns {Promise<{ path: string, files: Map<string, Uint8Array> }>}
 */
async function downloadArchive(page) {
    await page.locator('.gl-studio-tabbar [role="tab"]').filter({ hasText: "Export" }).click();
    const download = page.waitForEvent("download", { timeout: 120_000 });
    await page.getByRole("button", { name: "Télécharger le zip" }).click();
    const zipPath = /** @type {string} */ (await (await download).path());
    const entries = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
    const prefix = `${PROFILE}/`;
    const files = new Map(
        Object.entries(entries)
            .filter(([name]) => name.startsWith(prefix))
            .map(([name, bytes]) => [name.slice(prefix.length), bytes])
    );
    return { path: zipPath, files };
}

/**
 * Where each layer's sub-layers sit in the engine's order.
 *
 * @param {import("@playwright/test").Page} page
 * @returns {Promise<Record<string, number[]>>}
 */
function ranks(page) {
    return page.evaluate(
        (ids) => {
            const map = /** @type {any} */ (globalThis).GeoLeaf.Core.getMap().getNativeMap();
            const order = /** @type {string[]} */ (map.getLayersOrder());
            return Object.fromEntries(
                ids.map((id) => [
                    id,
                    order.map((l, i) => (l.startsWith(`gl-${id}-`) ? i : -1)).filter((i) => i >= 0),
                ])
            );
        },
        STACK.map((l) => l.id)
    );
}

test("an image layer made in the studio stacks where its author put it, and reopens as it was", async ({
    page,
    context,
}) => {
    test.setTimeout(300_000);
    const state = await serveRaster(context);
    const violations = await watchCsp(page);
    /** @type {string[]} */
    const failures = [];
    page.on("console", (m) => {
        if (/init failed|profile.*(?:failed|error)/i.test(m.text())) failures.push(m.text());
    });

    await page.goto(`${ORIGIN}/index.html`);
    await waitForMap(page);
    await openStudio(page);
    for (const [index, layer] of STACK.entries()) await addLayer(page, layer, index);

    // The « all layers » tab: the topmost first.
    await tab(page, 0, "layers");
    await tab(page, 1, "Couches");
    await expect(page.locator(".gl-studio-order__label")).toHaveText([
        "dessus",
        "relief",
        "dessous",
    ]);

    const first = await downloadArchive(page);
    const relief = JSON.parse(
        new TextDecoder().decode(first.files.get("layers/relief/relief_config.json"))
    );
    expect(relief.data).toEqual({ raster: { kind: "xyz", url: TILES } });
    expect(relief.zIndex).toBe(2);
    expect(relief.styles).toBeUndefined();
    expect([...first.files.keys()].filter((f) => f.startsWith("layers/relief/styles/"))).toEqual(
        []
    );
    expect(await violations()).toEqual([]);

    // The application, reloaded on the archive: the tiles between the two layers of points.
    await page.evaluate((id) => localStorage.setItem("gl-profile", id), PROFILE);
    state.archive = first.files;
    await page.reload();
    await waitForMap(page);
    await expect
        .poll(async () => Object.values(await ranks(page)).every((r) => r.length > 0), {
            timeout: 30_000,
        })
        .toBe(true);
    const at = await ranks(page);
    expect(at["relief"]).toHaveLength(1);
    expect(Math.min(...at["relief"])).toBeGreaterThan(Math.max(...at["dessous"]));
    expect(Math.max(...at["relief"])).toBeLessThan(Math.min(...at["dessus"]));
    await expect.poll(() => state.tiles, { timeout: 30_000 }).toBeGreaterThan(0);
    expect(state.asked.filter((rel) => !first.files.has(rel.split("?")[0] ?? ""))).toEqual([]);

    // The archive, opened again in the studio, gives back the same files.
    await openStudio(page);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Ouvrir…" }).click();
    await page.getByRole("button", { name: "Fichier zip…" }).click();
    await (await chooser).setFiles(first.path);
    const replace = page.getByRole("button", { name: "Remplacer le brouillon" });
    if (await replace.isVisible().catch(() => false)) await replace.click();
    await expect(page.locator(".gl-studio-statusline")).toContainText(PROFILE, {
        timeout: 60_000,
    });
    await tab(page, 0, "layers");
    await tab(page, 1, "relief");
    await tab(page, 2, "Données");
    await expect(page.locator(".gl-studio-source")).toContainText("Image");
    const second = await downloadArchive(page);
    for (const file of ["layers/relief/relief_config.json", "config/core/layers.json"]) {
        expect(new TextDecoder().decode(second.files.get(file)), file).toBe(
            new TextDecoder().decode(first.files.get(file))
        );
    }
    expect([...second.files.keys()].sort()).toEqual([...first.files.keys()].sort());

    expect(failures).toEqual([]);
    expect(await violations()).toEqual([]);
});
