/**
 * A tilted map with terrain shows no empty band at low zoom — the terrain waits for a zoom floor.
 *
 * ## The defect
 *
 * A profile that opens on a basemap in relief, tilted, framed on its whole extent, starts at a low
 * zoom. At that zoom the engine's terrain draws nothing past a distance: a band of empty
 * background crossed the top of the map, with a cut corner, on the desktop and the phone.
 * Measured: it goes with the terrain, not with the extent, and from zoom 5.5 on.
 *
 * The reference profile declares a basemap that starts in relief, without opening on it: the
 * bundle the page receives makes it the default one.
 *
 * ## What the spec demands
 *
 * At the opening framing, the map is tilted and holds no terrain; zoomed in to 7, at rest, the
 * terrain is there; zoomed back out, it is gone again.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { EngineMap, Win } from "./helpers/page-api.js";
import { basemaps, rewriteBundle } from "./helpers/reference-profile.js";

/** The path this spec takes to the engine map. */
interface Api {
    Core: { getAdapter(): { getNativeMap(): EngineMap } };
}

// The suite turns the demo's relief off at boot (`helpers/test.js`): this spec is about it.
test.use({
    baseURL: baseURL("core"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
    relief: true,
});

/** The basemap of the profile that starts in relief (`terrain.default3D`). */
const RELIEF = (() => {
    const found = basemaps().find((b) => b.terrain?.["default3D"] === true);
    if (!found) throw new Error("le profil de référence n'a pas de fond qui démarre en relief");
    return found;
})();

function camera(page: Page): Promise<{ zoom: number; pitch: number; terrain: boolean }> {
    return page.evaluate(() => {
        const m = (window as Win<Api>).GeoLeaf.Core.getAdapter().getNativeMap();
        return { zoom: m.getZoom(), pitch: m.getPitch(), terrain: !!m.getTerrain() };
    });
}

async function zoomTo(page: Page, zoom: number): Promise<void> {
    await page.evaluate((z) => {
        (window as Win<Api>).GeoLeaf.Core.getAdapter().getNativeMap().jumpTo({ zoom: z });
    }, zoom);
}

test("relief coupé sous le plancher de zoom, revenu au-dessus", async ({ page }) => {
    const witness = await rewriteBundle(page, (bundle) => {
        for (const basemap of Object.values(bundle.basemaps.basemaps)) {
            basemap.defaultBasemap = basemap.id === RELIEF.id;
        }
    });
    await installSignals(page);
    await bootPage(page);
    expect(witness.served, "the relief basemap was made the default one").toBeGreaterThan(0);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });

    const opening = await camera(page);
    expect(opening.zoom, "le cadrage d'ouverture n'est plus sous le plancher").toBeLessThan(6);
    expect(opening.pitch).toBeGreaterThan(30);
    expect(opening.terrain, "relief posé sous le plancher : la bande vide revient").toBe(false);

    await zoomTo(page, 7);
    await expect.poll(async () => (await camera(page)).terrain, { timeout: 10_000 }).toBe(true);

    await zoomTo(page, 4.5);
    await expect.poll(async () => (await camera(page)).terrain, { timeout: 10_000 }).toBe(false);
});
