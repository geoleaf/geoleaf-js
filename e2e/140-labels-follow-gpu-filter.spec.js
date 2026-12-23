// @ts-check
/**
 * 140 — THE LABEL OF A FEATURE FILTERED OUT ON THE GPU PATH GOES WITH IT
 *
 * A layer whose features all carry a unique id is filtered on the GPU: an id-match written to
 * its sub-layers' filters, no data re-fed. The label layer is built over the same source but
 * outside those sub-layers, so the filter never reached it: the features went, their labels
 * stayed on the map. Seen at the recette on `armoires`, labelled for the test: half the cabinets
 * filtered out, every label still drawn.
 *
 * The profile is `reunion`, rewritten on the wire: a label, bounded in tilt, on the
 * style of `armoires` (points, not clustered, an id on every feature). The bound must survive the
 * composition — it lives in the label layer's own filter.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMap, selectProfile } from "./helpers/boot.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const PROFILE = "reunion";
const LAYER = "armoires";
const LABEL_LAYER = `gl-${LAYER}-label-text`;
const MAX_PITCH = 45;
const WAIT_MS = 30_000;

/**
 * Labels `armoires` on the wire. Returns the witness that it bit.
 *
 * @param {import("@playwright/test").BrowserContext} context
 */
async function labelCabinets(context) {
    const witness = { bundle: 0 };
    await context.route(`**/profiles/${PROFILE}/profile-bundle.json**`, async (route) => {
        const bundle = await (await route.fetch()).json();
        bundle.themes.defaultTheme = "eclairage"; // the lighting theme shows the layers judged here
        const doc = bundle.layerStyleDocuments?.[LAYER];
        const style = doc && Object.values(doc)[0];
        if (!style) throw new Error("le profil ne porte plus le style visé : la spec ne mord plus");
        style.label = {
            enabled: true,
            visibleByDefault: true,
            maxPitch: MAX_PITCH,
            field: "id",
            font: { sizePt: 8 },
            color: "#1f2937",
        };
        witness.bundle++;
        await route.fulfill({ json: bundle });
    });
    return witness;
}

/**
 * The ids of the labels the engine has placed once it rendered.
 *
 * @param {import("@playwright/test").Page} page
 * @returns {Promise<string[]>}
 */
function placedLabelIds(page) {
    return page.evaluate(
        (id) =>
            new Promise((resolve) => {
                const native = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
                native.once("idle", () => {
                    const ids = native
                        .queryRenderedFeatures(undefined, { layers: [id] })
                        .map((/** @type {any} */ f) => String(f.properties.id));
                    resolve([...new Set(ids)].sort());
                });
                native.triggerRepaint();
            }),
        LABEL_LAYER
    );
}

test("le filtre au chemin GPU retire aussi les étiquettes", async ({ page, context }) => {
    await selectProfile(page, PROFILE);
    const witness = await labelCabinets(context);
    await page.goto("/");
    await bootMap(page);
    expect(witness.bundle, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);

    // The layer shown, the view framed on its features.
    await page.evaluate((layerId) => {
        const gl = /** @type {any} */ (window).GeoLeaf;
        gl.Layers.setVisibility(layerId, true);
    }, LAYER);
    await page.waitForFunction(
        (id) => !!(/** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap().getLayer(id)),
        LABEL_LAYER,
        { timeout: WAIT_MS }
    );
    await page.evaluate((layerId) => {
        const gl = /** @type {any} */ (window).GeoLeaf;
        const native = gl.Core.getMap().getNativeMap();
        const sourceId = gl.Core.getMap().getLayerRegistry().getSourceId(layerId);
        const data = native.getSource(sourceId)?._data;
        const fc = data?.geojson ?? data;
        const pts = (fc?.features ?? []).map((/** @type {any} */ f) => f.geometry.coordinates);
        if (!pts.length) throw new Error("aucune armoire lisible dans la source");
        const xs = pts.map((/** @type {number[]} */ p) => p[0]);
        const ys = pts.map((/** @type {number[]} */ p) => p[1]);
        native.jumpTo({ pitch: 0 });
        native.fitBounds(
            [
                [Math.min(...xs), Math.min(...ys)],
                [Math.max(...xs), Math.max(...ys)],
            ],
            { animate: false, padding: 80 }
        );
    }, LAYER);
    await expect
        .poll(async () => (await placedLabelIds(page)).length, { timeout: WAIT_MS })
        .toBeGreaterThan(1);

    const kept = await page.evaluate((layerId) => {
        const out = /** @type {string[]} */ ([]);
        /** @type {any} */ (window).GeoLeaf.Layers.setVisibleSubset(
            layerId,
            (/** @type {any} */ f) => {
                const even = Number(String(f.properties?.id).replace(/\D/g, "")) % 2 === 0;
                if (even) out.push(String(f.properties.id));
                return even;
            }
        );
        return out;
    }, LAYER);
    expect(kept.length, "le sous-ensemble garde des armoires").toBeGreaterThan(0);

    // The witness that the GPU path was taken: the sub-layers match the kept ids.
    const subFilters = await page.evaluate((layerId) => {
        const adapter = /** @type {any} */ (window).GeoLeaf.Core.getMap();
        const native = adapter.getNativeMap();
        return adapter
            .getLayerRegistry()
            .getSubLayerIds(layerId)
            .map((/** @type {string} */ id) => JSON.stringify(native.getFilter(id)));
    }, LAYER);
    expect(subFilters.join(" "), "témoin : le filtre est posé au GPU").toContain(
        JSON.stringify(kept[0])
    );

    await expect
        .poll(async () => (await placedLabelIds(page)).filter((id) => !kept.includes(id)), {
            message: "des étiquettes d'armoires filtrées restent affichées",
            timeout: 10_000,
        })
        .toEqual([]);
    const labelFilter = await page.evaluate(
        (id) =>
            JSON.stringify(
                /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap().getFilter(id)
            ),
        LABEL_LAYER
    );
    expect(labelFilter, "la borne d'inclinaison est gardée").toContain(
        JSON.stringify(["<=", ["pitch"], MAX_PITCH])
    );
});
