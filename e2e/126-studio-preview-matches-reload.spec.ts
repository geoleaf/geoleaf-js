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
import type { BrowserContext, Page } from "@playwright/test";
import {
    NO_STUDIO,
    WORKSTATION_ROOT,
    hasStudio,
    openStudio,
    serveWorkstation,
    waitForMap,
} from "./helpers/studio-workstation.js";
import type { CoreMapApi, EarlyWin, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    deployedFile,
    positionInExtent,
    type LayerConfig,
    type ProfileBundle,
} from "./helpers/reference-profile.js";

/** The members of `GeoLeaf` the spec calls once the studio is loaded. */
interface StudioApi extends CoreMapApi {
    Studio: { close(): unknown };
}

/** The one member the reload waits for. */
interface LayersProbeApi {
    Layers?: { hasLayer?: (id: string) => boolean };
}

/** A file of the studio's draft store. */
interface DraftFile {
    path: string;
    base: Record<string, unknown>;
    overrides: [string, unknown][];
    removed: string[];
}

/** The record the studio keeps its draft in. */
interface DraftSnapshot {
    files: DraftFile[];
}

/** The served bundle, with the list of layers the reload adds to. */
interface WorkstationBundle extends ProfileBundle {
    layersFile: { layers: { id: string; configFile: string }[] };
}

/** What `serveLayer` hands back: the bundle to serve once set, and the deployed one's path. */
interface Served {
    bundle: string | null;
    path: string;
}

/** An engine layer, its id cut of its prefix. */
interface DrawnLayer {
    id: string;
    type: string;
    paint: unknown;
}

const ORIGIN = "https://studio-gate.geoleaf.test";
const PROFILE = REFERENCE_PROFILE;
// Made-up names, of no profile: the layer is created in the studio, the column read back there.
const LAYER = "reperes";
const COLUMN = "habitants";
/** Where the synthetic points start: the middle of the profile's extent. */
const MIDDLE = positionInExtent(0.5, 0.5);
const PREVIEW_PREFIX = `gl-studio-preview-${LAYER}-`;
const LAYER_PREFIX = `gl-${LAYER}-`;

/** Synthetic points over the profile's view: a category and a number per feature. */
const COLLECTION = {
    type: "FeatureCollection",
    features: Array.from({ length: 40 }, (_, i) => ({
        type: "Feature",
        geometry: {
            type: "Point",
            coordinates: [MIDDLE.lng + (i % 8) * 0.4, MIDDLE.lat + Math.floor(i / 8) * 0.4],
        },
        properties: {
            type: ["école", "mairie", "gare", "musée"][i % 4],
            [COLUMN]: 100 + i * i * 7,
        },
    })),
};

test.skip(!hasStudio, NO_STUDIO);
test.use({ serviceWorkers: "block", locale: "fr-FR" });

/**
 * A stored draft file as plain JSON — the studio's `materialize`, with no default to compare to:
 * keys switched off removed, then every override set. Kept this small on purpose: a divergence
 * from the studio's own reading makes the reloaded layer differ, so it shows red, never green.
 */
function materialize(file: DraftFile): Record<string, unknown> {
    const out = structuredClone(file.base);
    const keys = (p: string): string[] =>
        p
            .split("/")
            .slice(1)
            .map((k) => k.replaceAll("~1", "/").replaceAll("~0", "~"));
    // An object or an array, read by key; anything else ends the walk.
    const inside = (value: unknown): Record<string, unknown> | undefined =>
        typeof value === "object" && value !== null
            ? (value as Record<string, unknown>)
            : undefined;
    for (const pointer of file.removed) {
        const parts = keys(pointer);
        const last = parts.pop();
        let at: Record<string, unknown> | undefined = out;
        for (const k of parts) at = inside(at?.[k]);
        if (at && last !== undefined) delete at[last];
    }
    for (const [pointer, value] of file.overrides) {
        const parts = keys(pointer);
        const last = parts.pop();
        let at: Record<string, unknown> | undefined = out;
        for (const k of parts) at = at && inside((at[k] ??= {}));
        if (at && last !== undefined) at[last] = structuredClone(value);
    }
    return out;
}

/** Serves `deploy-local` from disk, the layer's data, and — once set — a rewritten bundle. */
async function serveLayer(context: BrowserContext): Promise<Served> {
    const state: Served = { bundle: null, path: "" };
    await serveWorkstation(context, ORIGIN, (pathname) => {
        if (pathname.endsWith(`/${PROFILE}/profile-bundle.json`)) {
            if (state.bundle) return { body: state.bundle, contentType: "application/json" };
            state.path = deployedFile(path.basename(WORKSTATION_ROOT), pathname);
            return null;
        }
        if (pathname.endsWith(`/layers/${LAYER}/data/${LAYER}.geojson`)) {
            return { body: JSON.stringify(COLLECTION), contentType: "application/geo+json" };
        }
        return null;
    });
    return state;
}

/** The engine layers whose id starts with a prefix, the prefix cut off. */
function engineLayers(page: Page, prefix: string): Promise<DrawnLayer[]> {
    return page.evaluate((pre) => {
        const native = (globalThis as Win<StudioApi>).GeoLeaf.Core.getMap().getNativeMap();
        return native
            .getStyle()
            .layers.filter((l) => l.id.startsWith(pre))
            .map((l) => ({
                id: l.id.slice(pre.length),
                type: l.type,
                paint: l.paint,
            }));
    }, prefix);
}

/** Opens the studio, adds the layer, imports its data and opens its default style. */
async function openLayerStyle(page: Page): Promise<void> {
    await page.goto(`${ORIGIN}/index.html`);
    await page.evaluate((id) => localStorage.setItem("gl-profile", id), PROFILE);
    await page.reload();
    await waitForMap(page);
    await openStudio(page);
    const bars = page.locator(".gl-studio-tabbar");
    const tab = (depth: number, label: string): Promise<void> =>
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
    await expect(page.locator(".gl-studio")).toContainText(COLUMN);
    await tab(2, "Styles");
    await tab(3, "default.json");
    await expect(page.locator(".gl-studio-preview button")).toBeVisible();
}

/** Goes to the first tab of a depth whose id matches, through the list that stands for the bar. */
async function visitTab(page: Page, depth: number, id: RegExp): Promise<void> {
    await page.evaluate(
        ({ d, source }) => {
            const select = document.querySelector(`#gl-studio-tabselect-${d}`) as HTMLSelectElement;
            const wanted = new RegExp(source, "i");
            select.value = [...select.options].find((o) => wanted.test(o.value))?.value ?? "";
            select.dispatchEvent(new Event("change"));
        },
        { d: depth, source: id.source }
    );
}

/**
 * Closes the studio, reads the layer's files back from its draft store, and reloads the
 * profile with the layer added to its default theme.
 */
async function reloadWithWrittenLayer(page: Page, served: Served): Promise<void> {
    // Closing flushes the autosave: the draft store then holds every change made.
    await page.evaluate(() => (globalThis as Win<StudioApi>).GeoLeaf.Studio.close());
    expect(
        await engineLayers(page, PREVIEW_PREFIX),
        "no temporary layer outlives the studio"
    ).toEqual([]);
    const snapshot = await page.evaluate(
        () =>
            new Promise<DraftSnapshot>((resolve, reject) => {
                const open = indexedDB.open("geoleaf-studio");
                open.onerror = () => reject(open.error);
                open.onsuccess = () => {
                    const read = open.result
                        .transaction("draft")
                        .objectStore("draft")
                        .get("current");
                    read.onsuccess = () => resolve(read.result as DraftSnapshot);
                    read.onerror = () => reject(read.error);
                };
            })
    );

    const files = new Map(snapshot.files.map((f) => [f.path, materialize(f)]));
    const config = files.get(`layers/${LAYER}/${LAYER}_config.json`);
    const style = files.get(`layers/${LAYER}/styles/default.json`);
    expect(config, "the studio wrote the layer's configuration").toBeTruthy();
    expect(style, "the studio wrote the layer's default style").toBeTruthy();

    const bundle = JSON.parse(fs.readFileSync(served.path, "utf8")) as WorkstationBundle;
    bundle.layersFile.layers.push({
        id: LAYER,
        configFile: `layers/${LAYER}/${LAYER}_config.json`,
    });
    // The points cluster as the AUTHOR's profile says, not the host's: the draft's module, or none.
    bundle.modules["cluster"] = files.get("config/plugins/cluster.json") ?? {};
    bundle.layerConfigs[LAYER] = config as LayerConfig;
    (bundle.layerStyleDocuments ??= {})[LAYER] = { default: style };
    const themes = bundle.themes.themes;
    const theme = themes.find((t) => t.id === bundle.themes.defaultTheme) ?? themes[0];
    theme?.layers.push({ id: LAYER, visible: true, style: "default" });
    served.bundle = JSON.stringify(bundle);

    await page.reload();
    await page.waitForFunction(
        (id) => (globalThis as EarlyWin<LayersProbeApi>).GeoLeaf?.Layers?.hasLayer?.(id),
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
        const row = (key: string) => page.locator(`.gl-studio-param[data-key="clustering.${key}"]`);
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
        await page.locator('select[id$="-grad-field"]').selectOption(COLUMN);
        await page.locator('select[id$="-grad-method"]').selectOption("equal");
        await page.locator('input[id$="-grad-count"]').fill("4");
        await page
            .locator(".gl-studio-assist button", { hasText: "Écrire le bloc gradué" })
            .click();
        // The preview follows the change: the block's four classes reach the engine.
        await expect
            .poll(async () => JSON.stringify(await engineLayers(page, PREVIEW_PREFIX)))
            .toContain(`"${COLUMN}"`);
        const seen = await engineLayers(page, PREVIEW_PREFIX);

        await reloadWithWrittenLayer(page, served);
        await expect.poll(() => engineLayers(page, LAYER_PREFIX)).toEqual(seen);
    });
});
