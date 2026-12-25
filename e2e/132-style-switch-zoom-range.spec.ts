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
 * The reference profile gives a point layer two styles, neither with a scale window: the bundle
 * rewrite poses the SAME window on both, then widens the second one to 1:60 000 000. The switch
 * goes through the style selector, the map is never moved: whatever lowers the minzoom is the
 * style change, not the latitude watcher. The expected drop is
 * `log2(60 000 000 / BASE_WINDOW.minScale)` zoom levels — same latitude, so the conversion's
 * latitude term cancels out.
 *
 * 🛑 The switch waits for `geoleaf:theme:applied`, not for the layer's native sub-layers. The
 * boot theme shows this layer with its default style, and applies that style only after the
 * layer is registered and drawn: in between, the sub-layers exist with their range, and a switch
 * made there is overwritten when the theme lands. Measured under load, on 60 runs: 29 switches
 * before the theme had applied, all 29 reverted to the default style; the spec saw it whenever
 * its reads fell after the theme's write (the default minScale read back, or the minzoom left
 * unchanged).
 * `geoleaf:app:ready` is not the wait either: a 5 s safety timer can fire it before the theme.
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";
import type { CoreMapApi, EarlyCoreMapApi, EarlyWin, Win } from "./helpers/page-api.js";
import { layerWith, rewriteBundle, themeShowing } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core") }); // deploy-core

const LAYER_CONFIG = layerWith(
    { geometry: "point", where: (layer) => (layer.styles?.available?.length ?? 0) >= 2 },
    "une couche de points à deux styles"
);
const LAYER = LAYER_CONFIG.id;

/** The layer's default style and another one of its styles, by id. */
function twoStyles(): { boot: string; other: string } {
    const available = LAYER_CONFIG.styles?.available ?? [];
    const boot = available.find((s) => s.file === LAYER_CONFIG.styles?.default);
    const other = available.find((s) => s !== boot);
    if (!boot || !other) throw new Error(`132: ${LAYER} n'a pas deux styles dont celui par défaut`);
    return { boot: boot.id, other: other.id };
}

const { boot: BOOT_STYLE, other: OTHER_STYLE } = twoStyles();
/** The scale window posed on both styles before one is widened. */
const BASE_WINDOW = { minScale: 17_500_000, maxScale: 150_000 };
const WIDE_MIN_SCALE = 60_000_000;

/** A style document, reduced to its scale window. */
interface ScaledStyle {
    scaleConfig?: { minScale?: number; maxScale?: number };
}

/** The members of `GeoLeaf` this spec calls after the boot. */
interface StyleSwitchApi extends CoreMapApi {
    _LayerManagerStyleSelector: { applyStyle(layerId: string, styleId: string): unknown };
    GeoJSON: { getLayerById(layerId: string): { currentStyle?: ScaledStyle } | undefined };
}

/** `window` with the witness of the boot's theme. */
type ThemeWin = Window & { __geoleafThemeApplied?: boolean };

/**
 * Shows the layer at boot, poses the same window on its two styles and widens the second one's
 * in the profile bundle. On the CONTEXT: the bundle may be fetched by a worker. Returns the
 * witness of the rewrite and the window of the boot style.
 */
async function widenOtherStyle(
    context: BrowserContext
): Promise<{ rewritten: number; defaultMinScale: number }> {
    const witness = { rewritten: 0, defaultMinScale: 0 };
    await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER).id;
        const docs = bundle.layerStyleDocuments?.[LAYER] as
            Record<string, ScaledStyle | undefined> | undefined;
        const boot = docs?.[BOOT_STYLE];
        const other = docs?.[OTHER_STYLE];
        if (!boot || !other) {
            throw new Error(
                `le bundle ne porte plus les styles \`${BOOT_STYLE}\`/\`${OTHER_STYLE}\` de ${LAYER}`
            );
        }
        boot.scaleConfig = { ...BASE_WINDOW };
        witness.defaultMinScale = BASE_WINDOW.minScale;
        other.scaleConfig = { ...BASE_WINDOW, minScale: WIDE_MIN_SCALE };
        witness.rewritten++;
    });
    return witness;
}

/**
 * Arms a witness of the boot's `geoleaf:theme:applied` on `page`. Call it BEFORE the navigation:
 * the event fires once, and a listener attached after it has fired waits forever.
 */
async function armThemeAppliedWitness(page: Page): Promise<void> {
    await page.addInitScript(() => {
        document.addEventListener(
            "geoleaf:theme:applied",
            () => {
                (window as ThemeWin).__geoleafThemeApplied = true;
            },
            { once: true }
        );
    });
}

/** The layer's native sub-layers that carry a minzoom, and the map centre's latitude. */
function readRanges(page: Page): Promise<{ lat: number; ranges: Record<string, number> }> {
    return page.evaluate((layer) => {
        const native = (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap();
        const ranges: Record<string, number> = {};
        for (const l of native.getStyle()?.layers || []) {
            if (l.id.startsWith(`gl-${layer}-`) && typeof l.minzoom === "number") {
                ranges[l.id] = l.minzoom;
            }
        }
        return { lat: native.getCenter().lat, ranges };
    }, LAYER);
}

test("un changement de style repousse la plage de zoom native de la couche, sans bouger la carte", async ({
    page,
    context,
}) => {
    const witness = await widenOtherStyle(context);
    await armThemeAppliedWitness(page);
    await bootMapUntilLoaded(page);
    // The boot theme has written its own style to the layer: nothing overwrites the switch.
    await page.waitForFunction(() => (window as ThemeWin).__geoleafThemeApplied === true, null, {
        timeout: 30_000,
    });
    await page.waitForFunction(
        (layer) => {
            const native = (
                window as EarlyWin<EarlyCoreMapApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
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
        ({ layer, style }) =>
            (window as Win<StyleSwitchApi>).GeoLeaf._LayerManagerStyleSelector.applyStyle(
                layer,
                style
            ),
        { layer: LAYER, style: OTHER_STYLE }
    );
    // The switched document reached the layer: the route did what this spec measures.
    const appliedMinScale = await page.evaluate(
        (layer) =>
            (window as Win<StyleSwitchApi>).GeoLeaf.GeoJSON.getLayerById(layer)?.currentStyle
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
