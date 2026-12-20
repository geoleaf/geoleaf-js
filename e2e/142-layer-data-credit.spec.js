// @ts-check
/**
 * 142 — A DATA LAYER CARRIES ITS CREDIT TO THE MAP'S ATTRIBUTION
 *
 * A data layer (GeoJSON here) declares where its data comes from with `data.attribution`, and under
 * which licence with `data.licence`. Both must reach the map's attribution while the layer is
 * shown: "credit · licence". Before, the schema had no credit key outside an image layer, and
 * `data.licence` was accepted and read by nothing — a profile could not credit its data at all.
 *
 * What only the delivered bundle establishes: the profile read by the runtime, the layer built by
 * the loader, and the credit drawn by the core's attribution control. The tourism profile's
 * `villes_principales`, shown by the start theme, is given a credit and a licence on the wire, in
 * the bundle the runtime reads.
 *
 * ⚠️ The layer is drawn from zoom 5.8 on (its style's scale window), and the map starts below it:
 * there, the layer is not drawn and its credit must NOT show. Centred on a city at zoom 8, it is.
 *
 * Seen RED on the deployed build that preceded the fix: at zoom 8 the attribution showed the
 * basemap's credit only.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const LAYER = "villes_principales";
const CREDIT = "© E2E Cartothèque";
const LICENCE = "Licence E2E 2.0";

test("[attribution] une couche de données affiche son crédit et sa licence", async ({
    page,
    context,
}) => {
    let patched = 0;
    await context.route("**/profiles/tourism/profile-bundle.json**", async (route) => {
        const response = await route.fetch();
        if (route.request().method() !== "GET" || response.status() !== 200) {
            return route.fulfill({ response });
        }
        const bundle = await response.json();
        const cfg = bundle.layerConfigs?.[LAYER];
        if (!cfg) throw new Error(`le bundle ne porte plus la couche \`${LAYER}\``);
        cfg.data = { ...(cfg.data ?? {}), attribution: CREDIT, licence: LICENCE };
        patched += 1;
        return route.fulfill({ response, json: bundle });
    });
    await page.addInitScript(() => localStorage.setItem("gl-profile", "tourism"));

    // Up to the end of the boot: it still frames the map after the first layers are there, and would
    // take back the jump made below.
    await installSignals(page);
    await bootPage(page);
    await expect.poll(() => patched, { timeout: 20_000 }).toBeGreaterThan(0);
    await expect
        .poll(
            () =>
                page.evaluate(
                    (id) => /** @type {any} */ (window).GeoLeaf.Layers.getFeatureCount(id),
                    LAYER
                ),
            { timeout: 30_000 }
        )
        .toBeGreaterThan(0);

    const attribution = page.locator(".maplibregl-ctrl-attrib-inner");
    await expect(attribution).toBeAttached({ timeout: 15_000 });
    // Below the layer's zoom window: not drawn, no credit.
    await expect(attribution).not.toContainText(CREDIT);

    await page.evaluate((id) => {
        const gl = /** @type {any} */ (window).GeoLeaf;
        const [lng, lat] = gl.Layers.getFeatures(id)[0].geometry.coordinates;
        gl.Core.getMap()
            .getNativeMap()
            .jumpTo({ center: [lng, lat], zoom: 8 });
    }, LAYER);
    await expect(attribution).toContainText(`${CREDIT} · ${LICENCE}`, { timeout: 15_000 });
});
