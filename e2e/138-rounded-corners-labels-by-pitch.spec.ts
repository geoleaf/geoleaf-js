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
 * The profile is the reference one, rewritten on the wire: a radius on a polygon layer, a tilt on
 * every style of a layer whose labels show by default, and the boot on a theme that shows both.
 * The reference profile opens on a view too wide for those labels to be placed: once booted, the
 * map is brought onto the first labelled feature.
 *
 * ⚠️ WHAT THIS SPEC DOES NOT SEE: the rounded corners drawn. The radius is read back from the
 * engine; what it looks like is judged by eye — only the fill rounds, the outline line keeps
 * square corners on top of it (documented, not a defect of the translation).
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMap } from "./helpers/boot.js";
import type { CoreMapApi, EarlyCoreMapApi, EarlyWin, Win } from "./helpers/page-api.js";
import {
    anchorOf,
    layerFeatures,
    layerStyleDocument,
    layerWith,
    layersWith,
    rewriteBundle,
    themes,
    visibleLayerIds,
} from "./helpers/reference-profile.js";
import type { LayerConfig, ProfileTheme } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** A style document, reduced to the two blocks the spec writes. */
interface KeyedStyle {
    style?: Record<string, unknown>;
    label?: Record<string, unknown>;
}

/** Whether the layer's default style shows its labels without being asked. */
function labelsShownByDefault(layer: LayerConfig): boolean {
    const boot = layer.styles?.available?.find((s) => s.file === layer.styles?.default);
    if (!boot) return false;
    const label = (layerStyleDocument(layer, boot.id) as KeyedStyle).label;
    return label?.["enabled"] === true && label["visibleByDefault"] === true;
}

// Unclustered: a clustered layer's label filter also tells the clusters apart.
const LABELLED = layerWith(
    { localFile: true, clustered: false, where: labelsShownByDefault },
    "une couche non regroupée dont les étiquettes sont affichées par défaut"
);

/** A theme that shows the labelled layer with a polygon layer, and that polygon layer. */
function themeWithPolygon(): { theme: ProfileTheme; polygon: LayerConfig } {
    const polygons = layersWith({ geometry: "polygon" });
    for (const theme of themes()) {
        const shown = visibleLayerIds(theme);
        const polygon = polygons.find((p) => shown.includes(p.id));
        if (polygon && shown.includes(LABELLED.id)) return { theme, polygon };
    }
    throw new Error("138: aucun thème ne montre la couche étiquetée avec une couche de polygones");
}

const { theme: THEME, polygon: POLYGON } = themeWithPolygon();
const POLYGON_LAYER = POLYGON.id;
/** The polygon style the theme applies. */
const POLYGON_STYLE =
    THEME.layers.find((l) => l.id === POLYGON.id)?.style ??
    POLYGON.styles?.available?.find((s) => s.file === POLYGON.styles?.default)?.id ??
    "";
const LABELLED_LAYER = LABELLED.id;
const LABEL_LAYER = `gl-${LABELLED_LAYER}-label-text`;
/** Where the map is brought once booted: on the first labelled feature, close enough to read. */
const [FIRST_LABELLED] = layerFeatures(LABELLED);
if (!FIRST_LABELLED) throw new Error("138: la couche étiquetée n'a aucune entité");
const IN_VIEW = { center: anchorOf(FIRST_LABELLED), zoom: 11 };
const RADIUS_M = 30;
const MAX_PITCH = 30;
const WAIT_MS = 30_000;

/** The members of `GeoLeaf` this spec calls. */
interface KeysApi extends CoreMapApi {
    Layers: { setVisibleSubset(layerId: string, keep: () => boolean): unknown };
}

/** Rewrites the profile's style documents on the wire. Returns the witness that it bit. */
async function declareKeys(context: BrowserContext): Promise<{ bundle: number }> {
    const witness = { bundle: 0 };
    await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = THEME.id; // a theme that shows the layers judged here
        const docs = bundle.layerStyleDocuments;
        const polygon = docs?.[POLYGON_LAYER]?.[POLYGON_STYLE] as KeyedStyle | undefined;
        const labelled = Object.values(docs?.[LABELLED_LAYER] ?? {}) as KeyedStyle[];
        if (!polygon?.style || labelled.length === 0 || labelled.some((doc) => !doc.label)) {
            throw new Error("le profil ne porte plus les styles visés : la spec ne mord plus");
        }
        polygon.style["cornerRadius"] = RADIUS_M;
        for (const doc of labelled) {
            if (doc.label) doc.label["maxPitch"] = MAX_PITCH;
        }
        witness.bundle++;
    });
    return witness;
}

/** Waits until the label layer exists and the engine has placed its labels at least once. */
async function waitLabelsPlaced(page: Page): Promise<void> {
    await page.waitForFunction(
        (id) => {
            const native = (
                window as EarlyWin<EarlyCoreMapApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            if (!native?.getLayer?.(id)) return false;
            return native.queryRenderedFeatures(undefined, { layers: [id] }).length > 0;
        },
        LABEL_LAYER,
        { timeout: WAIT_MS }
    );
}

/** Tilts the map, then returns how many labels the engine has placed once it rendered the tilt. */
function placedLabelsAt(page: Page, pitch: number): Promise<number> {
    return page.evaluate(
        ({ id, pitch }) =>
            new Promise<number>((resolve) => {
                const native = (window as Win<KeysApi>).GeoLeaf.Core.getMap().getNativeMap();
                native.once("idle", () =>
                    resolve(native.queryRenderedFeatures(undefined, { layers: [id] }).length)
                );
                native.jumpTo({ pitch });
                native.triggerRepaint();
            }),
        { id: LABEL_LAYER, pitch }
    );
}

/** Boots the rewritten profile, then brings the labelled layer in view. */
async function bootWithKeys(page: Page, context: BrowserContext): Promise<void> {
    const witness = await declareKeys(context);
    await page.goto("/");
    await bootMap(page);
    expect(witness.bundle, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);
    // The start frames the map once more when it is revealed: moved before, it would come back.
    await awaitSettledCamera(page);
    await page.evaluate(
        (view) => (window as Win<KeysApi>).GeoLeaf.Core.getMap().getNativeMap().jumpTo(view),
        IN_VIEW
    );
    await waitLabelsPlaced(page);
}

test("le rayon et l'inclinaison maximale des étiquettes atteignent le moteur", async ({
    page,
    context,
}) => {
    await bootWithKeys(page, context);

    const engine = await page.evaluate(
        ({ polygon, label }) => {
            const native = (window as Win<KeysApi>).GeoLeaf.Core.getMap().getNativeMap();
            // By the layer's own prefix: another layer's id may contain this one's.
            const fills = native
                .getStyle()
                .layers.filter((l) => l.type === "fill" && l.id.startsWith(`gl-${polygon}-`))
                .map((l) => l.id);
            return {
                fills,
                radii: fills.map(
                    (id) => native.getPaintProperty(id, "fill-rounded-corner-distance") as unknown
                ),
                labelFilter: native.getFilter(label) as unknown,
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
        const gl = (window as Win<KeysApi>).GeoLeaf;
        let kept = 0;
        gl.Layers.setVisibleSubset(layerId, () => kept++ % 2 === 0);
    }, LABELLED_LAYER);

    const labelFilter = await page.evaluate(
        (id) =>
            (window as Win<KeysApi>).GeoLeaf.Core.getMap().getNativeMap().getFilter(id) as unknown,
        LABEL_LAYER
    );
    expect(labelFilter).toEqual(["<=", ["pitch"], MAX_PITCH]);
    expect(await placedLabelsAt(page, MAX_PITCH + 25)).toBe(0);
    expect(await placedLabelsAt(page, 0)).toBeGreaterThan(0);
});
