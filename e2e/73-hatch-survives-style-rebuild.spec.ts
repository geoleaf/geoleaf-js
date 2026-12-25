/**
 * 73 — A HATCHED LAYER KEEPS ITS PATTERN WHEN THE ENGINE REBUILDS THE STYLE
 *
 * A hatch is an image GeoLeaf draws on a canvas and hands to the engine (`map.addImage`); the
 * fill sub-layer names it in `fill-pattern`. An image is not part of the style. When a basemap
 * switch replaces the style, the engine first tries to DIFF the two styles — and on that path the
 * images survive. When the diff fails it rebuilds the style from scratch, with a new image
 * manager: the layers are carried by the transform, the images they name are not.
 *
 * 🛑 WHAT MAKES THE DIFF FAIL — not a sprite or a glyphs change, which the engine diffs. An
 * incoming style that declares `centerAltitude`: a command the diff emits and nothing implements.
 * Measured in MapLibre 6.7.0, and still so in 6.12.0.
 *
 * `terrain` USED to: its operation called `Map.setTerrain` on the wrong receiver and threw, on the
 * way in and on the way out. Fixed upstream in 6.10.0 ("Fix `setStyle` calling `Map.setTerrain`
 * with the wrong `this`"); measured on 16/10/2026, once the repository moved to 6.12.0, the very
 * case below turned red — the engine no longer rebuilt. It stays, its expectation inverted: a
 * future MapLibre that breaks the terrain diff again reddens it.
 *
 * ⚠️ THE CONTROL IS THE FIRST TEST, and it is what makes the two others mean something: the same
 * switch through a style the engine can diff keeps the engine's style object, and the pattern.
 * The witness of a rebuild is that object's IDENTITY — the console warning is emitted once per
 * message and cannot tell two rebuilds apart.
 *
 * ⚠️ THE PATTERN IS MEASURED, NOT DERIVED: the hatch images are read off the map before the
 * switch, with the fill layers naming them. No shipped profile pairs a hatched layer with a
 * vector basemap, so the basemaps are fixtures, same-origin: no third party decides the verdict.
 *
 * ⚠️ THE SPEC CARRIES ITS OWN HATCH. The reference profile declares no hatched layer, so the
 * bundle the page receives is rewritten: a polygon layer the starting theme shows gets a `hatch`
 * rule on the style that theme draws it with. The layer is asked for, never named, and a witness
 * says the rewrite bit — without it the preconditions below would time out on a profile that
 * simply has nothing to hatch.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { flatDemTile } from "./helpers/dem-tile.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    layerWith,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const VECTOR_KEY = "e2e-vector";
const STYLE_PATH = "/__e2e__/hatch-vector-style.json";
const STYLE_NAME = "e2e-hatch-fixture";
const DEM_SEGMENT = "__e2e_dem__";
const WAIT_MS = 30_000;

/** What this spec calls on the page. */
interface Api extends CoreMapApi {
    Baselayers: {
        getActiveKey(): string | null;
        registerBaseLayer(
            key: string,
            definition: { type: string; label: string; style: string }
        ): void;
        setBaseLayer(key: string): void;
    };
}

/** `window`, with the engine's style object this spec sets aside. */
type MarkedWin = Win<Api> & { __e2eEngineStyle?: unknown };

/** What a reading of the map found. */
interface Hatches {
    images: string[];
    layers: Record<string, string>;
}

/** One incoming style, by what it does to the engine's diff. */
interface Scenario {
    name: string;
    rebuilds: boolean;
    rebuildsOnTheWayBack: boolean;
    style: (origin: string) => object;
}

/** The polygon layer that receives the hatch: on the map right after the boot. */
const HATCHED = layerWith(
    { geometry: "polygon", atBoot: true },
    "une couche de polygones montrée par le thème de départ"
);

/** The style the starting theme draws that layer with — the layer's default one when it names none. */
const HATCHED_STYLE = (() => {
    const inTheme = themeShowing(HATCHED.id).layers.find((l) => l.id === HATCHED.id)?.style;
    const byDefault = HATCHED.styles?.available?.find(
        (s) => s.file === HATCHED.styles?.default
    )?.id;
    const id = inTheme ?? byDefault;
    if (!id)
        throw new Error("la couche de polygones du profil de référence ne déclare aucun style");
    return id;
})();

/** The hatch laid on that style: a diagonal pattern, drawn alone. */
const HATCH = {
    enabled: true,
    type: "diagonal",
    angleDeg: 45,
    spacingPx: 10,
    stroke: { color: "#94d180", opacity: 1, widthPx: 1 },
    renderMode: "pattern_only",
};

/** The fixture basemap the engine can diff: a background and one empty GeoJSON source. */
const DIFFABLE = {
    version: 8,
    name: STYLE_NAME,
    sources: {
        "e2e-base": { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
        { id: "e2e-background", type: "background", paint: { "background-color": "#e8eef2" } },
        { id: "e2e-base-fill", type: "fill", source: "e2e-base" },
    ],
};

/** The incoming styles, by what each does to the engine's diff. */
const CASES: Scenario[] = [
    {
        name: "un style que le moteur sait différencier garde les images (contrôle)",
        rebuilds: false,
        rebuildsOnTheWayBack: false,
        style: () => DIFFABLE,
    },
    {
        name: "un style qui déclare `centerAltitude` fait reconstruire le style",
        rebuilds: true,
        rebuildsOnTheWayBack: false,
        style: () => ({ ...DIFFABLE, centerAltitude: 100 }),
    },
    {
        name: "un style qui déclare `terrain` se différencie, à l'aller et au retour (MapLibre ≥ 6.10)",
        rebuilds: false,
        rebuildsOnTheWayBack: false,
        style: (origin) => ({
            ...DIFFABLE,
            sources: {
                ...DIFFABLE.sources,
                "e2e-dem": {
                    type: "raster-dem",
                    tiles: [`${origin}/${DEM_SEGMENT}/{z}/{x}/{y}.png`],
                    tileSize: 256,
                    encoding: "terrarium",
                    maxzoom: 4,
                },
            },
            terrain: { source: "e2e-dem" },
        }),
    },
];

const DEM_TILE = flatDemTile();

/**
 * The hatch images on the map, the fill layers that name them, and what of both is gone.
 *
 * @param expected What an earlier reading found — `null` on the first reading.
 */
function hatches(page: Page, expected: Hatches | null) {
    return page.evaluate((expected) => {
        const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const images = native.listImages().filter((id) => id.startsWith("gl-hatch-"));
        const layers: Record<string, string> = {};
        for (const layer of native.getStyle().layers) {
            const pattern = layer.type === "fill" ? layer.paint?.["fill-pattern"] : null;
            if (typeof pattern === "string" && pattern.startsWith("gl-hatch-")) {
                layers[layer.id] = pattern;
            }
        }
        return {
            images: images.sort(),
            layers,
            missingImages: (expected?.images ?? []).filter((id) => !native.hasImage(id)),
            missingLayers: Object.keys(expected?.layers ?? {}).filter((id) => !layers[id]),
        };
    }, expected);
}

/** Marks the engine's style object, so a later reading can tell whether it was replaced. */
function markEngineStyle(page: Page) {
    return page.evaluate(() => {
        const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        (window as MarkedWin).__e2eEngineStyle = native.style;
    });
}

/** Whether the engine replaced its style object since {@link markEngineStyle}. */
function engineStyleReplaced(page: Page) {
    return page.evaluate(() => {
        const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        return native.style !== (window as MarkedWin).__e2eEngineStyle;
    });
}

test.beforeEach(async ({ context }) => {
    // The raster basemap is not this spec's subject: its third-party latency must not decide it.
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await context.route(`**/${DEM_SEGMENT}/**`, (route) =>
        route.fulfill({ status: 200, contentType: "image/png", body: DEM_TILE })
    );
});

for (const scenario of CASES) {
    test(`[basemaps] les hachures traversent une bascule de fond — ${scenario.name}`, async ({
        page,
        context,
    }) => {
        const rebuildWarnings: string[] = [];
        page.on("console", (msg) => {
            if (msg.text().includes("Unable to perform style diff")) {
                rebuildWarnings.push(msg.text());
            }
        });
        await context.route(`**${STYLE_PATH}*`, (route) =>
            route.fulfill({ json: scenario.style(new URL(route.request().url()).origin) })
        );
        const hatched = await rewriteBundle(context, (bundle) => {
            const document = bundle.layerStyleDocuments?.[HATCHED.id]?.[HATCHED_STYLE];
            if (typeof document !== "object" || document === null) return;
            const drawn = document as { style?: Record<string, unknown> };
            drawn.style = { ...drawn.style, hatch: HATCH };
        });
        await armAppReadyWitness(page);
        await page.goto("/");
        await waitAppReadyWitness(page);
        expect(
            hatched.served,
            "le bundle n'a pas été réécrit : la couche du profil n'a reçu aucune hachure"
        ).toBeGreaterThan(0);
        // 🛑 The boot's own basemap activation is DEFERRED until the style is ready, and
        // `geoleaf:app:ready` does not wait for it: read before it has run, the active key is
        // `null` — and the way back below would ask for no basemap at all. Measured: one run in
        // three. A settled camera is the witness that the activation has run.
        await awaitSettledCamera(page);

        // 0. PRECONDITIONS — a hatch image on the map, and a fill layer naming it.
        await expect
            .poll(async () => (await hatches(page, null)).images.length, {
                timeout: WAIT_MS,
                message: "aucune hachure sur la carte : la spec ne mesure rien",
            })
            .toBeGreaterThan(0);
        const before = await hatches(page, null);
        expect(
            Object.keys(before.layers).length,
            "aucune couche ne nomme une hachure : la spec ne mesure rien"
        ).toBeGreaterThan(0);
        const rasterKey = await page.evaluate(() =>
            (window as Win<Api>).GeoLeaf.Baselayers.getActiveKey()
        );
        expect(rasterKey, "aucun fond actif au départ : le retour ne mesurerait rien").toBeTruthy();
        // Unreachable past the assertion above: it only tells the compiler the key is a string.
        if (!rasterKey) throw new Error("aucun fond actif au départ");

        // 1. raster → vector: the style downloads, then the engine diffs it — or fails to.
        await markEngineStyle(page);
        await page.evaluate(
            ({ key, url }) => {
                const bl = (window as Win<Api>).GeoLeaf.Baselayers;
                bl.registerBaseLayer(key, {
                    type: "maplibre",
                    label: "E2E vector",
                    style: location.origin + url,
                });
                bl.setBaseLayer(key);
            },
            { key: VECTOR_KEY, url: STYLE_PATH }
        );
        await page.waitForFunction(
            (name) => {
                const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                return native.getStyle()?.name === name && native.isStyleLoaded() === true;
            },
            STYLE_NAME,
            { timeout: WAIT_MS }
        );

        // The witness: without it, a pattern still there would say nothing about a rebuild.
        expect(
            await engineStyleReplaced(page),
            scenario.rebuilds
                ? "le moteur n'a pas reconstruit le style : la spec ne mesure pas ce qu'elle annonce"
                : "le moteur a reconstruit un style qu'il devait différencier"
        ).toBe(scenario.rebuilds);
        expect(rebuildWarnings.length > 0, "l'avertissement de reconstruction du moteur").toBe(
            scenario.rebuilds
        );

        // The subject. Polled: the images are put back by the `style.load` handler.
        await expect
            .poll(async () => (await hatches(page, before)).missingImages, {
                timeout: 10_000,
                message: "hachures perdues par raster → vecteur",
            })
            .toEqual([]);
        expect(
            (await hatches(page, before)).missingLayers,
            "couches hachurées perdues par raster → vecteur"
        ).toEqual([]);

        // 2. vector → raster: an inline empty style.
        await markEngineStyle(page);
        await page.evaluate(
            (key) => (window as Win<Api>).GeoLeaf.Baselayers.setBaseLayer(key),
            rasterKey
        );
        await page.waitForFunction(
            (name) => {
                const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                return native.getStyle()?.name !== name && native.isStyleLoaded() === true;
            },
            STYLE_NAME,
            { timeout: WAIT_MS }
        );
        expect(
            await engineStyleReplaced(page),
            "reconstruction du style au retour vers le fond raster"
        ).toBe(scenario.rebuildsOnTheWayBack);
        await expect
            .poll(async () => (await hatches(page, before)).missingImages, {
                timeout: 10_000,
                message: "hachures perdues par vecteur → raster",
            })
            .toEqual([]);
        expect(
            (await hatches(page, before)).missingLayers,
            "couches hachurées perdues par vecteur → raster"
        ).toEqual([]);
    });
}
