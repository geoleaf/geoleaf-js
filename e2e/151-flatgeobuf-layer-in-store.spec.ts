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
 * On a profile that declares FlatGeobuf layers in and out of its start theme: a layer of the
 * start theme is fetched once, sits in the store with its features and is named by the legend ;
 * the next theme hides the layers it does not show and loads the one it does.
 *
 * Run after the deploy is rebuilt (`npm run build:deploy`).
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { selectProfile } from "./helpers/boot.js";
import { bootPage, installSignals } from "./helpers/mount.js";

/** The profile under test, and what it declares. Named once: the tests read these only. */
const PROFILE = "guyane";
/** A FlatGeobuf layer the start theme shows, and its data file. */
const START_LAYER = { id: "fleuves", file: "fleuves-973.fgb" };
/** A FlatGeobuf layer the start theme shows and `NEXT_THEME` does not. */
const START_ONLY_LAYER = "aerodromes";
/** A theme that is not the start one, and a FlatGeobuf layer only it shows. */
const NEXT_THEME = "foret-protegee";
const NEXT_LAYER = "espaces_proteges";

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
        const gl = (window as unknown as { GeoLeaf: ProbedApi }).GeoLeaf;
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
}) => {
    const fetched: string[] = [];
    page.on("request", (req) => {
        if (req.url().endsWith(START_LAYER.file)) fetched.push(req.url());
    });
    await selectProfile(page, PROFILE);
    await installSignals(page);
    await bootPage(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 30_000 });
    await expect
        .poll(async () => (await readLayer(page, START_LAYER.id)).drawn, { timeout: 30_000 })
        .toBeGreaterThan(0);

    const state = await readLayer(page, START_LAYER.id);
    expect(state.inStore, "the layer is in the layer store").toBe(true);
    expect(state.features).toBeGreaterThan(0);
    expect(state.visible).toBe(true);
    expect(fetched, "the data file is requested once").toHaveLength(1);
});

test("le thème suivant cache les couches FlatGeobuf qu'il ne montre pas et charge la sienne", async ({
    page,
}) => {
    await selectProfile(page, PROFILE);
    await installSignals(page);
    await bootPage(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 30_000 });
    await expect
        .poll(async () => (await readLayer(page, START_ONLY_LAYER)).shown, { timeout: 30_000 })
        .toBeGreaterThan(0);

    await page.evaluate(
        (theme) =>
            (window as unknown as { GeoLeaf: ProbedApi }).GeoLeaf.ThemeSelector.setTheme(theme),
        NEXT_THEME
    );

    await expect
        .poll(async () => (await readLayer(page, NEXT_LAYER)).shown, { timeout: 30_000 })
        .toBeGreaterThan(0);
    const next = await readLayer(page, NEXT_LAYER);
    expect(next.inStore).toBe(true);
    expect(next.features).toBeGreaterThan(0);

    await expect
        .poll(async () => (await readLayer(page, START_ONLY_LAYER)).shown, { timeout: 15_000 })
        .toBe(0);
});
