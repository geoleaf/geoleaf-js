/**
 * A FlatGeobuf layer a profile declares is a layer like any other.
 *
 * ## The defect
 *
 * The core handed a `"plugin": "flatgeobuf"` layer to the plugin, and the plugin drew it by
 * itself: the layer never entered the layer store. Everything that reads the store ignored it —
 * the legend had no entry for it, the themes could not hide it (it stayed on the map from one
 * theme to the next), and a layer the start theme shows was requested twice.
 *
 * ## What the spec demands
 *
 * On the reference profile's FlatGeobuf layer: shown by the start theme, it is fetched once and
 * sits in the store with its features; a theme that shows it loads it, and the next theme that
 * does not show it hides it.
 *
 * ⚠️ ONE LAYER PLAYS BOTH PARTS. The reference profile declares a single FlatGeobuf layer, out of
 * its start theme: the first test starts on a theme that shows it (the bundle is rewritten, with
 * a witness), and the second walks two theme switches — to the theme that shows the layer, then
 * back to one that does not — where a profile with two such layers would show the loading and the
 * hiding in a single switch.
 *
 * Run after the deploy is rebuilt (`npm run build:deploy`).
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { Win } from "./helpers/page-api.js";
import {
    defaultTheme,
    layerWith,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";

/** The FlatGeobuf layer of the reference profile, which its start theme does not show. */
const FGB_LAYER = layerWith(
    { plugin: "flatgeobuf", atBoot: false, where: (layer) => typeof layer.data?.url === "string" },
    "une couche FlatGeobuf hors du thème de départ"
);
/** The name of its data file, as a request for it ends. */
const FGB_FILE = (FGB_LAYER.data?.url ?? "").split("/").pop() ?? "";
/** A theme that shows the layer, and the start theme, which does not. */
const FGB_THEME = themeShowing(FGB_LAYER.id).id;
const OTHER_THEME = defaultTheme().id;

/** The members of `GeoLeaf` this spec reads. */
interface ProbedApi {
    Layers: {
        hasLayer(id: string): boolean;
        getFeatureCount(id: string): number;
        isVisible(id: string): boolean;
    };
    ThemeSelector: { setTheme(id: string): Promise<void> };
    Core: {
        getMap(): {
            getNativeMap(): {
                getStyle(): { layers: Array<{ id: string; source?: string }> };
                getLayoutProperty(id: string, name: string): unknown;
            };
        };
    };
}

/** What the store and the map say of one layer. */
interface LayerState {
    inStore: boolean;
    features: number;
    visible: boolean;
    drawn: number;
    shown: number;
}

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** Reads a layer from the store, and its sub-layers from the map. */
async function readLayer(page: import("@playwright/test").Page, id: string): Promise<LayerState> {
    return page.evaluate((layerId) => {
        const gl = (window as Win<ProbedApi>).GeoLeaf;
        const map = gl.Core.getMap().getNativeMap();
        const drawn = map.getStyle().layers.filter((l) => l.source === `gl-src-${layerId}`);
        return {
            inStore: gl.Layers.hasLayer(layerId),
            features: gl.Layers.getFeatureCount(layerId),
            visible: gl.Layers.isVisible(layerId),
            drawn: drawn.length,
            shown: drawn.filter((l) => map.getLayoutProperty(l.id, "visibility") !== "none").length,
        };
    }, id);
}

test("une couche FlatGeobuf du thème de départ est demandée une fois et entre au magasin", async ({
    page,
    context,
}) => {
    const fetched: string[] = [];
    page.on("request", (req) => {
        if (req.url().split("?")[0]?.endsWith(FGB_FILE)) fetched.push(req.url());
    });
    // The start theme becomes one that shows the layer.
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = FGB_THEME;
    });
    await installSignals(page);
    await bootPage(page);
    expect(witness.served, "la retouche du profil n'a pas mordu").toBeGreaterThan(0);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 30_000 });
    await expect
        .poll(async () => (await readLayer(page, FGB_LAYER.id)).drawn, { timeout: 30_000 })
        .toBeGreaterThan(0);

    const state = await readLayer(page, FGB_LAYER.id);
    expect(state.inStore, "the layer is in the layer store").toBe(true);
    expect(state.features).toBeGreaterThan(0);
    expect(state.visible).toBe(true);
    expect(fetched, "the data file is requested once").toHaveLength(1);
});

test("le thème suivant cache les couches FlatGeobuf qu'il ne montre pas et charge la sienne", async ({
    page,
}) => {
    await installSignals(page);
    await bootPage(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 30_000 });
    const setTheme = (theme: string): Promise<void> =>
        page.evaluate((id) => (window as Win<ProbedApi>).GeoLeaf.ThemeSelector.setTheme(id), theme);

    // The theme that shows the layer loads it.
    await setTheme(FGB_THEME);
    await expect
        .poll(async () => (await readLayer(page, FGB_LAYER.id)).shown, { timeout: 30_000 })
        .toBeGreaterThan(0);
    const next = await readLayer(page, FGB_LAYER.id);
    expect(next.inStore).toBe(true);
    expect(next.features).toBeGreaterThan(0);

    // The next theme, which does not show it, hides it.
    await setTheme(OTHER_THEME);
    await expect
        .poll(async () => (await readLayer(page, FGB_LAYER.id)).shown, { timeout: 15_000 })
        .toBe(0);
});
