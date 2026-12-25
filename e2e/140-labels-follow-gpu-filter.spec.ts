/**
 * 140 — THE LABEL OF A FEATURE FILTERED OUT ON THE GPU PATH GOES WITH IT
 *
 * A layer whose features all carry a unique id is filtered on the GPU: an id-match written to
 * its sub-layers' filters, no data re-fed. The label layer is built over the same source but
 * outside those sub-layers, so the filter never reached it: the features went, their labels
 * stayed on the map. Seen at the recette on a point layer labelled for the test: half its
 * features filtered out, every label still drawn.
 *
 * The profile is the reference one, rewritten on the wire: a label, bounded in tilt, on the
 * style of a layer of points, not clustered, with an id on every feature. The bound must survive
 * the composition — it lives in the label layer's own filter.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMap } from "./helpers/boot.js";
import type { EngineMap, Win } from "./helpers/page-api.js";
import {
    layerFeatures,
    layerWith,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** The property the engine identifies a feature by: the GPU path asks for a unique one. */
const ID_PROPERTY = "id";

/** A layer of points, not clustered, whose features all carry a unique id. */
const LAYER = layerWith(
    {
        geometry: "point",
        clustered: false,
        localFile: true,
        where: (layer) => {
            const ids = layerFeatures(layer).map((f) => f.properties[ID_PROPERTY]);
            const identified = ids.every((id) => id !== undefined && id !== null);
            return identified && new Set(ids).size === ids.length;
        },
    },
    "une couche de points non regroupée dont chaque entité porte un identifiant unique"
).id;
const LABEL_LAYER = `gl-${LAYER}-label-text`;
const MAX_PITCH = 45;
const WAIT_MS = 30_000;

/** A feature as the engine and the store hand it to this spec. */
interface IdentifiedFeature {
    geometry: { coordinates: number[] };
    properties: Record<string, unknown> | null;
}

/** What the layer's source holds, read through whichever of its two faces is there. */
interface FedSource {
    _data?: { geojson?: { features?: IdentifiedFeature[] }; features?: IdentifiedFeature[] };
}

/** The members of `GeoLeaf` this spec calls. */
interface Api {
    Core: {
        getMap(): {
            getNativeMap(): EngineMap;
            getLayerRegistry(): {
                getSourceId(layerId: string): string;
                getSubLayerIds(layerId: string): string[];
            };
        };
    };
    Layers: {
        setVisibility(layerId: string, visible: boolean): unknown;
        setVisibleSubset(layerId: string, keep: (feature: IdentifiedFeature) => boolean): unknown;
    };
}

/** Labels the layer on the wire. Returns the witness that it bit. */
async function labelPoints(context: BrowserContext): Promise<{ bundle: number }> {
    const witness = { bundle: 0 };
    await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER).id; // a theme that shows the layer judged here
        const doc = bundle.layerStyleDocuments?.[LAYER];
        const style = Object.values(doc ?? {})[0] as Record<string, unknown> | undefined;
        if (!style) throw new Error("le profil ne porte plus le style visé : la spec ne mord plus");
        style["label"] = {
            enabled: true,
            visibleByDefault: true,
            maxPitch: MAX_PITCH,
            field: ID_PROPERTY,
            font: { sizePt: 8 },
            color: "#1f2937",
        };
        witness.bundle++;
    });
    return witness;
}

/** The ids of the labels the engine has placed once it rendered. */
function placedLabelIds(page: Page): Promise<string[]> {
    return page.evaluate(
        (id) =>
            new Promise<string[]>((resolve) => {
                const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                native.once("idle", () => {
                    const ids = native
                        .queryRenderedFeatures(undefined, { layers: [id] })
                        .map((f) => String(f.properties["id"]));
                    resolve([...new Set(ids)].sort());
                });
                native.triggerRepaint();
            }),
        LABEL_LAYER
    );
}

test("le filtre au chemin GPU retire aussi les étiquettes", async ({ page, context }) => {
    const witness = await labelPoints(context);
    await page.goto("/");
    await bootMap(page);
    expect(witness.bundle, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);

    // The layer shown, the view framed on its features.
    await page.evaluate((layerId) => {
        const gl = (window as Win<Api>).GeoLeaf;
        gl.Layers.setVisibility(layerId, true);
    }, LAYER);
    await page.waitForFunction(
        (id) => !!(window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().getLayer(id),
        LABEL_LAYER,
        { timeout: WAIT_MS }
    );
    await page.evaluate((layerId) => {
        const gl = (window as Win<Api>).GeoLeaf;
        const native = gl.Core.getMap().getNativeMap();
        const sourceId = gl.Core.getMap().getLayerRegistry().getSourceId(layerId);
        const data = (native.getSource(sourceId) as FedSource | undefined)?._data;
        const fc = data?.geojson ?? data;
        const pts = (fc?.features ?? []).map((f) => f.geometry.coordinates);
        if (!pts.length) throw new Error("aucune armoire lisible dans la source");
        const xs = pts.map((p) => p[0] ?? NaN);
        const ys = pts.map((p) => p[1] ?? NaN);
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
        const out: string[] = [];
        (window as Win<Api>).GeoLeaf.Layers.setVisibleSubset(layerId, (f) => {
            const even = Number(String(f.properties?.["id"]).replace(/\D/g, "")) % 2 === 0;
            if (even) out.push(String(f.properties?.["id"]));
            return even;
        });
        return out;
    }, LAYER);
    expect(kept.length, "le sous-ensemble garde des armoires").toBeGreaterThan(0);

    // The witness that the GPU path was taken: the sub-layers match the kept ids.
    const subFilters = await page.evaluate((layerId) => {
        const adapter = (window as Win<Api>).GeoLeaf.Core.getMap();
        const native = adapter.getNativeMap();
        return adapter
            .getLayerRegistry()
            .getSubLayerIds(layerId)
            .map((id) => JSON.stringify(native.getFilter(id)));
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
            JSON.stringify((window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().getFilter(id)),
        LABEL_LAYER
    );
    expect(labelFilter, "la borne d'inclinaison est gardée").toContain(
        JSON.stringify(["<=", ["pitch"], MAX_PITCH])
    );
});
