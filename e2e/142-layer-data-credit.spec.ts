/**
 * 142 — A DATA LAYER CARRIES ITS CREDIT TO THE MAP'S ATTRIBUTION
 *
 * A data layer (GeoJSON here) declares where its data comes from with `data.attribution`, and under
 * which licence with `data.licence`. Both must reach the map's attribution while the layer is
 * shown: "credit · licence". Before, the schema had no credit key outside an image layer, and
 * `data.licence` was accepted and read by nothing — a profile could not credit its data at all.
 *
 * What only the delivered bundle establishes: the profile read by the runtime, the layer built by
 * the loader, and the credit drawn by the core's attribution control. A layer of points of the
 * reference profile, shown by the start theme, is given a credit and a licence on the wire, in
 * the bundle the runtime reads.
 *
 * ⚠️ The layer is drawn from zoom 5.8 on — a scale window laid on its styles in the same bundle,
 * whatever the profile declares itself — and the map starts below it: there, the layer is not
 * drawn and its credit must NOT show. Centred on one of its features at zoom 8, it is.
 *
 * Seen RED on the deployed build that preceded the fix: at zoom 8 the attribution showed the
 * basemap's credit only.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { CoreMapApi, LayersApi, Win } from "./helpers/page-api.js";
import {
    bundleLayer,
    layerFeatures,
    layerWith,
    rewriteBundle,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** A layer of points read from a local file, on the map right after the boot. */
const LAYER = layerWith(
    {
        localFile: true,
        atBoot: true,
        live: false,
        where: (layer) => layerFeatures(layer).every((f) => f.geometry.type === "Point"),
    },
    "une couche de points lue d'un fichier local et montrée par le thème de départ"
);
const CREDIT = "© E2E Cartothèque";
const LICENCE = "Licence E2E 2.0";
/** The scale window of the layer: drawn from zoom 5.8 on. */
const SCALE_WINDOW = { minScale: 4000000, maxScale: 5000 };

test("[attribution] une couche de données affiche son crédit et sa licence", async ({
    page,
    context,
}) => {
    const witness = { windows: 0 };
    const patched = await rewriteBundle(context, (bundle) => {
        const cfg = bundleLayer(bundle, LAYER);
        cfg.data = { ...(cfg.data ?? {}), attribution: CREDIT, licence: LICENCE };
        const styles = Object.values(bundle.layerStyleDocuments?.[LAYER.id] ?? {}) as Record<
            string,
            unknown
        >[];
        for (const style of styles) {
            style["scaleConfig"] = SCALE_WINDOW;
            witness.windows += 1;
        }
    });

    // Up to the end of the boot: it still frames the map after the first layers are there, and would
    // take back the jump made below.
    await installSignals(page);
    await bootPage(page);
    await expect.poll(() => patched.served, { timeout: 20_000 }).toBeGreaterThan(0);
    expect(witness.windows, "la fenêtre d'échelle a été posée sur les styles").toBeGreaterThan(0);
    await expect
        .poll(
            () =>
                page.evaluate(
                    (id) => (window as Win<LayersApi>).GeoLeaf.Layers.getFeatureCount(id),
                    LAYER.id
                ),
            { timeout: 30_000 }
        )
        .toBeGreaterThan(0);

    const attribution = page.locator(".maplibregl-ctrl-attrib-inner");
    await expect(attribution).toBeAttached({ timeout: 15_000 });
    // Below the layer's zoom window: not drawn, no credit.
    await expect(attribution).not.toContainText(CREDIT);

    await page.evaluate((id) => {
        const gl = (window as Win<LayersApi & CoreMapApi>).GeoLeaf;
        const [lng, lat] = gl.Layers.getFeatures(id)[0]?.geometry.coordinates as [number, number];
        gl.Core.getMap()
            .getNativeMap()
            .jumpTo({ center: [lng, lat], zoom: 8 });
    }, LAYER.id);
    await expect(attribution).toContainText(`${CREDIT} · ${LICENCE}`, { timeout: 15_000 });
});
