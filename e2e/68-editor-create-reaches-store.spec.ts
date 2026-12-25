/**
 * 68 — A FEATURE CREATED WITH THE EDITOR IS IN ITS LAYER, UNDER ITS IDENTITY
 *
 * 🛑 THE DEFECT, MEASURED ON 27/09/2026. Modifying and deleting went through the layer's store
 * (`GeoLeaf.Layers`); creating did not, and the created feature had no name:
 *  - a point placed with "add a point" vanished with its marker, drawn nowhere until reload;
 *  - a drawn shape stayed in the drawing layer with no identity — moving it was never
 *    persisted, and deleting it left its creation queued, back at the next load;
 *  - `feature-saved` carried `featureId: ""`, and nothing — search, `getFeatureById` — found it;
 *  - at the next load, the queued creation came back WITHOUT an identity (the device stores it
 *    as the form submitted it), one copy per restore pass, unfindable and uneditable.
 *
 * Each test below was seen red on the bundle built before the fix.
 *
 * 🛑 AND A CREATED FEATURE COULD NOT BE DELETED EITHER, measured on 27/09/2026 once it could be
 * selected: the editor's deletion removed the SELECTED copy, the drawing engine deselected it
 * first, and the deselect handler removed that same copy before the engine threw on it (the
 * mechanism is written out in `44`). The last test deletes a creation still queued: the creation
 * leaves the outbox, nothing is ever sent. Seen red on the bundle built before that fix.
 *
 * ⚠️ THE SERVER IS A ROUTE, NOT A BACKEND, as in `44`: the layer's `write.endpoint` is
 * fulfilled by Playwright. The layer is a titled point layer of the reference profile, read from
 * a local file and not clustered; the served bundle is rewritten to start on a theme that shows
 * it and to make it editable, searchable and writable, its title the only field the form
 * captures — its device-first read is switched OFF, so what a reload shows of the capture is the
 * restore's doing; the last test switches it ON, and reads the capture back from the device.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readStore, GEOLEAF_DB } from "./helpers/idb.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import type {
    CoreMapApi,
    EarlyCoreMapApi,
    EarlyWin,
    LayersApi,
    PluginsApi,
    Win,
} from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    defaultTheme,
    layerWith,
    propertyName,
    rewriteBundle,
    themeShowing,
    titleProperty,
    visibleLayerIds,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

// ⚠️ NOT CLUSTERED: a created point is selected by a click where ITS LAYER draws it, and a
// cluster draws a count there instead of the feature.
const LAYER = layerWith(
    { geometry: "point", localFile: true, titled: true, clustered: false },
    "une couche de points titrée, à fichier local, sans regroupement"
);
/** The one property the form captures: the layer's title. */
const TITLE = titleProperty(LAYER);
const ENDPOINT = "https://backend.test/captures";
const WAIT_MS = 20_000;
/** A zoom at which the layer draws its features, close enough to aim at one of them. */
const DRAWN_ZOOM = 7;

/** What this spec calls on the page. */
type Api = CoreMapApi &
    PluginsApi & {
        Layers: LayersApi["Layers"] & {
            search(query: string): { layerId: string; featureId: string }[];
        };
        Editor: {
            toggleMenu(): void;
            AddForm: { openAddForm(at: { lat: number; lng: number }): void };
        };
    };

/** The flags this spec lays on `window`. */
interface Flags {
    __saved: { featureId: string }[];
    __queued: number;
}

/** The drawing engine's source, read through whichever of its two faces is there. */
interface DrawnSource {
    serialize?: () => { data?: DrawnData };
    _data?: DrawnData;
}

/** What the drawing engine's source holds. */
interface DrawnData {
    features?: { properties?: Record<string, unknown> | null }[];
}

/** A feature of the store, by what identifies it. */
interface Held {
    id: string | number | null;
    propId: unknown;
}

/** An entry of the outbox, reduced to what this spec reads. */
interface OutboxEntry {
    layerId: string;
    localId: string;
    kind: string;
    state: string;
}

/** A record of the per-entity store, reduced to what this spec reads. */
interface FeatureRecord {
    localId: string;
    feature?: { geometry?: { coordinates?: unknown }; properties?: Record<string, unknown> };
}

/** The outbox entries of LAYER. */
async function owedOf(page: Page): Promise<OutboxEntry[]> {
    const entries: OutboxEntry[] = await readStore(page, { db: GEOLEAF_DB, store: "outbox" });
    return entries.filter((r) => r.layerId === LAYER.id);
}

/** The per-entity records held under `localId`. */
async function recordsOf(page: Page, localId: Held["id"]): Promise<FeatureRecord[]> {
    const records: FeatureRecord[] = await readStore(page, { db: GEOLEAF_DB, store: "features" });
    return records.filter((r) => r.localId === localId);
}

/**
 * Makes the layer editable, searchable and writable, and answers its writes with `status`.
 * Routes go on the CONTEXT: the GeoJSON loader fetches from a Web Worker (`59`).
 *
 * @param status - What the write endpoint answers.
 * @param opts - `readOffline` switches the device-first read ON.
 */
async function armLayer(
    context: BrowserContext,
    status: number | "unreachable",
    { readOffline = false }: { readOffline?: boolean } = {}
): Promise<void> {
    await rewriteBundle(context, (bundle) => {
        // The layer must be on the map right after the boot.
        if (!visibleLayerIds(defaultTheme()).includes(LAYER.id)) {
            bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        }
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: true };
        cfg.editableGeometryTypes = ["Point"];
        cfg.interactiveShape = true;
        cfg.offline = { ...(cfg.offline ?? {}), enabled: readOffline };
        cfg.searchable = { fields: [`properties.${TITLE}`] };
        cfg.write = {
            enabled: true,
            endpoint: ENDPOINT,
            dialect: "collection",
            geometryProperty: "geom",
            properties: [TITLE],
        };
        // The title is the ONLY field the form captures: any other field that declares `edit`
        // loses it, so that the capture's attributes are the title and nothing else.
        const fields = cfg.attributes?.fields ?? [];
        const field = fields.find((f) => propertyName(f) === TITLE);
        if (!field) {
            throw new Error(`\`${LAYER.id}\` ne déclare plus le champ \`properties.${TITLE}\``);
        }
        for (const other of fields) delete other.edit;
        field.edit = {};
    });
    // ⚠️ "unreachable" ABORTS at the network layer: `context.setOffline(true)` does not stop a
    // routed request — measured, the drain pushed the creation "offline" through the route.
    await context.route(`${ENDPOINT}**`, (route) =>
        status === "unreachable"
            ? route.abort("internetdisconnected")
            : status === 200
              ? route.fulfill({
                    status: 200,
                    contentType: "application/json",
                    body: JSON.stringify([
                        { id: 6801, [TITLE]: "créée", updated_at: "2026-09-27T10:00:00+00:00" },
                    ]),
                })
              : route.fulfill({ status, body: "" })
    );
}

/** Boots the page and waits for the layer's features. */
async function boot(page: Page): Promise<void> {
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: WAIT_MS });
    await page.waitForFunction(
        (id) => {
            try {
                const count = (window as EarlyWin<Partial<Api>>).GeoLeaf?.Layers?.getFeatureCount(
                    id
                );
                return (count ?? 0) > 0;
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: WAIT_MS }
    );
}

/** Loads the editor and records every `feature-saved` detail on `window.__saved`. */
async function loadEditor(page: Page): Promise<void> {
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("editor"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Editor === "object",
        null,
        { timeout: 15_000 }
    );
    await page.evaluate(() => {
        const w = window as Window & typeof globalThis & Flags;
        w.__saved = [];
        w.__queued = 0;
        document.addEventListener("geoleaf:editor:feature-saved", (e) =>
            w.__saved.push((e as CustomEvent<Flags["__saved"][number]>).detail)
        );
        document.addEventListener("geoleaf:editor:feature-sync-queued", () => (w.__queued += 1));
    });
}

/** Fills the open form for LAYER and saves it. */
async function fillAndSave(page: Page, name: string): Promise<void> {
    await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 8000 });
    await page.locator(".gl-form-modal__layer select").selectOption(LAYER.id);
    const field = page.locator(`#gl-field-${TITLE}`);
    await expect(field).toBeVisible({ timeout: 5000 });
    await field.fill(name);
    await page.locator(".gl-form-modal__btn-save").click();
    await expect(page.locator(".gl-form-modal-panel")).toHaveCount(0, { timeout: 10_000 });
}

/**
 * Waits until the sync banner has taken its place and the map is still.
 *
 * 🛑 A POINT PROJECTED BEFORE THAT WAS STALE. In the map's flow, the banner shrank the map (720 to
 * 679 px) a moment after the capture was queued: the drawing slid by 20 px, and a click on the
 * position read just before fell beside the feature — 3 failures out of 12 on two cores.
 *
 * Since the banner lies OVER the map (`position: absolute`, decided 02/12/2026), the map keeps
 * its size and the drawing does not slide; what still moves is the banner's own arrival, which
 * publishes its height in `--gl-map-top-inset` for the surfaces anchored to the top. Waiting for
 * the map to shrink — the condition this helper held until then — never came true: three tests
 * stood 20 s on it and failed.
 */
async function awaitBannerSettled(page: Page): Promise<void> {
    await expect(page.locator(".gl-sync-banner")).toBeVisible({ timeout: WAIT_MS });
    await page.waitForFunction(
        () => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const host = document.querySelector(".gl-sync-banner")?.parentElement;
            const inset = host?.style.getPropertyValue("--gl-map-top-inset") ?? "";
            return inset !== "" && inset !== "0px" && !map.isMoving();
        },
        null,
        { timeout: WAIT_MS }
    );
}

/** Places a point at the map's centre through "add a point", then fills its form. */
async function placePoint(page: Page, name: string): Promise<void> {
    await page.evaluate(() => {
        const G = (window as Win<Api>).GeoLeaf;
        const c = G.Core.getMap().getNativeMap().getCenter();
        G.Editor.AddForm.openAddForm({ lat: c.lat, lng: c.lng });
    });
    await fillAndSave(page, name);
}

/** The store's features of LAYER named `name`, as `{ id, propId }`. */
function heldNamed(page: Page, name: string): Promise<Held[]> {
    return page.evaluate(
        ({ id, title, n }) =>
            (window as Win<Api>).GeoLeaf.Layers.getFeatures(id)
                .filter((f) => f.properties?.[title] === n)
                .map((f) => ({
                    id: f.id ?? null,
                    propId: f.properties?.["id"] ?? null,
                })),
        { id: LAYER.id, title: TITLE, n: name }
    );
}

/**
 * Where the feature of LAYER named `name` is drawn, in page coordinates.
 *
 * @throws In the page, when the layer holds no such feature.
 */
function pagePositionOf(page: Page, name: string): Promise<{ x: number; y: number }> {
    return page.evaluate(
        ({ id, title, n }) => {
            const G = (window as Win<Api>).GeoLeaf;
            const map = G.Core.getMap().getNativeMap();
            const f = G.Layers.getFeatures(id).find((x) => x.properties?.[title] === n);
            if (!f) throw new Error(`no feature named ${n} in ${id}`);
            const p = map.project(f.geometry.coordinates as [number, number]);
            const rect = map.getContainer().getBoundingClientRect();
            return { x: p.x + rect.left, y: p.y + rect.top };
        },
        { id: LAYER.id, title: TITLE, n: name }
    );
}

/** Waits until the drawing engine holds the copy of the feature `id`. */
async function awaitHandedToDrawing(page: Page, id: Held["id"]): Promise<void> {
    await page.waitForFunction(
        (featureId) => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const src = map.getSource("td-point") as DrawnSource | undefined;
            const data = src?.serialize?.().data ?? src?._data;
            // The copy the layer picker hands to the drawing engine carries the feature's id.
            return (data?.features ?? []).some((f) => f.properties?.["id"] === featureId);
        },
        id,
        { timeout: 10_000 }
    );
}

/** Waits until the drawing engine has laid its point layer on the map. */
async function awaitDrawingEngine(page: Page): Promise<void> {
    await page.waitForFunction(
        () => {
            const native = (
                window as EarlyWin<EarlyCoreMapApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            try {
                return !!native?.getLayer("td-point");
            } catch {
                return false;
            }
        },
        null,
        { timeout: WAIT_MS }
    );
}

/** Jumps to {@link DRAWN_ZOOM}, where the layer draws the feature. */
function jumpToDrawnZoom(page: Page): Promise<void> {
    return page.evaluate((zoom) => {
        (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ zoom });
    }, DRAWN_ZOOM);
}

/** Waits until the map is still. */
async function awaitStill(page: Page): Promise<void> {
    await page.waitForFunction(
        () => !(window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().isMoving(),
        null,
        { timeout: WAIT_MS }
    );
}

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

test("[editor] un point AJOUTÉ est dans sa couche, sous son identité, sans rechargement", async ({
    page,
    context,
}) => {
    const NAME = "E2E-68-ajout";
    await armLayer(context, 200);
    await boot(page);
    await loadEditor(page);

    await placePoint(page, NAME);
    await page.waitForFunction(
        () => (window as Window & typeof globalThis & Flags).__saved.length > 0,
        null,
        {
            timeout: WAIT_MS,
        }
    );

    const state = await page.evaluate(
        ({ id, n }) => {
            const w = window as Win<Api> & Flags;
            const L = w.GeoLeaf.Layers;
            const featureId = w.__saved[0]?.featureId ?? "";
            return {
                featureId,
                held: !!L.getFeatureById(id, featureId),
                found: L.search(n).some((m) => m.layerId === id && m.featureId === featureId),
            };
        },
        { id: LAYER.id, n: NAME }
    );
    // Before the fix: `featureId: ""`, held nowhere, found by nothing.
    expect(state.featureId, "la création n'a pas d'identité").toMatch(/^loc:/);
    expect(state.held, "la couche ne tient pas l'entité créée").toBe(true);
    expect(state.found, "la recherche ne trouve pas l'entité créée").toBe(true);
    expect(await heldNamed(page, NAME)).toHaveLength(1);
});

test("[editor] une forme TRACÉE passe à sa couche, et la déplacer atteint sa création", async ({
    page,
    context,
}) => {
    const NAME = "E2E-68-trace";
    // The server cannot be reached: the creation STAYS queued, and what the move does to it is
    // then readable.
    await armLayer(context, "unreachable");
    await boot(page);
    await loadEditor(page);
    await awaitSettledCamera(page);
    // ⚠️ Where the layer draws its features one by one: handed over, the feature is drawn by ITS
    // layer, and the boot view frames the whole profile.
    await jumpToDrawnZoom(page);
    await awaitStill(page);

    // Arm the point tool through the menu — the drawing engine is loaded by it (`09`).
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.toggleMenu());
    await page.locator('button.gl-editor-tool-btn[data-tool="point"]').click();
    await awaitDrawingEngine(page);
    await page.waitForTimeout(300); // the pending setMode() — see `09`

    const AT = { x: 260, y: 200 };
    await page.locator(".maplibregl-canvas").click({ position: AT });

    await fillAndSave(page, NAME);
    await page.waitForFunction(
        () => (window as Window & typeof globalThis & Flags).__queued > 0,
        null,
        {
            timeout: 30_000,
        }
    );

    // ⚠️ POLLED, not read once: the drawing engine repaints its source in a frame callback, after
    // the shape has left its store. Read once, the source still showed it on two runs of four
    // under two cores (`taskset -c 0,1`), while the handover had happened.
    await expect
        .poll(
            () =>
                page.evaluate(() => {
                    const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                    const src = native.getSource("td-point") as DrawnSource | undefined;
                    const data = src?.serialize?.().data ?? src?._data;
                    return (data?.features ?? []).length;
                }),
            { timeout: 5000, message: "la forme est restée dans la couche de dessin" }
        )
        .toBe(0);
    expect(await heldNamed(page, NAME)).toHaveLength(1);

    // Selected THROUGH ITS LAYER — where the layer draws it — then moved and committed: the
    // gestures of `44`, on the feature just created.
    await awaitBannerSettled(page);
    const where = await pagePositionOf(page, NAME);
    const [before] = await heldNamed(page, NAME);
    if (!before) throw new Error("la couche ne tient plus l'entité créée");
    const recordOf = async (): Promise<FeatureRecord | undefined> =>
        (await recordsOf(page, before.id))[0];
    const placed = (await recordOf())?.feature?.geometry?.coordinates;

    await page.locator('button.gl-editor-tool-btn[data-tool="select"]').click();
    await page.mouse.click(where.x, where.y);
    await awaitHandedToDrawing(page, before.id);
    await page.mouse.move(where.x, where.y);
    await page.mouse.down();
    await page.mouse.move(where.x + 40, where.y - 40, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.press("Enter");

    // The move reaches the QUEUED creation's record — before the fix a drawn shape's moves were
    // never persisted — and the client key is not stored as one of its attributes.
    await expect
        .poll(async () => JSON.stringify((await recordOf())?.feature?.geometry?.coordinates), {
            timeout: 10_000,
            message: "le déplacement n'a pas atteint la création en file",
        })
        .not.toBe(JSON.stringify(placed));
    const record = await recordOf();
    expect(record?.feature?.properties).toEqual({ [TITLE]: NAME });
    const outbox = await owedOf(page);
    expect(
        outbox.map((r) => r.kind),
        "la modification n'a pas rejoint la création"
    ).toEqual(["create"]);
});

test("[editor] au rechargement, une création en attente revient UNE fois, sous sa clé", async ({
    page,
    context,
}) => {
    const NAME = "E2E-68-rechargement";
    // The server refuses every write: the creation stays owed across the reload.
    await armLayer(context, 503);
    await boot(page);
    await loadEditor(page);

    await placePoint(page, NAME);
    await page.waitForFunction(
        () => (window as Window & typeof globalThis & Flags).__queued > 0,
        null,
        {
            timeout: 30_000,
        }
    );
    const [entry] = await owedOf(page);
    expect(entry?.localId, "la création n'est pas en file").toMatch(/^loc:/);

    await page.reload();
    await boot(page);

    // The restore runs on the boot's events; the capture is back once its layer holds it.
    await expect
        .poll(async () => (await heldNamed(page, NAME)).length, {
            timeout: WAIT_MS,
            message: "la création en attente n'est pas revenue au rechargement",
        })
        .toBeGreaterThan(0);
    // `app:ready` may come after the first pass: let every restore pass land before counting.
    await page.waitForTimeout(2000);

    // Before the fix: id-less, one copy per restore pass.
    expect(await heldNamed(page, NAME)).toEqual([{ id: entry?.localId, propId: entry?.localId }]);
});

test("[editor] une entité CRÉÉE puis supprimée quitte la file : rien ne part", async ({
    page,
    context,
}) => {
    const NAME = "E2E-68-suppression";
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    // The server cannot be reached: the creation STAYS queued, and the deletion must withdraw it.
    await armLayer(context, "unreachable");
    await boot(page);
    await loadEditor(page);
    await awaitSettledCamera(page);
    // At the same zoom as in the test above: the layer draws the feature.
    await jumpToDrawnZoom(page);
    await awaitStill(page);

    await placePoint(page, NAME);
    const [created] = await heldNamed(page, NAME);
    expect(created?.id, "la création n'a pas d'identité").toMatch(/^loc:/);
    if (!created) throw new Error("la couche ne tient pas l'entité créée");
    // 🛑 NOT WHILE ITS FIRST PUSH IS IN FLIGHT: only a `pending` or `failed` creation is withdrawn
    // by a deletion (`db/local-edit.ts`). Once failed, the next attempt is thirty seconds away.
    const owed = (): Promise<OutboxEntry[]> => owedOf(page);
    await expect
        .poll(async () => (await owed()).map((r) => `${r.kind}:${r.state}`), {
            timeout: 30_000,
            message: "la création n'a jamais échoué à partir",
        })
        .toEqual(["create:failed"]);

    // Selected THROUGH ITS LAYER, as in the test above, then deleted from the pill.
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.toggleMenu());
    await page.locator('button.gl-editor-tool-btn[data-tool="select"]').click();
    await awaitDrawingEngine(page);
    await awaitBannerSettled(page);
    const where = await pagePositionOf(page, NAME);
    await page.mouse.click(where.x, where.y);
    await awaitHandedToDrawing(page, created.id);
    await page.locator('button.gl-editor-action-btn[data-action="delete"]').click();
    const confirm = page.locator(".gl-form-modal-confirm .gl-form-modal__btn-delete");
    await expect(confirm, "la suppression ne demande pas de confirmation").toBeVisible({
        timeout: 5000,
    });
    await confirm.click();

    // Before the fix: the layer still held the creation, and the creation stayed owed.
    await expect
        .poll(async () => (await heldNamed(page, NAME)).length, {
            timeout: 10_000,
            message: "la couche tient encore l'entité supprimée",
        })
        .toBe(0);
    await expect
        .poll(async () => (await owed()).length, {
            timeout: 10_000,
            message: "la création supprimée est restée due",
        })
        .toBe(0);
    const held = await recordsOf(page, created.id);
    expect(held, "l'appareil tient encore la création supprimée").toEqual([]);
    expect(errors, "la suppression a levé une erreur").toEqual([]);
});

// 🛑 THE SAME CREATION, READ BACK FROM THE DEVICE. With the layer's device-first read ON, a reload
// displays the layer from the per-entity store — which holds the creation as the form submitted
// it, without an `id`. Traced on 17/09/2026 and never proven: under `promoteId: "id"` the map had
// no id to hand the picker, the picker resolved an empty one, and an empty one persists nothing.
// Closed by `presentRecordFeature` on the store's read; this test proves the whole chain — read
// back, selected, moved, and the move joined to the creation still owed.
test("[editor] lue depuis l'appareil au rechargement, une création en attente se sélectionne et se modifie", async ({
    page,
    context,
}) => {
    const NAME = "E2E-68-lecture-locale";
    await armLayer(context, "unreachable", { readOffline: true });
    await boot(page);
    await loadEditor(page);
    await awaitSettledCamera(page);
    await jumpToDrawnZoom(page);
    await placePoint(page, NAME);
    const [created] = await heldNamed(page, NAME);
    expect(created?.id, "la création n'a pas d'identité").toMatch(/^loc:/);
    if (!created) throw new Error("la couche ne tient pas l'entité créée");
    // 🛑 NOT WHILE ITS FIRST PUSH IS IN FLIGHT. A reload that cuts a push leaves the entry
    // `inFlight`, reclaimed only once stale; and an edit joins only a `pending` or `failed` entry
    // (`db/local-edit.ts`) — one made on an entry in flight stacks a second one. Measured under
    // the full suite's load: `["create", "update"]`, then `create:inFlight` for 30 s.
    const owed = async (): Promise<string[]> =>
        (await owedOf(page)).map((r) => `${r.kind}:${r.state}`);
    await expect
        .poll(owed, { timeout: 30_000, message: "la création n'a jamais échoué à partir" })
        .toEqual(["create:failed"]);

    await page.reload();
    await boot(page);
    // The layer is the device's now: the store holds the creation and nothing else.
    await expect
        .poll(async () => heldNamed(page, NAME), {
            timeout: WAIT_MS,
            message: "la couche relue depuis l'appareil ne porte pas la création sous sa clé",
        })
        .toEqual([{ id: created.id, propId: created.id }]);

    await loadEditor(page);
    await awaitSettledCamera(page);
    // ⚠️ CENTRED ON THE CAPTURE, and RE-ISSUED until it holds: measured, after this reload the
    // camera was moved again once settled, and the click below fell beside the capture.
    await expect
        .poll(
            () =>
                page.evaluate(
                    ({ id, title, n, zoom }) => {
                        const G = (window as Win<Api>).GeoLeaf;
                        const map = G.Core.getMap().getNativeMap();
                        if (map.isMoving()) return false;
                        if (map.getZoom() >= zoom - 0.1) return true;
                        const f = G.Layers.getFeatures(id).find((x) => x.properties?.[title] === n);
                        if (!f) throw new Error(`no feature named ${n} in ${id}`);
                        map.jumpTo({ center: f.geometry.coordinates as [number, number], zoom });
                        return false;
                    },
                    { id: LAYER.id, title: TITLE, n: NAME, zoom: DRAWN_ZOOM }
                ),
            { timeout: WAIT_MS, message: "la carte ne tient pas le cadrage sur la création" }
        )
        .toBe(true);
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.toggleMenu());
    await page.locator('button.gl-editor-tool-btn[data-tool="select"]').click();
    await awaitDrawingEngine(page);
    await awaitBannerSettled(page);
    const where = await pagePositionOf(page, NAME);
    await page.mouse.click(where.x, where.y);
    // The picker hands the drawing engine a copy carrying the feature's id — the step an id-less
    // feature could not pass.
    await awaitHandedToDrawing(page, created.id);
    const recordOf = async (): Promise<FeatureRecord | undefined> =>
        (await recordsOf(page, created.id))[0];
    const placed = (await recordOf())?.feature?.geometry?.coordinates;
    // Still failed, and not retried: its next attempt is thirty seconds away.
    expect(await owed(), "la création est repartie au rechargement").toEqual(["create:failed"]);
    await page.mouse.move(where.x, where.y);
    await page.mouse.down();
    await page.mouse.move(where.x + 40, where.y - 40, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.press("Enter");

    await expect
        .poll(async () => JSON.stringify((await recordOf())?.feature?.geometry?.coordinates), {
            timeout: 10_000,
            message: "le déplacement n'a pas atteint la création relue",
        })
        .not.toBe(JSON.stringify(placed));
    const outbox = await owedOf(page);
    expect(
        outbox.map((r) => r.kind),
        "la modification n'a pas rejoint la création"
    ).toEqual(["create"]);
});
