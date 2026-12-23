// @ts-check
/**
 * 138 — ROUNDED POLYGON CORNERS, AND LABELS HIDDEN ABOVE A TILT
 *
 * Two style keys, each a thin translator to a MapLibre 6.22 property:
 * - `style.cornerRadius` → `fill-rounded-corner-distance` on the layer's fill;
 * - `label.maxPitch` → `["<=", ["pitch"], n]` in the filter of the layer's LABEL layer, built
 *   with it. `["pitch"]` is valid only in a symbol layer's filter, and the label layer is outside
 *   the registry whose filters a panel or a visible subset writes — so none of them can erase it.
 *
 * The unit tier proves the translation and validates it against the style specification. What
 * only the real engine can say: that the profile's keys reach it through the boot, that the
 * engine takes them, and that the labels it PLACES go away above the tilt and come back below
 * it — with a visible subset set on the layer first, as a filter panel would.
 *
 * The profile is `reunion`, rewritten on the wire: a radius on `secteurs_eclairage`,
 * a tilt on both styles of `candelabres`, whose labels the default theme shows at boot.
 *
 * ⚠️ WHAT THIS SPEC DOES NOT SEE: the rounded corners drawn. The radius is read back from the
 * engine; what it looks like is judged by eye — only the fill rounds, the outline line keeps
 * square corners on top of it (documented, not a defect of the translation).
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMap, selectProfile } from "./helpers/boot.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const PROFILE = "reunion";
const POLYGON_LAYER = "secteurs_eclairage";
const LABELLED_LAYER = "candelabres";
const LABEL_LAYER = `gl-${LABELLED_LAYER}-label-text`;
const RADIUS_M = 30;
const MAX_PITCH = 30;
const WAIT_MS = 30_000;

/**
 * Rewrites the profile's style documents on the wire. Returns the witness that it bit.
 *
 * @param {import("@playwright/test").BrowserContext} context
 */
async function declareKeys(context) {
    const witness = { bundle: 0 };
    await context.route(`**/profiles/${PROFILE}/profile-bundle.json**`, async (route) => {
        const bundle = await (await route.fetch()).json();
        bundle.themes.defaultTheme = "eclairage"; // the lighting theme shows the layers judged here
        const docs = bundle.layerStyleDocuments;
        const polygon = docs?.[POLYGON_LAYER]?.defaut;
        const labelled = docs?.[LABELLED_LAYER];
        if (!polygon?.style || !labelled?.defaut?.label || !labelled?.altitude?.label) {
            throw new Error("le profil ne porte plus les styles visés : la spec ne mord plus");
        }
        polygon.style.cornerRadius = RADIUS_M;
        labelled.defaut.label.maxPitch = MAX_PITCH;
        labelled.altitude.label.maxPitch = MAX_PITCH;
        witness.bundle++;
        await route.fulfill({ json: bundle });
    });
    return witness;
}

/**
 * Waits until the label layer exists and the engine has placed its labels at least once.
 *
 * @param {import("@playwright/test").Page} page
 */
async function waitLabelsPlaced(page) {
    await page.waitForFunction(
        (id) => {
            const native = /** @type {any} */ (window).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            if (!native?.getLayer?.(id)) return false;
            return native.queryRenderedFeatures(undefined, { layers: [id] }).length > 0;
        },
        LABEL_LAYER,
        { timeout: WAIT_MS }
    );
}

/**
 * Tilts the map, then returns how many labels the engine has placed once it rendered the tilt.
 *
 * @param {import("@playwright/test").Page} page
 * @param {number} pitch
 * @returns {Promise<number>}
 */
function placedLabelsAt(page, pitch) {
    return page.evaluate(
        ({ id, pitch }) =>
            new Promise((resolve) => {
                const native = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
                native.once("idle", () =>
                    resolve(native.queryRenderedFeatures(undefined, { layers: [id] }).length)
                );
                native.jumpTo({ pitch });
                native.triggerRepaint();
            }),
        { id: LABEL_LAYER, pitch }
    );
}

/**
 * Boots the rewritten profile with the candelabra in view.
 *
 * @param {import("@playwright/test").Page} page
 * @param {import("@playwright/test").BrowserContext} context
 */
async function bootWithKeys(page, context) {
    await selectProfile(page, PROFILE);
    const witness = await declareKeys(context);
    await page.goto("/");
    await bootMap(page);
    expect(witness.bundle, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);
    await waitLabelsPlaced(page);
}

test("le rayon et l'inclinaison maximale des étiquettes atteignent le moteur", async ({
    page,
    context,
}) => {
    await bootWithKeys(page, context);

    const engine = await page.evaluate(
        ({ polygon, label }) => {
            const native = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
            const fills = native
                .getStyle()
                .layers.filter(
                    (/** @type {any} */ l) => l.type === "fill" && l.id.includes(polygon)
                )
                .map((/** @type {any} */ l) => l.id);
            return {
                fills,
                radii: fills.map((/** @type {string} */ id) =>
                    native.getPaintProperty(id, "fill-rounded-corner-distance")
                ),
                labelFilter: native.getFilter(label),
            };
        },
        { polygon: POLYGON_LAYER, label: LABEL_LAYER }
    );
    expect(engine.fills.length, "aucune couche de remplissage pour les secteurs").toBeGreaterThan(
        0
    );
    for (const radius of engine.radii) expect(radius).toBe(RADIUS_M);
    expect(engine.labelFilter).toEqual(["<=", ["pitch"], MAX_PITCH]);
});

test("les étiquettes s'effacent au-delà de l'inclinaison et reviennent en deçà", async ({
    page,
    context,
}) => {
    await bootWithKeys(page, context);

    expect(await placedLabelsAt(page, 0)).toBeGreaterThan(0);
    expect(await placedLabelsAt(page, MAX_PITCH + 25)).toBe(0);
    expect(await placedLabelsAt(page, MAX_PITCH - 10)).toBeGreaterThan(0);
});

test("un sous-ensemble visible posé d'abord n'efface pas la condition d'inclinaison", async ({
    page,
    context,
}) => {
    await bootWithKeys(page, context);

    // The panel's path: a filter on the layer, through the registry — the GPU id-match when
    // every feature carries an id, a data re-feed otherwise.
    await page.evaluate((layerId) => {
        const gl = /** @type {any} */ (window).GeoLeaf;
        let kept = 0;
        gl.Layers.setVisibleSubset(layerId, () => kept++ % 2 === 0);
    }, LABELLED_LAYER);

    const labelFilter = await page.evaluate(
        (id) => /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap().getFilter(id),
        LABEL_LAYER
    );
    expect(labelFilter).toEqual(["<=", ["pitch"], MAX_PITCH]);
    expect(await placedLabelsAt(page, MAX_PITCH + 25)).toBe(0);
    expect(await placedLabelsAt(page, 0)).toBeGreaterThan(0);
});
