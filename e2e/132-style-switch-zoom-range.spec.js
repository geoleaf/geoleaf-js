/**
 * A style switch re-pushes the layer's native zoom range — in the shipped bundle.
 *
 * A style's `scaleConfig` becomes the native `minzoom`/`maxzoom` of the layer's sub-layers.
 * That range was only recomputed on `moveend`, once the map had moved 2° in latitude: a style
 * applied in place (theme, style selector) that widened the scale window left the range of the
 * PREVIOUS style on the engine, and the layer stayed invisible at the zoom it should have
 * appeared at. Measured on the bundle before the fix: minScale 1:17 500 000 → 1:60 000 000, the
 * native minzoom stayed at 3.686 until a `jumpTo` of +5° in latitude.
 *
 * The `tourism` profile gives `villes_principales` two styles with the SAME window; the route
 * widens the `population` one to 1:60 000 000. The switch goes through the style selector, the
 * map is never moved: whatever lowers the minzoom is the style change, not the latitude watcher.
 * The expected drop is `log2(60 000 000 / defaut.minScale)` zoom levels — same latitude, so the
 * conversion's latitude term cancels out.
 *
 * 🛑 The switch waits for `geoleaf:theme:applied`, not for the layer's native sub-layers. The
 * default theme shows this layer with its `defaut` style, and applies that style only after the
 * layer is registered and drawn: in between, the sub-layers exist with their range, and a switch
 * made there is overwritten when the theme lands. Measured under load, on 60 runs: 29 switches
 * before the theme had applied, all 29 reverted to `defaut`; the spec saw it whenever its reads
 * fell after the theme's write (minScale read at 4 000 000, or the minzoom left unchanged).
 * `geoleaf:app:ready` is not the wait either: a 5 s safety timer can fire it before the theme.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";

test.use({ baseURL: baseURL("core") }); // deploy-core (profil tourism)

const LAYER = "villes_principales";
const WIDE_MIN_SCALE = 60_000_000;

/**
 * Widens the `population` style's window in the profile bundle. On the CONTEXT: the bundle may
 * be fetched by a worker. Returns the witness of the rewrite and the `defaut` window.
 *
 * @param {import("@playwright/test").BrowserContext} context
 */
async function widenPopulationStyle(context) {
    const witness = { rewritten: 0, defaultMinScale: 0 };
    await context.route("**/profiles/tourism/profile-bundle.json**", async (route) => {
        const bundle = await (await route.fetch()).json();
        const docs = bundle.layerStyleDocuments?.[LAYER];
        if (!docs?.population?.scaleConfig || !docs?.defaut?.scaleConfig) {
            throw new Error(
                `le bundle ne porte plus les styles \`defaut\`/\`population\` de ${LAYER}`
            );
        }
        witness.defaultMinScale = docs.defaut.scaleConfig.minScale;
        docs.population.scaleConfig = { ...docs.population.scaleConfig, minScale: WIDE_MIN_SCALE };
        witness.rewritten++;
        await route.fulfill({ json: bundle });
    });
    return witness;
}

/**
 * Arms a witness of the boot's `geoleaf:theme:applied` on `page`. Call it BEFORE the navigation:
 * the event fires once, and a listener attached after it has fired waits forever.
 *
 * @param {import("@playwright/test").Page} page
 */
async function armThemeAppliedWitness(page) {
    await page.addInitScript(() => {
        document.addEventListener(
            "geoleaf:theme:applied",
            () => {
                /** @type {any} */ (window).__geoleafThemeApplied = true;
            },
            { once: true }
        );
    });
}

/**
 * The layer's native sub-layers that carry a minzoom, and the map centre's latitude.
 *
 * @param {import("@playwright/test").Page} page
 */
function readRanges(page) {
    return page.evaluate((layer) => {
        const native = /** @type {any} */ (window).GeoLeaf.Core.getMap().getNativeMap();
        const ranges = (native.getStyle()?.layers || [])
            .filter((l) => l.id.startsWith(`gl-${layer}-`) && typeof l.minzoom === "number")
            .map((l) => [l.id, l.minzoom]);
        return { lat: native.getCenter().lat, ranges: Object.fromEntries(ranges) };
    }, LAYER);
}

test("un changement de style repousse la plage de zoom native de la couche, sans bouger la carte", async ({
    page,
    context,
}) => {
    const witness = await widenPopulationStyle(context);
    await armThemeAppliedWitness(page);
    await bootMapUntilLoaded(page);
    // The default theme has written its own style to the layer: nothing overwrites the switch.
    await page.waitForFunction(
        () => /** @type {any} */ (window).__geoleafThemeApplied === true,
        null,
        { timeout: 30_000 }
    );
    await page.waitForFunction(
        (layer) => {
            const native = /** @type {any} */ (window).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            return (native?.getStyle()?.layers || []).some(
                (l) => l.id.startsWith(`gl-${layer}-`) && typeof l.minzoom === "number"
            );
        },
        LAYER,
        { timeout: 20_000 }
    );
    expect(witness.rewritten, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);

    const before = await readRanges(page);
    expect(Object.keys(before.ranges).length).toBeGreaterThan(0);

    await page.evaluate(
        (layer) =>
            /** @type {any} */ (window).GeoLeaf._LayerManagerStyleSelector.applyStyle(
                layer,
                "population"
            ),
        LAYER
    );
    // The switched document reached the layer: the route did what this spec measures.
    const appliedMinScale = await page.evaluate(
        (layer) =>
            /** @type {any} */ (window).GeoLeaf.GeoJSON.getLayerById(layer)?.currentStyle
                ?.scaleConfig?.minScale,
        LAYER
    );
    expect(appliedMinScale).toBe(WIDE_MIN_SCALE);

    const after = await readRanges(page);
    // The map did not move: the latitude watcher had no reason to re-push anything.
    expect(after.lat).toBeCloseTo(before.lat, 6);
    const drop = Math.log2(WIDE_MIN_SCALE / witness.defaultMinScale);
    for (const [id, minzoom] of Object.entries(before.ranges)) {
        expect(after.ranges[id], `minzoom natif de ${id}`).toBeCloseTo(minzoom - drop, 2);
    }
});
