/**
 * 38 — EDITING AN EXISTING LINE REALLY PERSISTS
 *
 * 🛑 THE DEFECT THIS SPEC EXISTS FOR. The picker resolved a feature's identity by `hit.id`
 * alone, and the core then set `promoteId` on POINT sources only — so on a line or polygon layer
 * MapLibre handed back NO top-level id. `featureId` was `""`, every downstream gate is guarded
 * on it, and "select → edit → save" therefore persisted NOTHING, without an error.
 *
 * ⚠️ TWO FIXES CLOSE IT NOW, AND EITHER ALONE IS ENOUGH. The picker reads `properties.id` too,
 * and the core has since promoted `id` on EVERY layer source (`maplibre-layer-builders.ts`).
 * Measured on 12/09/2026: reverting one site leaves this spec green; it turns red — with its
 * polygon sibling `43-editor-polygon-edit.spec.ts` — only when BOTH are reverted.
 *
 * ⚠️ THE SUITE COULD NOT HAVE SEEN IT. It declares no editable line layer anywhere and never
 * arms the selection tool. This spec supplies both by INTERCEPTION rather than by editing
 * `profiles/`, which is a shop window and not a fixture: a route hands a shipped line
 * layer an `edition` + `write` block and a substitute feature. The shipped data would not do
 * on its own — no line feature of the reference profile carries an `id` at all, neither
 * top-level nor in `properties`, so there would be nothing to resolve.
 *
 * 🛑 WHAT IS ASSERTED, AND WHERE. The subject is the OUTBOX — the bytes that landed — never
 * an event. `e2e/helpers/idb.ts` exists because the early offline defects all survived the
 * same way: a spec asserted that something *happened* and never that the right bytes did.
 *
 * ⚠️ The network is cut on purpose. Online, `auto-adapter` would POST to a `/api/` route the
 * static host answers with a 405 — a client error, which is NOT a transport failure, so
 * nothing would fall back to the queue and there would be nothing to read. Offline is also
 * the scenario the product is for.
 *
 * ⚠️ The SOURCE-vs-TILE half of the fix is proven in the unit suite
 * (`packages/plugins/editor/src/__tests__/layer-picker-branches.test.ts`), NOT here: observing
 * the clipping in a browser needs a line long enough to cross a tile boundary at the test's
 * zoom, which would measure the zoom rather than the correction.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readStore, GEOLEAF_DB } from "./helpers/idb.js";
import { goOffline } from "./helpers/offline.js";
import { armEditor } from "./helpers/editor.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, EarlyWin, LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    layerDataPath,
    layerWith,
    rewriteBundle,
    themeShowing,
    titleProperty,
    type Geometry,
    type ProfileFeature,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** The layer the substitute line takes the place of — linear, and read from a local file. */
const LAYER = layerWith(
    { geometry: "polyline", localFile: true, titled: true },
    "une couche de lignes titrée, à fichier local"
);
/** The one property the layer's writes carry: its title. */
const TITLE = titleProperty(LAYER);

/** Identity the substitute line carries — in `properties` ONLY, like every real line layer. */
const LINE_ID = "cable-7";

/** What this spec calls on the page. */
type Api = CoreMapApi & LayersApi;

/** The drawing engine's source, read through whichever of its two faces is there. */
interface DrawnSource {
    serialize?: () => { data?: DrawnData };
    _data?: DrawnData;
}

/** What the drawing engine's source holds. */
interface DrawnData {
    features?: unknown[];
}

/** An entry of the outbox, reduced to what this spec reads. */
interface OutboxEntry {
    layerId: string;
    localId: string;
    kind: string;
}

/** A record of the per-entity store, reduced to what this spec reads. */
interface FeatureRecord {
    localId: string;
    serverId?: string;
    feature: { geometry: { type: string } };
}

/**
 * Makes a line layer editable, and gives it a feature whose identity lives in `properties`.
 *
 * ⚠️ THE INTERCEPT IS ON `profile-bundle.json`, NOT on the layer's own config file. The
 * deploy INLINES every layer config into one bundle at build time, so `<id>_config.json` is
 * never fetched at runtime — a route on it fires zero times and the test times out on a layer
 * that never loaded. Only a run against the real artefact says that.
 *
 * ⚠️ THE SUBJECT IS A LINE LAYER THE PROFILE SHIPS READ-ONLY, made editable here: the layer is
 * chosen for being LINEAR and for carrying data to click, which is all the defect needs. The
 * bundle is rewritten to start on a theme that shows it — there is nothing on screen to click
 * otherwise — and to leave it the ONLY editable layer of the page: the picker takes the first
 * editable layer under the click, and the proof layers of that theme must not be it. Its
 * device-first read is switched off, so that what is on the map is the substitute feature.
 *
 * ⚠️ The substitute geometry REUSES the shipped feature's own coordinates. Inventing them
 * would tie the test to where the map happens to look, which is a property of the profile and
 * not of the code under test.
 */
async function armEditableLine(context: BrowserContext): Promise<{ served: number }> {
    // On the CONTEXT: the GeoJSON loader fetches from a Web Worker.
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        for (const other of Object.values(bundle.layerConfigs)) delete other.edition;
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: false };
        cfg.editableGeometryTypes = ["LineString"];
        cfg.interactiveShape = true;
        cfg.offline = { ...(cfg.offline ?? {}), enabled: false };
        cfg.write = {
            enabled: true,
            endpoint: "/api/lines",
            dialect: "collection",
            geometryProperty: "geom",
            properties: [TITLE],
        };
    });

    await context.route(`**${layerDataPath(LAYER)}**`, async (route) => {
        const fc = (await (await route.fetch()).json()) as { features?: ProfileFeature[] };
        const line = (fc.features ?? []).find((f) => f.geometry.type === "LineString");
        if (!line) throw new Error(`aucune LineString dans les données de \`${LAYER.id}\``);
        const geometry: Geometry = line.geometry;
        await route.fulfill({
            json: {
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        // 🛑 NO top-level `id` — the whole point: identity lives in
                        // `properties`, as on every real line layer of this profile.
                        properties: { id: LINE_ID, [TITLE]: "Câble 7" },
                        geometry,
                    },
                ],
            },
        });
    });
    return witness;
}

/**
 * Screen position of the loaded line's MIDDLE vertex, through the live map's own projection.
 *
 * Read from the source rather than written here: a hard-coded coordinate would tie the test
 * to where this profile happens to look, which no part of the code under test decides.
 */
async function projectMidVertex(page: Page, layerId: string): Promise<{ x: number; y: number }> {
    // 🛑 THE MAP MUST BE ZOOMED IN FIRST, and this is not a convenience. A line layer may
    // carry a `minzoom` above the zoom the profile opens at: it is then simply NOT RENDERED at
    // boot, so `queryRenderedFeatures` returns the polygons underneath and the picker has
    // nothing to pick. Measured — and it is invisible to any test that stops at "the layer
    // has features".
    // 🛑 THE JUMP IS REPLAYED UNTIL THE LINE IS RENDERED, and that is not a precaution: the
    // application applies ITS initial view ASYNCHRONOUSLY, AFTER the layers have loaded. A
    // `jumpTo` fired as soon as `getFeatureCount > 0` is therefore taken back — measured: the
    // camera falls back to its opening zoom, where such a layer renders NOTHING. The
    // original wait watched `getZoom() > 8`, which is TRANSIENTLY true right after the jump:
    // it passed, then the click landed on a map already zoomed back out, the picker had nothing
    // to pick, and the failure was declared ten seconds later on `td-linestring` — i.e. in the
    // wrong place.
    //
    // ⚠️ The wait now asks what the test REALLY needs: is the line on screen? A zoom level is
    // only a means of putting it there.
    await expect
        .poll(
            async () =>
                page.evaluate((id) => {
                    const G = (window as Win<Api>).GeoLeaf;
                    const map = G.Core.getMap().getNativeMap();
                    // A projection taken mid-animation is stale by the time the mouse acts on
                    // it — spec 43 already carried this guard; see `helpers/camera.js`.
                    if (map.isMoving()) return 0;
                    const coords = G.Layers.getFeatures(id)[0]?.geometry.coordinates as
                        [number, number][] | undefined;
                    const middle = coords?.[Math.floor(coords.length / 2)];
                    if (!middle) return 0;
                    if (map.getZoom() < 8) {
                        map.jumpTo({ center: middle, zoom: 9 });
                        return 0;
                    }
                    return map.queryRenderedFeatures().filter((f) => f.layer.id.includes(id))
                        .length;
                }, layerId),
            { timeout: 30000, intervals: [500], message: "la ligne n'est jamais rendue à l'écran" }
        )
        .toBeGreaterThan(0);

    // 🛑 `project()` RETURNS CONTAINER COORDINATES, `page.mouse.click` EXPECTS PAGE ONES —
    // and the difference was zero only by luck. The map container does not sit at the corner
    // of the window: it lives under the application's chrome, and anything added there shifts
    // the click by as much. Measured at 41 px once the sync banner arrived (R7): the click
    // landed 41 px above the line, no selection happened anywhere, and the failure was
    // declared ten seconds later on `td-linestring`. The offset is now READ, never assumed.
    return page.evaluate((id) => {
        const G = (window as Win<Api>).GeoLeaf;
        const coords = G.Layers.getFeatures(id)[0]?.geometry.coordinates as
            [number, number][] | undefined;
        const c = coords?.[Math.floor(coords.length / 2)];
        if (!c) throw new Error(`no line loaded in ${id}`);
        const map = G.Core.getMap().getNativeMap();
        const p = map.project(c);
        const rect = map.getContainer().getBoundingClientRect();
        return { x: p.x + rect.left, y: p.y + rect.top };
    }, layerId);
}

test("[editor] éditer une ligne SANS `id` de premier niveau atteint bien l'outbox", async ({
    page,
    context,
}) => {
    const witness = await armEditableLine(context);
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    await page.waitForFunction(
        (id) => {
            const L = (window as EarlyWin<Partial<Api>>).GeoLeaf?.Layers;
            try {
                return (L?.getFeatureCount(id) ?? 0) > 0;
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: 20000 }
    );
    // The layer is editable only by the rewrite: a bundle served as shipped would prove nothing.
    expect(witness.served, "the served bundle was rewritten").toBeGreaterThan(0);

    await armEditor(page);
    await goOffline(context, page);

    // 🛑 No gesture before the camera is posed: a basemap applied late tilts it to `pitch: 60`
    // mid-drag, and the drag is lost in silence (see `helpers/camera.js`).
    await awaitSettledCamera(page);

    // Click the middle of the line — a real click, so `queryRenderedFeatures` really hits.
    const mid = await projectMidVertex(page, LAYER.id);
    await page.mouse.click(mid.x, mid.y);

    // 🛑 THE IDENTITY MUST HAVE BEEN RESOLVED. Without it Terra Draw still receives a copy —
    // the selection LOOKS fine — and nothing downstream ever fires. Asserting the copy alone
    // would be green on the defect.
    await page.waitForFunction(
        () => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const src = map.getSource("td-linestring") as DrawnSource | undefined;
            const data = src?.serialize?.().data ?? src?._data;
            return (data?.features?.length ?? 0) > 0;
        },
        null,
        { timeout: 10000 }
    );

    // Drag the middle vertex — the gesture that marks the selection dirty.
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x, mid.y - 40, { steps: 8 });
    await page.mouse.up();

    // 🛑 THE KEYBOARD UNDOES AND REDOES IT. The two shortcuts were silent as soon as the document
    // held a modal dialog, shown or not — and the page keeps a closed one from the boot on.
    // Read on the two buttons, which offer only what the history holds.
    const undo = page.locator(".gl-editor-action-btn").nth(0);
    const redo = page.locator(".gl-editor-action-btn").nth(1);
    await expect(undo).toBeEnabled();
    await expect(redo).toBeDisabled();
    await page.keyboard.press("Control+z");
    await expect(undo).toBeDisabled();
    await expect(redo).toBeEnabled();
    await page.keyboard.press("Control+Shift+z");
    await expect(undo).toBeEnabled();
    await expect(redo).toBeDisabled();

    // Enter leaves select mode → deselect → commit. The editor binds it for this.
    await page.keyboard.press("Enter");

    // The subject: what LANDED. The outbox is keyed by `seq`, so insertion order is the read.
    await expect
        .poll(
            async () => {
                const rows = await readStore<OutboxEntry>(page, {
                    db: GEOLEAF_DB,
                    store: "outbox",
                });
                return rows.filter((r) => r.layerId === LAYER.id).length;
            },
            { timeout: 15000, message: "aucune écriture n'a atteint l'outbox" }
        )
        .toBeGreaterThan(0);

    const rows = await readStore<OutboxEntry>(page, { db: GEOLEAF_DB, store: "outbox" });
    const entry = rows.find((r) => r.layerId === LAYER.id);
    expect(entry?.kind).toBe("update");
    // 🛑 THE IDENTITY ON THE WIRE. `""` here is the defect in its final form: an update
    // addressed to nothing, which the server cannot apply and no error announces.
    // ⚠️ The key is `srv:<id>` since 17/09/2026: the picker names the SERVER identity, and the
    // store resolves it to the key a download would have used — which is what lets the push
    // filter on `id=eq.<id>` instead of `id=eq.null`.
    expect(entry?.localId).toBe(`srv:${LINE_ID}`);

    const features = await readStore<FeatureRecord>(page, { db: GEOLEAF_DB, store: "features" });
    const stored = features.find((f) => f.serverId === LINE_ID);
    expect(stored, "l'entité éditée n'est pas dans le magasin local").toBeTruthy();
    expect(stored?.localId).toBe(`srv:${LINE_ID}`);
    expect(stored?.feature.geometry.type).toBe("LineString");
});
