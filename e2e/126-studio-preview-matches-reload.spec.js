// @ts-check
/**
 * 126 — A STYLE SEEN IN THE STUDIO'S PREVIEW IS DRAWN THE SAME BY THE RELOADED PROFILE
 *
 * The studio previews a style on the host map through the core's restyling path, while a profile
 * that is loaded draws the same style through the style loader. Two paths, one promise: what the
 * author saw is what the application shows. What only the delivered bundles in a real engine
 * establish:
 *
 * - the engine layers the preview builds — paint included — are those the reloaded profile
 *   builds, for rules written by the categorized assistant;
 * - the same holds for a graduated `classes` block, which the preview resolves itself (the core's
 *   restyling takes rules, not the block) while the reloaded profile resolves it at load;
 * - no temporary layer is left once the studio closes.
 *
 * The files compared are THE ONES THE STUDIO WROTE: read back from its draft store, materialized
 * here, and served as the reloaded profile's layer. The studio has no export yet, so the draft
 * store is the only place they can be read from.
 *
 * ⚠️ WORKSTATION VARIANT ONLY. The studio is shipped by `deploy-local` alone, which CI never
 * builds (`npm run build:deploy:local`). The variant is served here FROM DISK, under a host no
 * request leaves, so no server and no vhost is involved; without the variant the spec skips and
 * says so.
 */

import fs from "node:fs";
import path from "node:path";

import { test, expect } from "./helpers/test.js";
import {
    NO_STUDIO,
    WORKSTATION_ROOT,
    hasStudio,
    openStudio,
    serveWorkstation,
    waitForMap,
} from "./helpers/studio-workstation.js";

const ORIGIN = "https://studio-gate.geoleaf.test";
const PROFILE = "tourism";
const LAYER = "sites";
const PREVIEW_PREFIX = `gl-studio-preview-${LAYER}-`;
const LAYER_PREFIX = `gl-${LAYER}-`;

/** Synthetic points over the tourism profile's view: a category and a number per feature. */
const COLLECTION = {
    type: "FeatureCollection",
    features: Array.from({ length: 40 }, (_, i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [5 + (i % 8) * 0.4, 44 + Math.floor(i / 8) * 0.4] },
        properties: {
            type: ["école", "mairie", "gare", "musée"][i % 4],
            population: 100 + i * i * 7,
        },
    })),
};

test.skip(!hasStudio, NO_STUDIO);
test.use({ serviceWorkers: "block", locale: "fr-FR" });

/**
 * A stored draft file as plain JSON — the studio's `materialize`, with no default to compare to:
 * keys switched off removed, then every override set. Kept this small on purpose: a divergence
 * from the studio's own reading makes the reloaded layer differ, so it shows red, never green.
 *
 * @param {{ base: Record<string, unknown>, overrides: Array<[string, unknown]>, removed: string[] }} file
 * @returns {Record<string, unknown>}
 */
function materialize(file) {
    const out = structuredClone(file.base);
    const keys = (/** @type {string} */ p) =>
        p
            .split("/")
            .slice(1)
            .map((k) => k.replaceAll("~1", "/").replaceAll("~0", "~"));
    for (const pointer of file.removed) {
        const parts = keys(pointer);
        const last = parts.pop();
        /** @type {any} */ let at = out;
        for (const k of parts) at = at?.[k];
        if (at && last !== undefined) delete at[last];
    }
    for (const [pointer, value] of file.overrides) {
        const parts = keys(pointer);
        const last = parts.pop();
        /** @type {any} */ let at = out;
        for (const k of parts) at = at[k] ??= {};
        if (last !== undefined) at[last] = structuredClone(value);
    }
    return out;
}

/**
 * Serves `deploy-local` from disk, the layer's data, and — once set — a rewritten bundle.
 *
 * @param {import("@playwright/test").BrowserContext} context
 */
async function serveLayer(context) {
    /** @type {{ bundle: string | null, path: string }} */
    const state = { bundle: null, path: "" };
    await serveWorkstation(context, ORIGIN, (pathname) => {
        if (pathname.endsWith(`/${PROFILE}/profile-bundle.json`)) {
            if (state.bundle) return { body: state.bundle, contentType: "application/json" };
            state.path = path.join(WORKSTATION_ROOT, pathname);
            return null;
        }
        if (pathname.endsWith(`/layers/${LAYER}/data/${LAYER}.geojson`)) {
            return { body: JSON.stringify(COLLECTION), contentType: "application/geo+json" };
        }
        return null;
    });
    return state;
}

/**
 * The engine layers whose id starts with a prefix, the prefix cut off.
 *
 * @param {import("@playwright/test").Page} page
 * @param {string} prefix
 */
function engineLayers(page, prefix) {
    return page.evaluate((pre) => {
        const native = /** @type {any} */ (globalThis).GeoLeaf.Core.getMap().getNativeMap();
        return native
            .getStyle()
            .layers.filter((/** @type {any} */ l) => l.id.startsWith(pre))
            .map((/** @type {any} */ l) => ({
                id: l.id.slice(pre.length),
                type: l.type,
                paint: l.paint,
            }));
    }, prefix);
}

/**
 * Opens the studio, adds the layer, imports its data and opens its default style.
 *
 * @param {import("@playwright/test").Page} page
 */
async function openLayerStyle(page) {
    await page.goto(`${ORIGIN}/index.html`);
    await page.evaluate((id) => localStorage.setItem("gl-profile", id), PROFILE);
    await page.reload();
    await waitForMap(page);
    await openStudio(page);
    const bars = page.locator(".gl-studio-tabbar");
    const tab = (/** @type {number} */ depth, /** @type {string} */ label) =>
        bars.nth(depth).locator('[role="tab"]').filter({ hasText: label }).first().click();
    await tab(0, "layers");
    await bars.nth(1).locator('[role="tab"][aria-label="Ajouter une couche"]').click();
    await page.fill("#gl-studio-new-layer", LAYER);
    await page.locator("#gl-studio-new-layer").press("Enter");
    await tab(2, "Données");
    await page
        .locator('.gl-studio input[type="file"]')
        .first()
        .setInputFiles({
            name: `${LAYER}.geojson`,
            mimeType: "application/geo+json",
            buffer: Buffer.from(JSON.stringify(COLLECTION)),
        });
    await expect(page.locator(".gl-studio")).toContainText("population");
    await tab(2, "Styles");
    await tab(3, "default.json");
    await expect(page.locator(".gl-studio-preview button")).toBeVisible();
}

/**
 * Goes to the first tab of a depth whose id matches, through the list that stands for the bar.
 *
 * @param {import("@playwright/test").Page} page
 * @param {number} depth
 * @param {RegExp} id
 */
async function visitTab(page, depth, id) {
    await page.evaluate(
        ([d, source]) => {
            const select = /** @type {HTMLSelectElement} */ (
                document.querySelector(`#gl-studio-tabselect-${d}`)
            );
            const wanted = new RegExp(String(source), "i");
            select.value = [...select.options].find((o) => wanted.test(o.value))?.value ?? "";
            select.dispatchEvent(new Event("change"));
        },
        [depth, id.source]
    );
}

/**
 * Closes the studio, reads the layer's files back from its draft store, and reloads the
 * profile with the layer added to its default theme.
 *
 * @param {import("@playwright/test").Page} page
 * @param {{ bundle: string | null, path: string }} served
 */
async function reloadWithWrittenLayer(page, served) {
    // Closing flushes the autosave: the draft store then holds every change made.
    await page.evaluate(() => /** @type {any} */ (globalThis).GeoLeaf.Studio.close());
    expect(
        await engineLayers(page, PREVIEW_PREFIX),
        "no temporary layer outlives the studio"
    ).toEqual([]);
    const snapshot = await page.evaluate(
        () =>
            new Promise((resolve, reject) => {
                const open = indexedDB.open("geoleaf-studio");
                open.onerror = () => reject(open.error);
                open.onsuccess = () => {
                    const read = open.result
                        .transaction("draft")
                        .objectStore("draft")
                        .get("current");
                    read.onsuccess = () => resolve(read.result);
                    read.onerror = () => reject(read.error);
                };
            })
    );

    const files = new Map(
        /** @type {any} */ (snapshot).files.map((/** @type {any} */ f) => [f.path, materialize(f)])
    );
    const config = files.get(`layers/${LAYER}/${LAYER}_config.json`);
    const style = files.get(`layers/${LAYER}/styles/default.json`);
    expect(config, "the studio wrote the layer's configuration").toBeTruthy();
    expect(style, "the studio wrote the layer's default style").toBeTruthy();

    const bundle = JSON.parse(fs.readFileSync(served.path, "utf8"));
    bundle.layersFile.layers.push({
        id: LAYER,
        configFile: `layers/${LAYER}/${LAYER}_config.json`,
    });
    // The points cluster as the AUTHOR's profile says, not the host's: the draft's module, or none.
    bundle.modules.cluster = files.get("config/plugins/cluster.json") ?? {};
    bundle.layerConfigs[LAYER] = config;
    bundle.layerStyleDocuments[LAYER] = { default: style };
    const themes = bundle.themes.themes;
    const theme =
        themes.find((/** @type {any} */ t) => t.id === bundle.themes.defaultTheme) ?? themes[0];
    theme.layers.push({ id: LAYER, visible: true, style: "default" });
    served.bundle = JSON.stringify(bundle);

    await page.reload();
    await page.waitForFunction(
        (id) => /** @type {any} */ (globalThis).GeoLeaf?.Layers?.hasLayer?.(id),
        LAYER,
        {
            timeout: 60_000,
        }
    );
}

test.describe("the studio's preview is the reloaded profile's drawing", () => {
    test("rules written by the categorized assistant", async ({ page, context }) => {
        const served = await serveLayer(context);
        await openLayerStyle(page);
        await page
            .locator(".gl-studio-assist button", { hasText: "Écrire une règle par valeur" })
            .click();
        await page.locator(".gl-studio-preview button", { hasText: "Voir sur la carte" }).click();
        await expect.poll(() => engineLayers(page, PREVIEW_PREFIX)).not.toEqual([]);
        await expect
            .poll(async () => JSON.stringify(await engineLayers(page, PREVIEW_PREFIX)))
            .toContain("musée");
        const seen = await engineLayers(page, PREVIEW_PREFIX);

        await reloadWithWrittenLayer(page, served);
        await expect.poll(() => engineLayers(page, LAYER_PREFIX)).toEqual(seen);
    });

    test("points clustered by the layer, in the cluster style its form writes", async ({
        page,
        context,
    }) => {
        const served = await serveLayer(context);
        await openLayerStyle(page);
        await page.locator(".gl-studio-preview button", { hasText: "Voir sur la carte" }).click();
        await expect.poll(() => engineLayers(page, PREVIEW_PREFIX)).not.toEqual([]);
        // The host's profile clusters its points; the author's says nothing yet.
        expect((await engineLayers(page, PREVIEW_PREFIX)).map((l) => l.id)).not.toContain(
            "clusters"
        );

        await visitTab(page, 2, /config/i);
        const row = (/** @type {string} */ key) =>
            page.locator(`.gl-studio-param[data-key="clustering.${key}"]`);
        await row("enabled").locator(".gl-studio-param__switch").check();
        const on = row("enabled").locator('input:not(.gl-studio-param__switch)[type="checkbox"]');
        if (!(await on.isChecked())) await on.check({ force: true });
        await row("style.weight").locator(".gl-studio-param__switch").check();
        const width = row("style.weight").locator('input[type="number"]');
        await width.fill("7");
        await width.press("Tab");
        await expect
            .poll(async () => JSON.stringify(await engineLayers(page, PREVIEW_PREFIX)))
            .toContain('"circle-stroke-width":7');
        const seen = await engineLayers(page, PREVIEW_PREFIX);
        expect(seen.map((l) => l.id)).toContain("clusters");

        await reloadWithWrittenLayer(page, served);
        await expect.poll(() => engineLayers(page, LAYER_PREFIX)).toEqual(seen);
    });

    test("a graduated block, resolved by the preview as the profile resolves it", async ({
        page,
        context,
    }) => {
        const served = await serveLayer(context);
        await openLayerStyle(page);
        await page.locator(".gl-studio-preview button", { hasText: "Voir sur la carte" }).click();
        await expect.poll(() => engineLayers(page, PREVIEW_PREFIX)).not.toEqual([]);
        await page.locator('select[id$="-grad-field"]').selectOption("population");
        await page.locator('select[id$="-grad-method"]').selectOption("equal");
        await page.locator('input[id$="-grad-count"]').fill("4");
        await page
            .locator(".gl-studio-assist button", { hasText: "Écrire le bloc gradué" })
            .click();
        // The preview follows the change: the block's four classes reach the engine.
        await expect
            .poll(async () => JSON.stringify(await engineLayers(page, PREVIEW_PREFIX)))
            .toContain('"population"');
        const seen = await engineLayers(page, PREVIEW_PREFIX);

        await reloadWithWrittenLayer(page, served);
        await expect.poll(() => engineLayers(page, LAYER_PREFIX)).toEqual(seen);
    });
});
