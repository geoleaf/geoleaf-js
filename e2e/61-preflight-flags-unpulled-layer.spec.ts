/**
 * 61 — "CAN I LEAVE?" FLAGS A LAYER THAT IS NOT ON THE DEVICE, ON THE SHIPPED BUNDLE.
 *
 * The gesture this proves: the user opens the offline panel before leaving. A layer that
 * declares a pull source and was never downloaded is flagged; once downloaded, it no longer is;
 * and the check answers with the network cut, with no request.
 *
 * What no unit suite can give: the core's check (`Storage.preflight`) reading the real stores
 * of the shipped bundle, the offline panel showing it next to the download, and the browser's
 * own persistence verdict — which the PWA requested at boot and only LOGGED.
 *
 * 🛑 WHAT MAKES IT FALSIFIABLE. On both shipped bundles, two layers were reported "declared,
 * never pulled" FOREVER: the report judged "declared" on `offline.enabled`, the pull on
 * `offline.source.url`, and a layer with the first and not the second can never be pulled —
 * one layer of the profile declares no source; the proof layer has its source removed by the
 * deploy build. A check built on that report would flag, on a fresh boot, exactly what this
 * spec asks it to flag — and come out green having proved nothing. So the spec asserts BOTH
 * halves: the sourced layer IS flagged, the unsourced one is NOT, then the counter-case.
 *
 * ⚠️ The source is injected by route (spec 54's pattern): the deploy build strips the proof
 * backend, so no shipped layer carries one.
 */

import type { BrowserContext, Locator, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { openPane } from "./helpers/shell.js";
import { readRecord, GEOLEAF_DB } from "./helpers/idb.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { assertZeroNetwork, goOffline } from "./helpers/offline.js";
import { OGC, armPullSource, row as pulledRow, type PulledRow } from "./helpers/paged-pull.js";
import type { Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleRoute,
    layerWith,
    positionInExtent,
} from "./helpers/reference-profile.js";

/** The layer that receives the pull source: a point layer read first on the device. */
const LAYER = layerWith(
    { geometry: "point", localFile: true, offline: true },
    "une couche de points lue d'abord sur l'appareil"
);
/** A layer read first on the device that declares NOTHING to pull. */
const UNSOURCED = layerWith(
    { offline: true, where: (layer) => layer.id !== LAYER.id && !layer.offline?.source?.url },
    "une couche lue d'abord sur l'appareil, sans source de rapatriement"
);
/** Where the served entities start from: inside the profile's extent, on no feature of it. */
const HEART = positionInExtent(0.5, 0.5);

/** The stored download selection, reduced to what this spec reads. */
interface SelectionRecord {
    value?: { vectorZone?: { source?: string } };
}

/** What the core's check answers, reduced to what this spec reads. */
interface Preflight {
    layers?: { layerId: string; status?: string }[];
}

/** What this spec calls on the page. */
interface Api {
    Storage: { whenReady(): Promise<unknown>; preflight(): Promise<Preflight> };
}

// It downloads: a browser of its own, so the next spec does not pay for its storage —
// see `ownBrowser` in `helpers/test.js`.
test.use({ baseURL: baseURL("full"), ownBrowser: "61-preflight-flags-unpulled-layer" });

const ORIGIN = baseURL("full");

/** An entity as an OGC API Features server returns it, inside the declared extent. */
function row(id: number): PulledRow {
    const served = pulledRow(id, [HEART.lng, HEART.lat]);
    return { ...served, properties: { ...served.properties, title: `Site 61-${id}` } };
}

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** Serves the collection. */
async function serveCollection(context: BrowserContext): Promise<() => number> {
    let asked = 0;
    await context.route(`${OGC}/**`, async (route) => {
        asked += 1;
        const features = [row(1), row(2)];
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                type: "FeatureCollection",
                numberMatched: features.length,
                numberReturned: features.length,
                features,
                links: [],
            }),
        });
    });
    return () => asked;
}

/** The check's row for a layer, or its absence. */
const rowOf = (page: Page, id: string): Locator =>
    page.locator(`.gl-cache-preflight__layer[data-layer-id="${id}"]`);

test("[offline] the check flags a layer never downloaded — and only it — then clears it", async ({
    page,
    context,
}) => {
    test.setTimeout(150_000);
    // The pull source, in the served bundle (GET 200 only), with its origin declared: the profile
    // declares its data origins and refuses a pull from any other one.
    await armPullSource(page, { bundleRoute: bundleRoute(), layerId: LAYER.id });
    const askedCount = await serveCollection(context);

    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20_000 });
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Storage.whenReady());

    // Open the offline panel — where the device is prepared, and where the check lives.
    await openPane(page, "offline-ui.cache");
    await expect(page.locator("#gl-cache-panel")).toHaveCount(1, { timeout: 5_000 });
    const check = page.locator(".gl-cache-preflight");
    await expect(check).toBeVisible({ timeout: 10_000 });

    // ① The sourced layer, never downloaded, is flagged — and the device is not ready.
    await expect(rowOf(page, LAYER.id)).toHaveAttribute("data-status", "declaredNeverPulled");
    await expect(rowOf(page, LAYER.id)).toHaveAttribute("data-alert", "true");
    await expect(check).toHaveAttribute("data-verdict", "notReady");

    // ② The layer read locally but with NOTHING to pull is not listed at all: it was red for
    // ever under the former predicate, on every device.
    await expect(rowOf(page, UNSOURCED.id)).toHaveCount(0);

    // ③ The browser's own verdict on keeping the data is SHOWN — headless Chromium refuses it.
    await expect(page.locator(".gl-cache-preflight__persistence")).toHaveAttribute(
        "data-persistence",
        "bestEffort"
    );

    // ④ Counter-case: once downloaded, the same layer is no longer flagged.
    const before = askedCount();
    await page.locator(".gl-cache-zone__buttons .gl-btn").nth(1).click();
    await expect
        .poll(
            async () => {
                const saved = await readRecord<SelectionRecord>(page, {
                    db: GEOLEAF_DB,
                    store: "preferences",
                    key: `cache_layer_selection_${REFERENCE_PROFILE}`,
                });
                return saved?.value?.vectorZone?.source ?? null;
            },
            { timeout: 10_000 }
        )
        .toBe("profile");
    const download = page.locator("#gl-cache-download");
    await expect(download).toBeEnabled({ timeout: 30_000 });
    await download.click();
    await expect.poll(askedCount, { timeout: 60_000 }).toBeGreaterThan(before);
    await expect(download).toBeEnabled({ timeout: 60_000 });
    await expect(rowOf(page, LAYER.id)).toHaveAttribute("data-status", "pulled", {
        timeout: 15_000,
    });
    await expect(rowOf(page, LAYER.id)).toHaveAttribute("data-alert", "false");

    // ⑤ With the network cut, the check still answers — from the device, with no request to
    // the application's origin nor to the source.
    await goOffline(context, page);
    // Held in an object: the compiler does not follow an assignment made inside a callback.
    const answer: { check: Preflight | null } = { check: null };
    await assertZeroNetwork(
        context,
        async () => {
            answer.check = await page.evaluate(() =>
                (window as Win<Api>).GeoLeaf.Storage.preflight()
            );
        },
        {
            allow: [
                new RegExp(
                    `^(?!${ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?!${OGC.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`
                ),
            ],
        }
    );
    const pulled = answer.check?.layers?.find((l) => l.layerId === LAYER.id);
    expect(pulled?.status).toBe("pulled");
});
