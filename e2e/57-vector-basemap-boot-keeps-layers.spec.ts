// A VECTOR default basemap keeps, once its style has arrived, the data layers created while that
// style was downloading — measured on the delivered bundle, in the real engine.
//
// 🛑 THE DEFECT. With `style` given by URL, MapLibre downloads the style and only THEN runs the
// `transformStyle` GeoLeaf hands to `setStyle`, with the LIVE style as `previous` (6.7.0,
// `Style.setState`). GeoLeaf read what it owns when it BUILT that transform — before the download
// — so a layer created meanwhile was missing from it, and the arriving style erased the layer's
// source while the adapter still reported the layer present: every later `updateLayerData` wrote
// into a source that was gone. Seen red on the bundle built before the fix, `gl-src-e2e-late`
// absent. The kernel half of the proof is
// `packages/core/__tests__/basemaps/vector-basemap-boot-keeps-layers.test.ts`.
//
// ⚠️ THE REFERENCE PROFILE DOES NOT BOOT ON A VECTOR BASEMAP — its default one is raster. The spec
// makes one: it rewrites the profile's bundle so that a vector entry is the default, and serves
// that entry's style itself. The fixture carries no tiles, no glyphs and no sprite, so that
// nothing third-party decides the verdict.
//
// ⚠️ THE STYLE IS HELD, NOT DELAYED. Its request proves `setStyle` ran; the spec then waits for the
// profile's initial layers AND creates its own through `GeoLeaf.Layers.create`, and only then lets
// the style through. A fixed delay would make the window a lottery; holding the response makes it
// certain.
//
// 🛑 AND THE LABELS OF THOSE LAYERS. A label layer is not the adapter's: `label-renderer.ts` adds it
// to the engine directly, on its layer's source, so an arriving style erased the labels built before
// it landed and nothing rebuilt them, the capability's bookkeeping still reading "shown". Labels
// now WAIT for the basemap whose style gives them their font, and are built when it lands. The
// fixture carries one `symbol` layer so that the font can be told: a label built on arrival reads
// the incoming style's first `text-font`; one built earlier would carry another.

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMap } from "./helpers/boot.js";
import type { EarlyCoreMapApi, EarlyWin, EngineMap, Win } from "./helpers/page-api.js";
import {
    defaultStyleLabel,
    layerWith,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** One entry of the adapter's layer registry. */
interface RegistryEntry {
    sourceId: string;
    subLayerIds: string[];
}

/** What this spec calls on the page. */
interface Api {
    Core: {
        getMap(): {
            getNativeMap(): EngineMap;
            getLayerRegistry(): {
                getAllLayerIds(): string[];
                get(layerId: string): RegistryEntry;
                getSubLayerIds(layerId: string): string[];
            };
        };
    };
    Layers: { create(definition: Record<string, unknown>): Promise<unknown> };
}

/** The witness the spec lays on `window`: the count of the profile's phase-1 layers, or -1. */
type PhaseWin = Window & typeof globalThis & { __glPhase1: number };

/**
 * A layer of the reference profile whose default style shows its labels from the start, on local
 * data and outside any cluster — and the theme that shows it, which the spec boots on.
 */
const LABELLED = layerWith(
    {
        localFile: true,
        clustered: false,
        where: (layer) => defaultStyleLabel(layer)?.visibleByDefault === true,
    },
    "une couche locale dont le style par défaut montre ses étiquettes d'office"
);
const THEME = themeShowing(LABELLED.id);
const BASEMAP_KEY = "e2e-vector";
const STYLE_PATH = "/__e2e__/vector-basemap-style.json";
const STYLE_NAME = "e2e-vector-fixture";
const CREDIT = "© E2E vector fixture";
const LATE_LAYER = "e2e-late";
/** The label layer of the labelled layer, labelled at boot by the theme the spec boots on. */
const LABEL_LAYER = `gl-${LABELLED.id}-label-text`;
/** The source of the labelled layer, present as soon as the layer is on the map. */
const LABEL_SOURCE = `gl-src-${LABELLED.id}`;
/** The only `text-font` of the fixture — no profile style and no GeoLeaf layer names it. */
const FIXTURE_FONT = ["E2E Fixture Sans"];
const WAIT_MS = 30_000;

/**
 * The fixture basemap: one GeoJSON source without a credit, its fill and its labels, over a
 * background. No `glyphs`: MapLibre draws the text locally, so no font server decides anything.
 */
const FIXTURE_STYLE = {
    version: 8,
    name: STYLE_NAME,
    sources: {
        "e2e-base": { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
        { id: "e2e-background", type: "background", paint: { "background-color": "#e8eef2" } },
        { id: "e2e-base-fill", type: "fill", source: "e2e-base" },
        {
            id: "e2e-base-label",
            type: "symbol",
            source: "e2e-base",
            layout: { "text-field": ["get", "name"], "text-font": FIXTURE_FONT },
        },
    ],
};

/** Settles `promise`, or fails with `message` after `ms`. */
function within<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Boots the profile on the fixture vector basemap, whose style is HELD until `release()`.
 *
 * @returns Once settled, `setStyle` has requested the style and the profile's phase-1 layers are
 *   loaded — while the empty boot style is still the live one.
 */
async function bootOnHeldVectorBasemap(
    page: Page,
    context: BrowserContext
): Promise<{ release: () => void }> {
    // End of the profile's phase-1 loading — armed before any page script, so it cannot be missed.
    await page.addInitScript(() => {
        const w = window as PhaseWin;
        w.__glPhase1 = -1;
        document.addEventListener(
            "geoleaf:layers:initial-loaded",
            (e) => {
                w.__glPhase1 = (e as CustomEvent<{ count?: number } | null>).detail?.count ?? 0;
            },
            { once: true }
        );
    });

    // 1. The profile boots on a vector basemap whose style this spec serves.
    const origin = new URL(baseURL("core")).origin;
    const patched = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = THEME.id; // the theme that shows the layers judged here
        const basemaps = bundle.basemaps?.basemaps;
        if (!basemaps || typeof basemaps !== "object") {
            throw new Error("le bundle ne porte plus `basemaps.basemaps` : la spec ne mord plus");
        }
        for (const definition of Object.values(basemaps)) {
            definition.defaultBasemap = false;
        }
        basemaps[BASEMAP_KEY] = {
            id: BASEMAP_KEY,
            label: "E2E vector",
            type: "maplibre",
            style: new URL(STYLE_PATH, origin).href,
            attribution: CREDIT,
            defaultBasemap: true,
        };
    });

    // 2. The style is HELD: its request proves `setStyle` ran; it is answered once released.
    let markRequested: () => void = () => {};
    const requested = new Promise<void>((resolve) => {
        markRequested = () => resolve();
    });
    let release: () => void = () => {};
    const released = new Promise<void>((resolve) => {
        release = () => resolve();
    });
    await context.route(`**${STYLE_PATH}**`, async (route) => {
        markRequested();
        await released;
        await route.fulfill({ json: FIXTURE_STYLE });
    });

    await page.goto("/");
    await bootMap(page);
    expect(patched.served > 0, "le bundle du profil n'a pas été réécrit").toBe(true);

    await within(requested, WAIT_MS, "le fond vectoriel par défaut n'a jamais demandé son style");
    await page.waitForFunction(() => (window as PhaseWin).__glPhase1 >= 0, null, {
        timeout: WAIT_MS,
    });
    return { release };
}

/** Waits until the fixture style is the live one and fully loaded. */
async function waitStyleArrived(page: Page): Promise<void> {
    await page.waitForFunction(
        (name) => {
            const native = (
                window as EarlyWin<EarlyCoreMapApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            return native?.getStyle?.()?.name === name && native.isStyleLoaded() === true;
        },
        STYLE_NAME,
        { timeout: WAIT_MS }
    );
}

test("un fond vectoriel par défaut garde les couches créées pendant le téléchargement de son style", async ({
    page,
    context,
}) => {
    const { release } = await bootOnHeldVectorBasemap(page, context);

    // 3. The integrator's layer, created while the basemap's style is still downloading.
    const landed = await page.evaluate(async (id) => {
        const gl = (window as Win<Api>).GeoLeaf;
        const native = gl.Core.getMap().getNativeMap();
        const center = native.getCenter();
        await gl.Layers.create({
            id,
            label: id,
            inlineData: {
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        geometry: { type: "Point", coordinates: [center.lng, center.lat] },
                        properties: {},
                    },
                ],
            },
        });
        return (
            !!native.getSource(`gl-src-${id}`) && native.getStyle().name !== "e2e-vector-fixture"
        );
    }, LATE_LAYER);
    expect(landed, "la couche n'a pas atteint la carte AVANT l'arrivée du style").toBe(true);

    // 4. The style arrives.
    release();
    await waitStyleArrived(page);

    // 5. What the kernel believes present IS present — the contradiction the report described.
    const registry = await page.evaluate(() => {
        const adapter = (window as Win<Api>).GeoLeaf.Core.getMap();
        const native = adapter.getNativeMap();
        const layers = adapter.getLayerRegistry();
        const gone: string[] = [];
        for (const id of layers.getAllLayerIds()) {
            const entry = layers.get(id);
            if (!native.getSource(entry.sourceId)) gone.push(entry.sourceId);
            for (const sub of entry.subLayerIds) if (!native.getLayer(sub)) gone.push(sub);
        }
        return { ids: layers.getAllLayerIds(), gone };
    });
    expect(registry.ids, "la couche créée n'est plus enregistrée").toContain(LATE_LAYER);
    expect(registry.ids.length, "le profil n'a chargé aucune couche").toBeGreaterThan(1);
    expect(
        registry.gone,
        "effacées par l'arrivée du style alors que le noyau les croit là"
    ).toEqual([]);

    // 6. Painted: the engine renders the late layer's feature.
    await expect
        .poll(
            () =>
                page.evaluate((id) => {
                    const adapter = (window as Win<Api>).GeoLeaf.Core.getMap();
                    const native = adapter.getNativeMap();
                    const layers = adapter
                        .getLayerRegistry()
                        .getSubLayerIds(id)
                        .filter((sub) => native.getLayer(sub));
                    return layers.length ? native.queryRenderedFeatures({ layers }).length : 0;
                }, LATE_LAYER),
            {
                timeout: 15_000,
                message: "la couche créée pendant le téléchargement n'est pas peinte",
            }
        )
        .toBeGreaterThan(0);

    // 7. The vector basemap's declared credit reached its uncredited source.
    const credit = await page.evaluate(() => {
        const source = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().getStyle().sources[
            "e2e-base"
        ];
        return source && "attribution" in source ? source.attribution : undefined;
    });
    expect(credit, "le crédit déclaré du fond vectoriel n'est pas posé").toBe(CREDIT);
});

test("un fond vectoriel par défaut reçoit les étiquettes à l'arrivée de son style, dans la police de ce style", async ({
    page,
    context,
}) => {
    const { release } = await bootOnHeldVectorBasemap(page, context);

    /** The label layer's `text-font`, or `null` when the layer is not in the live style. */
    const labelFont = (): Promise<unknown> =>
        page.evaluate((id): unknown => {
            const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            return native.getLayer(id) ? (native.getLayoutProperty(id, "text-font") ?? []) : null;
        }, LABEL_LAYER);

    // 1. PRECONDITION — the labelled layer is on the map, and its labels WAIT. A label reads its
    // font from the basemap's style, so the renderer creates none over a style that holds no
    // basemap yet: no label is drawn in a font the arriving style would not serve. Without this
    // check a label built early and merely carried would pass the last assertion by luck.
    await page.waitForFunction(
        (id) =>
            !!(window as EarlyWin<EarlyCoreMapApi>).GeoLeaf?.Core?.getMap?.()
                ?.getNativeMap?.()
                ?.getSource?.(id),
        LABEL_SOURCE,
        { timeout: WAIT_MS }
    );
    expect(await labelFont(), "une étiquette a été posée avant l'arrivée du fond").toBeNull();

    // 2. The style arrives.
    release();
    await waitStyleArrived(page);

    // 3. The labels are there, built against the incoming style.
    await expect
        .poll(labelFont, {
            timeout: 15_000,
            message: `${LABEL_LAYER} n'a pas été posée à l'arrivée du style, ou pas dans sa police`,
        })
        .toEqual(FIXTURE_FONT);
});
