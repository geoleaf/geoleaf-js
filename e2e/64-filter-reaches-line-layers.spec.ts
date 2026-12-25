/**
 * 64 — THE FILTER REACHES A LINE LAYER
 *
 * 🛑 THE DEFECT, MEASURED ON 26/09/2026 on the shipped bundle. The kernel filter skipped every
 * line layer unless it declared `search.enabled: true`, a key the profile schema no longer
 * accepts: no profile could opt a line layer in, and a text search left every road drawn while
 * it hid the polygons around them. The documented contract says the opposite — a field without
 * `layers` filters every layer, whatever its geometry.
 *
 * Asserted where the user sees it: the features MapLibre renders on the layer's own sub-layers,
 * before, during and after a text search that names one road. Seen red on the bundle built
 * before the fix: the other roads stayed rendered under the search.
 *
 * ⚠️ THE FIELD WITHOUT `layers` IS POSED HERE. The reference profile scopes its text field to one
 * layer; the spec rewrites the served bundle so that this field lists no layer and reads the line
 * layer's title — the documented case — and boots on a theme that shows the line layer.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import type { EngineMap, LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    anchorOf,
    filterField,
    layerFeatures,
    layerWith,
    rewriteBundle,
    themeShowing,
    titleOf,
    titleProperty,
    type FilterField,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** What this spec calls on the page. */
type Api = LayersApi & {
    Core: {
        getMap(): {
            getNativeMap(): EngineMap;
            getLayerRegistry(): { getSubLayerIds(layerId: string): string[] };
        };
    };
    Layers: { setVisibility(layerId: string, visible: boolean, origin: string): void };
    Filter: {
        isEnabled(): boolean;
        applyFilter(state: { fields: { id: string; kind: string; text: string }[] }): void;
        reset(): void;
    };
};

/** A line layer of the reference profile, on local data, whose features carry a title. */
const LAYER = layerWith(
    { geometry: "polyline", localFile: true, titled: true },
    "une couche de lignes titrée, lue d'un fichier local"
);
/** The property the layer's features are named by. */
const NAME = titleProperty(LAYER);
/** The text field of the profile's filter: the one the spec frees of its `layers`. */
const FIELD = filterField("text");

/**
 * The two features of the layer that lie closest to each other: the road the search names, and a
 * neighbour to frame with it — the lines of the reference profile are far apart, and framing one
 * alone would leave no other road in view to see hidden.
 */
const [ROAD, NEIGHBOUR_ROAD] = (() => {
    const features = layerFeatures(LAYER);
    let best: { a: number; b: number; gap: number } | null = null;
    for (let a = 0; a < features.length; a++) {
        for (let b = a + 1; b < features.length; b++) {
            const [ax, ay] = anchorOf(features[a]!);
            const [bx, by] = anchorOf(features[b]!);
            const gap = Math.hypot(ax - bx, ay - by);
            if (!best || gap < best.gap) best = { a, b, gap };
        }
    }
    if (!best) throw new Error(`« ${LAYER.id} » porte moins de deux lignes`);
    return [features[best.a]!, features[best.b]!] as const;
})();
/** A road name no other feature of the layer carries. */
const TARGET = titleOf(LAYER, ROAD);
const NEIGHBOUR = titleOf(LAYER, NEIGHBOUR_ROAD);
if (layerFeatures(LAYER).filter((f) => f.properties[NAME] === TARGET).length !== 1) {
    throw new Error(`« ${TARGET} » nomme plusieurs lignes de « ${LAYER.id} »`);
}
const WAIT_MS = 20_000;

/** The distinct names MapLibre currently renders on the layer's own sub-layers. */
function renderedNames(page: Page): Promise<string[]> {
    return page.evaluate(
        ([id, prop]) => {
            const adapter = (window as Win<Api>).GeoLeaf.Core.getMap();
            const map = adapter.getNativeMap();
            const layers = adapter
                .getLayerRegistry()
                .getSubLayerIds(id)
                .filter((l) => map.getLayer(l));
            const names = new Set(
                map.queryRenderedFeatures({ layers }).map((f) => String(f.properties?.[prop] ?? ""))
            );
            return [...names].sort();
        },
        [LAYER.id, NAME] as const
    );
}

test("[filter] une recherche texte filtre aussi une couche de lignes", async ({
    page,
    context,
}) => {
    // The text field as the contract describes it: no `layers`, so it judges every layer.
    const posed = { fields: 0 };
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        const fields = bundle.modules["filter"]?.["fields"];
        for (const field of Array.isArray(fields) ? (fields as FilterField[]) : []) {
            if (field.id !== FIELD.id) continue;
            delete field.layers;
            field.searchFields = [`properties.${NAME}`];
            posed.fields += 1;
        }
    });

    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: WAIT_MS });
    await page.waitForFunction(
        (id) => {
            const w = window as Win<Api>;
            try {
                return w.GeoLeaf?.Filter?.isEnabled?.() && w.GeoLeaf.Layers.getFeatureCount(id) > 0;
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: WAIT_MS }
    );
    expect(witness.served, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);
    expect(posed.fields, "le champ texte sans `layers` n'a pas été posé").toBeGreaterThan(0);

    // Show the layer and frame the target road, with its neighbour — once the boot's own camera
    // work is over, or it frames the profile's extent again over ours.
    await awaitSettledCamera(page);
    const framed = await page.evaluate(
        ([id, prop, name, neighbour]) => {
            const G = (window as Win<Api>).GeoLeaf;
            G.Layers.setVisibility(id, true, "user");
            const all = G.Layers.getFeatures(id);
            const road = all.find((f) => f.properties?.[prop] === name);
            if (!road) return false;
            const beside = all.find((f) => f.properties?.[prop] === neighbour);
            const coords = [road, ...(beside ? [beside] : [])].flatMap((f) =>
                f.geometry.type.startsWith("Multi")
                    ? (f.geometry.coordinates as number[][][]).flat()
                    : (f.geometry.coordinates as number[][])
            );
            const lngs = coords.map((c) => c[0] ?? 0);
            const lats = coords.map((c) => c[1] ?? 0);
            G.Core.getMap()
                .getNativeMap()
                .fitBounds(
                    [
                        [Math.min(...lngs), Math.min(...lats)],
                        [Math.max(...lngs), Math.max(...lats)],
                    ],
                    { animate: false, padding: 40 }
                );
            return true;
        },
        [LAYER.id, NAME, TARGET, NEIGHBOUR] as const
    );
    expect(
        framed,
        `la couche \`${LAYER.id}\` ne porte plus « ${TARGET} » : la spec ne mord plus`
    ).toBe(true);

    // Control: the target and at least one other road are drawn before any filter. The neighbour
    // is waited for by name: it lies on another tile of the source than the target, and is not
    // drawn in the same frame.
    await expect
        .poll(() => renderedNames(page), { timeout: WAIT_MS })
        .toEqual(expect.arrayContaining([TARGET, NEIGHBOUR]));
    expect((await renderedNames(page)).length, "d'autres routes sont dessinées").toBeGreaterThan(1);

    await page.evaluate(
        ([fieldId, text]) => {
            (window as Win<Api>).GeoLeaf.Filter.applyFilter({
                fields: [{ id: fieldId, kind: "text", text }],
            });
        },
        [FIELD.id, TARGET] as const
    );
    await expect
        .poll(() => renderedNames(page), {
            timeout: WAIT_MS,
            message: "sous la recherche, seule la route nommée reste dessinée",
        })
        .toEqual([TARGET]);

    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Filter.reset());
    await expect
        .poll(async () => (await renderedNames(page)).length, {
            timeout: WAIT_MS,
            message: "la recherche levée, les autres routes reviennent",
        })
        .toBeGreaterThan(1);
});
