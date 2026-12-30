/**
 * 109 — « STOP » STAYS FOR THE WHOLE OF A DOWNLOAD STARTED RIGHT AFTER ANOTHER
 *
 * The bar of the first download was hidden by a timer a few seconds after its success, whatever
 * had started meanwhile: the second download ran on without its bar, and could no longer be
 * stopped. Held here on the bundle, by a page of the second pull kept waiting past that delay.
 *
 * 🛑 THIS TEST LIVED IN `55-stop-stops-the-pull`, AND ITS FIRST PUBLIC RUN TIMED OUT BEFORE ITS
 * BODY — `browser.newContext: Test ended`, 60 s into the hook (run 46542110852, 01/12/2026). The
 * timeline of that run shows why: it ran in the worker of the test before it, which downloads, and
 * a browser whose last context left tens of megabytes behind stalls its next context
 * (`ownBrowser`, `helpers/test.js`). That option is per FILE, so a second downloading test needs a
 * second file.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import {
    PAGE_SIZE,
    armPullSource,
    downloadWithProfileZone,
    row,
    servePagedCollection,
} from "./helpers/paged-pull.js";
import {
    REFERENCE_PROFILE,
    bundleRoute,
    layerWith,
    positionInExtent,
} from "./helpers/reference-profile.js";

/** The layer that receives the pull source. */
const LAYER = layerWith(
    { geometry: "point", localFile: true, offline: true },
    "une couche de points lue d'abord sur l'appareil"
);
/** Where the pulled entities start from: inside the profile's extent, on no feature of it. */
const HEART = positionInExtent(0.5, 0.5);

test.use({ baseURL: baseURL("full"), ownBrowser: "109-stop-stays-for-next-download" });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

test("[offline] « Arrêter » reste pendant un téléchargement lancé juste après un succès", async ({
    page,
    context,
}) => {
    test.setTimeout(150000);
    // The reference profile declares its data origins, and refuses a pull from any other one
    // before its first request: the helper declares the source's origin, and says so.
    const witness = await armPullSource(page, { bundleRoute: bundleRoute(), layerId: LAYER.id });
    const source = await servePagedCollection(
        context,
        [1, 2, 3, 4, 5, 6, 7, 8].map((id) => row(id, [HEART.lng, HEART.lat]))
    );
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    await downloadWithProfileZone(page, REFERENCE_PROFILE);
    // The END of the first download, read on what only a success writes: the button is also
    // enabled before the download greys it.
    await expect(page.locator("#gl-cache-progress-text")).toContainText("ressources téléchargées", {
        timeout: 60000,
    });
    await expect(page.locator("#gl-cache-download")).toBeEnabled();
    // A pull refused for its origin would leave the second download with nothing to hold.
    expect(witness.declared, "the source's origin was declared in the bundle").toBeGreaterThan(0);

    // No zone gesture and no wait for the notice: the second download starts inside the delay
    // after which the first one hides the bar.
    const held = source.hold(PAGE_SIZE);
    await page.locator("#gl-cache-download").click();
    await held.reachedAt;
    // Longer than that delay, shorter than the 10 s the worker allows a held request.
    await page.waitForTimeout(4000);
    const visible = await page.locator("#gl-cache-stop").isVisible();
    held.release();
    expect(visible, "« Arrêter » a disparu pendant le téléchargement").toBe(true);
});
