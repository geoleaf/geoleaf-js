// A layer whose data is written INLINE (`inlineData`), off the default theme, is created by the
// theme that shows it — and its data written afterwards by `Layers.setData` is displayed.
// Measured on the delivered bundle, in the real engine.
//
// 🛑 THE DEFECT. Smart loading creates at boot only the layers the default theme shows; every
// other one is created by the theme engine when a theme showing it is applied. That engine
// resolved ADDRESSES only (`data.url` of a plugin, `data.dataUrl`, `vectorTiles.tilesUrl`,
// `dataFile`): an inline layer resolved to nothing, its configuration went to the pending map,
// and waited for a registration nobody would make. The layer never existed, under any theme, and
// nothing said so. The boot loader, meanwhile, accepted the very same layer.
//
// ⚠️ WHY NO EXISTING SPEC SAW IT. `91-remount-layers-wait-for-style` rewrites layers to
// `inlineData` too, but asserts only the DEFAULT theme's: those go through the boot loader.
//
// THE FIXTURE. The reference profile's bundle is rewritten: a polygon layer the default theme does
// not show carries an empty `inlineData`, as a host that fills its layers itself writes them; it
// is declared hidden in the default theme and shown in a second theme. An address-backed layer
// shown by that second theme and not by the default one is the control: its behaviour must not
// change.

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { BOOT_TIMEOUT, bootPage, installSignals } from "./helpers/mount.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    bundleLayer,
    defaultTheme as startTheme,
    layerWith,
    positionInExtent,
    rewriteBundle,
    themes,
    titleProperty,
    visibleLayerIds,
} from "./helpers/reference-profile.js";
import { pickTheme } from "./helpers/shell.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** What this spec calls on the page. */
type Api = CoreMapApi & {
    Layers: {
        hasLayer(id: string): boolean;
        isVisible(id: string): boolean;
        getFeatureCount(id: string): number;
        setData(id: string, features: unknown[]): unknown;
    };
};

/** The layer rewritten to `inlineData`: a polygon layer the default theme does not show. */
const INLINE_LAYER = layerWith(
    { geometry: "polygon", localFile: true, titled: true, atBoot: false },
    "une couche de polygones hors du thème de départ"
);
const INLINE = INLINE_LAYER.id;
/** The control: a layer read from an address, which the default theme does not show either. */
const BY_ADDRESS = layerWith(
    { localFile: true, atBoot: false, where: (layer) => layer.id !== INLINE },
    "une seconde couche à fichier hors du thème de départ"
).id;
/** A main theme, other than the default one, that shows the control layer. */
const THEME_B = (() => {
    const found = themes().find(
        (t) =>
            t.type === "primary" &&
            t.id !== startTheme().id &&
            visibleLayerIds(t).includes(BY_ADDRESS)
    );
    if (!found) throw new Error("aucun thème principal ne montre la couche témoin");
    return found.id;
})();
/** The style the inline layer is given in both themes: its default one. */
const INLINE_STYLE = (() => {
    const styles = INLINE_LAYER.styles;
    const found = styles?.available?.find((s) => s.file === styles.default);
    if (!found) throw new Error("la couche inline n'a pas de style par défaut");
    return found.id;
})();

/** A ten-degree square around the middle of the profile's extent. */
const MIDDLE = positionInExtent(0.5, 0.5);
const [WEST, EAST, SOUTH, NORTH] = [MIDDLE.lng - 5, MIDDLE.lng + 5, MIDDLE.lat - 5, MIDDLE.lat + 5];

/** One polygon, written by the "host" once the layer exists. */
const FEATURES = [
    {
        type: "Feature",
        id: "e2e-inline-1",
        properties: { [titleProperty(INLINE_LAYER)]: "Zone e2e" },
        geometry: {
            type: "Polygon",
            coordinates: [
                [
                    [WEST, SOUTH],
                    [EAST, SOUTH],
                    [EAST, NORTH],
                    [WEST, NORTH],
                    [WEST, SOUTH],
                ],
            ],
        },
    },
];

/**
 * Rewrites the profile's bundle as described in the header. Throws when the bundle no longer has
 * the shape the spec relies on — a spec that silently stopped biting is worse than a red one.
 */
async function routeInlineLayer(
    context: BrowserContext
): Promise<{ routed: () => number; defaultTheme: () => string }> {
    let defaultTheme = "";
    const witness = await rewriteBundle(context, (bundle) => {
        const layer = bundleLayer(bundle, INLINE_LAYER);
        if (layer.data) {
            delete layer.data.file;
            delete layer.data["dataUrl"];
            delete layer.data["format"];
        }
        delete layer["url"];
        delete layer["dataFile"];
        delete layer.offline;
        delete layer.write;
        layer["inlineData"] = { type: "FeatureCollection", features: [] };

        const all = bundle.themes?.themes ?? [];
        defaultTheme = bundle.themes?.defaultTheme;
        const a = all.find((t) => t.id === defaultTheme);
        const b = all.find((t) => t.id === THEME_B);
        if (!a || !b || a === b) {
            throw new Error(`le bundle n'a plus deux thèmes distincts (défaut, ${THEME_B})`);
        }
        if (a.layers.some((l) => l.id === BY_ADDRESS && l.visible !== false)) {
            throw new Error(`\`${BY_ADDRESS}\` est visible au thème par défaut : témoin perdu`);
        }
        for (const t of all) t.layers = t.layers.filter((l) => l.id !== INLINE);
        a.layers.push({ id: INLINE, visible: false, style: INLINE_STYLE });
        b.layers.push({ id: INLINE, visible: true, style: INLINE_STYLE });
    });
    return { routed: () => witness.served, defaultTheme: () => defaultTheme };
}

/** What the registry says of a layer. */
function layerState(
    page: Page,
    id: string
): Promise<{ exists: boolean; visible: boolean; count: number }> {
    return page.evaluate((layerId) => {
        const L = (window as Win<Api>).GeoLeaf.Layers;
        const exists = L.hasLayer(layerId);
        return {
            exists,
            visible: exists ? L.isVisible(layerId) === true : false,
            count: exists ? L.getFeatureCount(layerId) : 0,
        };
    }, id);
}

/** Features the ENGINE holds for the layer — what is drawn, not what the registry claims. */
function engineFeatureCount(page: Page, id: string): Promise<number> {
    return page.evaluate((layerId) => {
        const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const sources = Object.keys(native.getStyle()?.sources ?? {}).filter((s) =>
            s.includes(layerId)
        );
        return sources.reduce((n, s) => n + native.querySourceFeatures(s).length, 0);
    }, id);
}

/** Shows a map of the profile, chosen under the title, and waits until the list says so. */
async function applyTheme(page: Page, themeId: string): Promise<void> {
    await pickTheme(page, themeId);
    // The header is drawn again once the map is shown, and closes a list opened before that.
    const title = page.locator('[data-gl-function="shell.title"]');
    const label = themes().find((t) => t.id === themeId)?.label ?? themeId;
    await expect(title).toContainText(label, { timeout: BOOT_TIMEOUT });
    await title.click();
    await expect(page.locator('[data-gl-theme][aria-current="true"]')).toHaveAttribute(
        "data-gl-theme",
        themeId
    );
    await page.keyboard.press("Escape");
}

test("a theme creates the inline layer it shows, hides it on leaving, and displays its later data", async ({
    page,
    context,
}) => {
    test.setTimeout(120_000);
    const { routed, defaultTheme } = await routeInlineLayer(context);
    await installSignals(page);
    await bootPage(page);

    // Non-vacuity: the bundle was rewritten, and neither layer is created at boot — otherwise the
    // theme engine is not the path under test.
    expect(routed(), "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);
    expect((await layerState(page, INLINE)).exists, "boot: inline layer").toBe(false);
    expect((await layerState(page, BY_ADDRESS)).exists, "boot: address layer").toBe(false);

    // Theme B: both layers exist and are painted.
    await applyTheme(page, THEME_B);
    await expect
        .poll(() => layerState(page, BY_ADDRESS), { timeout: BOOT_TIMEOUT })
        .toMatchObject({ exists: true, visible: true });
    await expect
        .poll(() => layerState(page, INLINE), {
            message: `theme ${THEME_B}: the inline layer is never created`,
            timeout: BOOT_TIMEOUT,
        })
        .toMatchObject({ exists: true, visible: true });

    // The host writes the layer's data: it is held and drawn.
    await page.evaluate(
        ({ id, features }) => (window as Win<Api>).GeoLeaf.Layers.setData(id, features),
        { id: INLINE, features: FEATURES }
    );
    await expect.poll(() => layerState(page, INLINE)).toMatchObject({ count: FEATURES.length });
    await expect
        .poll(() => engineFeatureCount(page, INLINE), { timeout: 15_000 })
        .toBeGreaterThan(0);

    // Back to the default theme: the inline layer is hidden, the address layer too.
    await applyTheme(page, defaultTheme());
    await expect
        .poll(() => layerState(page, INLINE))
        .toMatchObject({ exists: true, visible: false });
    await expect
        .poll(() => layerState(page, BY_ADDRESS))
        .toMatchObject({ exists: true, visible: false });
});
