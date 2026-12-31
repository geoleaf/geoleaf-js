/**
 * 74 — A GALLERY'S PHOTOS FOLLOW THE SAME ROAD AS A SINGLE PHOTO
 *
 * 🛑 THE DEFECT THIS SPEC EXISTS FOR. The single-photo field keeps a capture under a short token
 * (`gl-img:<id>`), stores the file with its return address, and writes the server's URL back onto
 * the entity once the upload has happened (`e2e/39`, `e2e/53`). The GALLERY field was left out of
 * that road, on three counts — each read red here on the bundle shipped before the fix:
 *
 *   1. with an upload endpoint, its photos were stored WITHOUT the field they belong to. The
 *      upload happened, the URL came back, and nothing wrote it onto the entity: the tokens left
 *      for the server as they were, and the stored files were purged as delivered;
 *   2. a token in a gallery had no preview — an empty thumbnail;
 *   3. with NO endpoint — what `deploy-full` ships — the gallery wrote a `blob:` object URL into
 *      the attribute, a value that dies with the document.
 *
 * 🛑 AND A FOURTH, IN THE SESSION THAT DELIVERED THE PHOTOS. The upload's URL was written onto
 * the entity the device stores, and the copy the LAYER holds kept its tokens. Moving the point
 * sends that copy's attributes back: with one photo delivered and another still waiting, the
 * list left whole, and the URL was replaced — on the device and on the server — by a token whose
 * file had been purged. Read red on the bundle built before the fix; a reload hid it, since the
 * layer is then read back from the device.
 *
 * ⚠️ THE ENDPOINTS ARE INJECTED, in the bundle, never in `profiles/` (see `e2e/53`): `deploy-full`
 * ships the proof layer with no upload endpoint and its write target disabled.
 *
 * ⚠️ A ROUTE ANSWERS EVEN OFF-NETWORK: the write route refuses while the test holds the cut, as a
 * real network would. `context.route`, so a request the Service Worker issues is seen too.
 *
 * ⚠️ THE ORDER OF THE URLS IS NOT ASSERTED HERE. The waiting photos are uploaded in the order
 * of their store keys, which are random: which file gets which URL is not this spec's to say. A
 * token being replaced IN PLACE is pinned by the unit suite of the image store.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armShape, loadEditor } from "./helpers/editor.js";
import { readStore, GEOLEAF_DB } from "./helpers/idb.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    editedFields,
    layerConfigPath,
    layerWith,
    propertyName,
    rewriteBundle,
    themeShowing,
    titleProperty,
    type LayerConfig,
    type LayerField,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** A one-pixel PNG, so the field's MIME whitelist and size guard both accept it. */
const PNG_1PX = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
);
const PHOTOS = ["galerie-a.png", "galerie-b.png"].map((name) => ({
    name,
    mimeType: "image/png",
    buffer: PNG_1PX,
}));

/** Where the drain is told to write. Fulfilled here, so every request is readable. */
const ENDPOINT = "https://backend.test/rows";
/** What the upload endpoint answers, by call: the address each file landed at. */
const uploadedUrl = (n: number): string => `https://backend.test/uploads/galerie-74-${n}.png`;
const TITLE = "E2E 74";

/** The gallery field the form captures on a layer, if it has one. */
function galleryFieldOf(layer: LayerConfig): LayerField | undefined {
    return editedFields(layer).find((f) => f.widget === "gallery");
}

/** The proof layer: editable points, whose form captures a title and a gallery of photos. */
const LAYER = layerWith(
    {
        geometry: "point",
        editable: true,
        titled: true,
        where: (layer) => galleryFieldOf(layer) !== undefined,
    },
    "une couche de points modifiable dont le formulaire saisit une galerie de photos"
);
/** The property the form's title lands in. */
const TITLE_FIELD = titleProperty(LAYER);
/** The property the gallery's addresses land in. */
const GALLERY_FIELD = ((): string => {
    const field = galleryFieldOf(LAYER);
    if (!field) throw new Error(`\`${LAYER.id}\` ne déclare plus de galerie saisie`);
    return propertyName(field);
})();

/** What this spec calls on the page. */
type Api = CoreMapApi & LayersApi;

/** The flag this spec lays on `window`. */
type FlagWindow = Window & typeof globalThis & { __edQueued?: boolean };

/** The body of a write, as the fake server received it. */
type WriteBody = Record<string, unknown>;

/** A write the fake server received. */
interface Written {
    method: string;
    url?: string;
    body: WriteBody | null;
}

/** A record of the per-entity store, reduced to what this spec reads. */
interface FeatureRecord {
    layerId: string;
    feature?: { properties?: Record<string, unknown> };
}

/** A record of the image store, reduced to what this spec reads. */
interface ImageRecord {
    endpoint?: unknown;
    fieldPath?: unknown;
}

/** The captured entity as its layer holds it. */
interface Held {
    id: string;
    gallery: unknown;
    at: [number, number];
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

/** A value read as a list: itself when it is one, an empty list otherwise. */
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * Gives the proof layer a write target and, on request, an upload endpoint on its gallery.
 *
 * ⚠️ `displayed` starts the page on a theme that shows the layer. The default theme of the
 * profile does not: a capture is then written and queued, but handed to no layer — nothing to
 * select back.
 *
 * @returns A live witness: `served` rises at each rewritten bundle.
 */
function armLayer(
    context: BrowserContext,
    { uploadEndpoint, displayed = false }: { uploadEndpoint: boolean; displayed?: boolean }
): Promise<{ served: number }> {
    // On the CONTEXT: the service worker fetches the bundle too.
    return rewriteBundle(context, (bundle) => {
        const cfg = bundleLayer(bundle, LAYER);
        const gallery = (cfg.attributes?.fields ?? []).find(
            (f) => f.field === `properties.${GALLERY_FIELD}` && f.edit !== undefined
        );
        if (!gallery) throw new Error(`le bundle ne porte plus le champ \`${GALLERY_FIELD}\``);
        if (uploadEndpoint) {
            gallery.options = { ...(gallery.options ?? {}), uploadEndpoint: "/api/upload" };
        }
        cfg.write = { ...cfg.write, enabled: true, endpoint: ENDPOINT };
        if (displayed) bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
    });
}

/** Opens the capture form on a new point of the proof layer, title filled. */
async function openCaptureForm(page: Page): Promise<void> {
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    await loadEditor(page);
    await armShape(page, "point");

    await page.locator(".maplibregl-canvas").click({ position: { x: 250, y: 180 } });
    await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 10000 });
    await page.locator(".gl-form-modal__layer select").selectOption(LAYER.id);
    await expect(page.locator(`#gl-field-${TITLE_FIELD}`)).toBeVisible({ timeout: 8000 });
    await page.locator(`#gl-field-${TITLE_FIELD}`).fill(TITLE);
}

/**
 * Attaches the photos to the gallery field and waits for one thumbnail each.
 *
 * ⚠️ The field id is the LEAF of the gallery's property, as for the single photo — see spec 39.
 */
async function attachToGallery(page: Page): Promise<void> {
    await page.locator(`#gl-field-${GALLERY_FIELD}-file`).setInputFiles(PHOTOS);
    await expect(page.locator(".gl-form-gallery__item")).toHaveCount(PHOTOS.length, {
        timeout: 15000,
    });
}

/** Saves the form and waits for the capture to be queued. */
async function saveAndWaitQueued(page: Page): Promise<void> {
    await page.evaluate(() => {
        (window as FlagWindow).__edQueued = false;
        document.addEventListener("geoleaf:editor:feature-sync-queued", () => {
            (window as FlagWindow).__edQueued = true;
        });
    });
    await page.locator(".gl-form-modal__btn-save").click();
    await page.waitForFunction(() => (window as FlagWindow).__edQueued === true, null, {
        timeout: 30000,
    });
}

/**
 * The gallery attribute of the captured entity, as the device holds it, or `null`.
 *
 * ⚠️ Found by its TITLE: once the layer is displayed, the capture is not the only entity a
 * device may hold for it.
 */
async function galleryOnDevice(page: Page): Promise<unknown[] | null> {
    const features = await readStore<FeatureRecord>(page, { db: GEOLEAF_DB, store: "features" });
    const record = features.find(
        (f) => f.layerId === LAYER.id && f.feature?.properties?.[TITLE_FIELD] === TITLE
    );
    const gallery = record?.feature?.properties?.[GALLERY_FIELD];
    return Array.isArray(gallery) ? gallery : null;
}

/**
 * A gallery reduced to what this spec compares: a URL as it is, a token as `"jeton"`, sorted —
 * which photo got which store key is random (see the header).
 */
const shapeOf = (list: unknown): string[] =>
    listOf(list)
        .map((value) => (String(value).startsWith("gl-img:") ? "jeton" : String(value)))
        .sort();

/** The captured entity as its LAYER holds it — what a geometry edit is built from — or `null`. */
function captureInLayer(page: Page): Promise<Held | null> {
    return page.evaluate(
        ({ id, titleField, galleryField, title }) => {
            const G = (window as Win<Api>).GeoLeaf;
            const held = G.Layers.getFeatures(id).find((f) => f.properties?.[titleField] === title);
            if (!held) return null;
            return {
                id: String(held.id ?? held.properties?.["id"]),
                gallery: held.properties?.[galleryField],
                at: held.geometry.coordinates as [number, number],
            };
        },
        { id: LAYER.id, titleField: TITLE_FIELD, galleryField: GALLERY_FIELD, title: TITLE }
    );
}

/** Selects the capture THROUGH ITS LAYER, drags it and commits — the gestures of `68`. */
async function moveCapture(page: Page, held: Held): Promise<void> {
    const where = await selectCapture(page, held);
    await dragAndCommit(page, where);
}

/**
 * Selects the capture through its layer: the drawing engine now holds a COPY of it.
 *
 * @returns where the capture is, in page pixels.
 */
async function selectCapture(page: Page, held: Held): Promise<{ x: number; y: number }> {
    // Within the layer's zoom range, and away from the layer's other points.
    await page.evaluate(
        (at) =>
            (window as Win<Api>).GeoLeaf.Core.getMap()
                .getNativeMap()
                .jumpTo({ center: at, zoom: 13 }),
        held.at
    );
    await page.waitForFunction(
        () => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            return !map.isMoving() && map.loaded();
        },
        null,
        { timeout: 20000 }
    );
    const where = await page.evaluate((at) => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const p = map.project(at);
        const rect = map.getContainer().getBoundingClientRect();
        return { x: p.x + rect.left, y: p.y + rect.top };
    }, held.at);

    await armShape(page, "select");
    await page.mouse.click(where.x, where.y);
    // The copy the layer picker hands to the drawing engine carries the feature's id.
    await page.waitForFunction(
        (id) => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const src = map.getSource("td-point") as DrawnSource | undefined;
            const data = src?.serialize?.().data ?? src?._data;
            return (data?.features ?? []).some((f) => f.properties?.["id"] === id);
        },
        held.id,
        { timeout: 10000 }
    );
    return where;
}

/** Drags the selected capture and commits the move. */
async function dragAndCommit(page: Page, where: { x: number; y: number }): Promise<void> {
    await page.mouse.move(where.x, where.y);
    await page.mouse.down();
    await page.mouse.move(where.x + 40, where.y - 40, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.press("Enter");
}

test("[editor] les photos d'une galerie envoyées après coup arrivent à leur entité, par leur URL", async ({
    page,
    context,
}) => {
    // An off-network capture, the return of the network, two uploads and a drain.
    test.setTimeout(150_000);
    const written: Written[] = [];
    let uploads = 0;
    // Whether the TEST holds the network cut — a route answers regardless.
    let offline = false;
    // How many writes the route refused while it did.
    let refused = 0;
    await armLayer(context, { uploadEndpoint: true });
    await context.route("**/api/upload**", async (route) => {
        uploads += 1;
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ url: uploadedUrl(uploads) }),
        });
    });
    await context.route(`${ENDPOINT}**`, async (route) => {
        if (offline) {
            refused += 1;
            await route.abort("internetdisconnected");
            return;
        }
        const request = route.request();
        const raw = request.postData();
        written.push({
            method: request.method(),
            url: request.url(),
            body: raw ? (JSON.parse(raw) as WriteBody) : null,
        });
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([{ id: 7401, updated_at: "2026-10-03T12:00:00+00:00" }]),
        });
    });

    await openCaptureForm(page);
    // 🛑 OFFLINE BEFORE THE PHOTOS: the upload strategy reads `navigator.onLine` and only then
    // decides to keep the files for later.
    await context.setOffline(true);
    offline = true;
    await attachToGallery(page);
    await saveAndWaitQueued(page);

    // The scenario, before the network comes back: two tokens on the entity, two files waiting.
    const waiting = await galleryOnDevice(page);
    expect(waiting, "la galerie n'a pas été enregistrée avec l'entité").toHaveLength(2);
    for (const value of waiting ?? []) expect(String(value)).toMatch(/^gl-img:/);
    expect(uploads, "une photo est partie pendant la coupure").toBe(0);

    // 🛑 THE CUT IS HELD UNTIL THE SAVE'S OWN ATTEMPT HAS BEEN REFUSED. A save asks for a drain
    // at once, network or not, and that create is on its way to the route above — which answers
    // even off-network. Released a few milliseconds early, the flag let it THROUGH: the create
    // "reached the server" during the cut, with its two tokens, and the spec read red on a
    // corrected bundle. Measured: one run in two.
    await expect
        .poll(() => refused, {
            timeout: 15000,
            message: "la création n'a pas été tentée, puis refusée, pendant la coupure",
        })
        .toBeGreaterThan(0);

    offline = false;
    await context.setOffline(false);

    // --- the witness: both uploads happened ----------------------------------------------------
    // Without it, what follows would be read before there is anything to reconcile.
    await expect
        .poll(() => uploads, {
            timeout: 60000,
            intervals: [500],
            message: "les photos de la galerie n'ont pas été envoyées au retour du réseau",
        })
        .toBe(2);

    // --- the subject, on the device -------------------------------------------------------------
    // 🛑 THE HEADLINE. Read red on the bundle shipped before the fix: the files had left and
    // their records were purged, and the entity still held the two tokens — designating nothing.
    const expected = [uploadedUrl(1), uploadedUrl(2)];
    await expect
        .poll(async () => [...((await galleryOnDevice(page)) ?? [])].sort(), {
            timeout: 15000,
            intervals: [300],
            message: "l'appareil garde des jetons dont les fichiers sont partis",
        })
        .toEqual(expected);

    // --- the subject, on the wire ---------------------------------------------------------------
    // ⚠️ The create failed once while the network was cut, so it waits for its retry delay —
    // unless an edit coalesces into it, which re-arms it: that is what the reconciliation does,
    // and why the create leaves at once. Measured before the fix: it left a minute later, with
    // its two tokens.
    await expect
        .poll(() => written.some((w) => w.method === "POST"), {
            timeout: 30000,
            intervals: [500],
            message: "la création n'est pas partie avec la réconciliation",
        })
        .toBe(true);
    for (const write of written) {
        expect(
            JSON.stringify(write.body?.[GALLERY_FIELD] ?? null),
            `un jeton est parti sur le fil (${write.method})`
        ).not.toContain("gl-img:");
    }
    const create = written.find((w) => w.method === "POST");
    expect(
        [...listOf(create?.body?.[GALLERY_FIELD])].sort(),
        "la création ne porte pas les URL"
    ).toEqual(expected);
    expect(create?.body?.[TITLE_FIELD]).toBe(TITLE);
});

// 🛑 THE NETWORK COMES BACK WHILE THE FORM IS STILL OPEN. Measured on 04/10/2026: the return of
// the network orders a pass of the pending uploads, queue empty or not. The two photos of a
// form not yet saved belong to no entity: they were uploaded, found nothing to reconcile, were
// marked delivered and purged. The user then saved — and the entity was written with two tokens
// designating nothing, which the create carried to the server. The files had arrived; their
// addresses were lost. A photo no entity owns now waits for its form: the save binds it, and
// the drain the save asks for sends it.
test("[editor] le réseau revient PENDANT que le formulaire est ouvert : les photos arrivent par leur URL", async ({
    page,
    context,
}) => {
    test.setTimeout(150_000);
    const written: Written[] = [];
    let uploads = 0;
    await armLayer(context, { uploadEndpoint: true });
    await context.route("**/api/upload**", async (route) => {
        uploads += 1;
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ url: uploadedUrl(uploads) }),
        });
    });
    await context.route(`${ENDPOINT}**`, async (route) => {
        const request = route.request();
        const raw = request.postData();
        written.push({
            method: request.method(),
            body: raw ? (JSON.parse(raw) as WriteBody) : null,
        });
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([{ id: 7402, updated_at: "2026-10-06T12:00:00+00:00" }]),
        });
    });

    await openCaptureForm(page);
    // Offline BEFORE the photos, so that they are kept for later — see the first test.
    await context.setOffline(true);
    await attachToGallery(page);

    // The network is back, the form is still open. The pass it orders is immediate; five
    // seconds leave it every chance to take the photos away before the save.
    await context.setOffline(false);
    await page.waitForTimeout(5000);
    await expect(page.locator(".gl-form-modal-panel")).toBeVisible();

    await saveAndWaitQueued(page);

    // --- the witness: both files reached the server --------------------------------------------
    await expect
        .poll(() => uploads, {
            timeout: 60000,
            intervals: [500],
            message: "les photos de la galerie n'ont pas été envoyées",
        })
        .toBe(2);

    // --- the subject, on the device and on the wire --------------------------------------------
    const expected = [uploadedUrl(1), uploadedUrl(2)];
    await expect
        .poll(async () => [...((await galleryOnDevice(page)) ?? [])].sort(), {
            timeout: 30000,
            intervals: [300],
            message: "l'entité garde des jetons dont les fichiers sont partis",
        })
        .toEqual(expected);
    await expect
        .poll(() => written.some((w) => w.method === "POST"), {
            timeout: 90000,
            intervals: [500],
            message: "la création n'est pas partie",
        })
        .toBe(true);
    for (const write of written) {
        expect(
            JSON.stringify(write.body?.[GALLERY_FIELD] ?? null),
            `un jeton est parti sur le fil (${write.method})`
        ).not.toContain("gl-img:");
    }
});

test("[editor] déplacer un point dont une photo est livrée et l'autre en attente garde l'URL livrée", async ({
    page,
    context,
}) => {
    // An off-network capture, the return of the network, one upload refused, then a move.
    test.setTimeout(180_000);
    const written: Written[] = [];
    let uploads = 0;
    let offline = false;
    let refused = 0;
    await armLayer(context, { uploadEndpoint: true, displayed: true });
    // The first photo lands, every later attempt is refused: one delivered, one still waiting.
    await context.route("**/api/upload**", async (route) => {
        uploads += 1;
        if (uploads > 1) {
            await route.fulfill({ status: 500, body: "" });
            return;
        }
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ url: uploadedUrl(1) }),
        });
    });
    await context.route(`${ENDPOINT}**`, async (route) => {
        if (offline) {
            refused += 1;
            await route.abort("internetdisconnected");
            return;
        }
        const request = route.request();
        const raw = request.postData();
        written.push({
            method: request.method(),
            body: raw ? (JSON.parse(raw) as WriteBody) : null,
        });
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([{ id: 7402, updated_at: "2026-10-04T12:00:00+00:00" }]),
        });
    });

    await openCaptureForm(page);
    await context.setOffline(true);
    offline = true;
    await attachToGallery(page);
    await saveAndWaitQueued(page);
    // The cut is held until the save's own attempt has been refused — see the first test.
    await expect
        .poll(() => refused, {
            timeout: 15000,
            message: "la création n'a pas été tentée, puis refusée, pendant la coupure",
        })
        .toBeGreaterThan(0);
    offline = false;
    await context.setOffline(false);

    // --- the scenario: one URL and one token on the device, and the create gone ----------------
    const expected = [uploadedUrl(1), "jeton"];
    await expect
        .poll(async () => shapeOf(await galleryOnDevice(page)), {
            timeout: 60000,
            intervals: [500],
            message: "le scénario n'est pas réuni : une photo livrée, l'autre en attente",
        })
        .toEqual(expected);
    await expect
        .poll(() => written.some((w) => w.method === "POST"), {
            timeout: 30000,
            intervals: [500],
            message: "la création n'est pas partie",
        })
        .toBe(true);

    // --- the cause: the copy the layer holds ----------------------------------------------------
    const held = await captureInLayer(page);
    expect(held, "la couche ne tient pas l'entité créée").not.toBeNull();
    // Soft: the headline below is the loss itself, and must be read even when this one fails.
    expect
        .soft(shapeOf(held?.gallery), "la copie de la couche garde le jeton d'une photo livrée")
        .toEqual(expected);

    // --- the subject: a move, built from that copy ----------------------------------------------
    const before = written.length;
    if (!held) throw new Error("la couche ne tient pas l'entité créée");
    await moveCapture(page, held);
    await expect
        .poll(() => written.length, {
            timeout: 30000,
            intervals: [500],
            message: "le déplacement n'est pas parti",
        })
        .toBeGreaterThan(before);

    // 🛑 THE HEADLINE. Read red on the bundle built before the fix: the move carried the two
    // tokens back, and the URL of the delivered photo was gone from the server and the device.
    expect(
        shapeOf(written.at(-1)?.body?.[GALLERY_FIELD]),
        "le déplacement a renvoyé au serveur le jeton d'une photo livrée"
    ).toEqual(expected);
    expect(
        shapeOf(await galleryOnDevice(page)),
        "l'appareil a perdu l'URL de la photo livrée"
    ).toEqual(expected);
});

// 🛑 THE SAME MOVE, THE ENTITY SELECTED BEFORE ITS PHOTO LANDS. The drawing engine works on a
// copy taken when the entity is selected. A photo delivered during that selection updates the
// stored entity and the layer's copy — not the engine's: validated afterwards, the move was
// built from the attributes as they were at the selection, and sent the delivered photo's
// token back. Measured on 06/10/2026 on the bundle built before the fix: the create left with
// two tokens, the URL gone from the device and from the wire.
//
// ⚠️ THE WRITE SERVER STAYS DOWN WHILE THE PHOTO LANDS, and that is what makes the case: a push
// of the selected entity ends its selection — measured too, the engine's copy was gone once the
// create was acknowledged — so the defect needs the upload to succeed where the write does not.
// Two servers, one of them unreachable: an ordinary afternoon.
//
// A move changes a geometry; its attributes are now read from the layer when it is validated.
test("[editor] une photo livrée PENDANT la sélection : le déplacement garde son URL", async ({
    page,
    context,
}) => {
    test.setTimeout(300_000);
    const written: Written[] = [];
    let uploads = 0;
    // Whether the WRITE server is unreachable — the upload server never is, once released.
    let writeDown = true;
    let refused = 0;
    // The uploads are HELD until the entity is selected: that is the scenario.
    let releaseUploads: () => void = () => {};
    const uploadsHeld = new Promise<void>((resolve) => {
        releaseUploads = () => resolve();
    });
    await armLayer(context, { uploadEndpoint: true, displayed: true });
    await context.route("**/api/upload**", async (route) => {
        uploads += 1;
        const n = uploads;
        await uploadsHeld;
        if (n > 1) {
            await route.fulfill({ status: 500, body: "" });
            return;
        }
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ url: uploadedUrl(1) }),
        });
    });
    await context.route(`${ENDPOINT}**`, async (route) => {
        if (writeDown) {
            refused += 1;
            await route.abort("internetdisconnected");
            return;
        }
        const request = route.request();
        const raw = request.postData();
        written.push({
            method: request.method(),
            body: raw ? (JSON.parse(raw) as WriteBody) : null,
        });
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([{ id: 7403, updated_at: "2026-10-06T12:00:00+00:00" }]),
        });
    });

    await openCaptureForm(page);
    await context.setOffline(true);
    await attachToGallery(page);
    await saveAndWaitQueued(page);
    await expect
        .poll(() => refused, {
            timeout: 15000,
            message: "la création n'a pas été tentée, puis refusée, pendant la coupure",
        })
        .toBeGreaterThan(0);
    // The device is back on the network; the write server is not.
    await context.setOffline(false);

    // --- the entity is selected while BOTH its photos are still tokens -------------------------
    const held = await captureInLayer(page);
    expect(held, "la couche ne tient pas l'entité créée").not.toBeNull();
    expect(shapeOf(held?.gallery), "le scénario veut deux jetons à la sélection").toEqual([
        "jeton",
        "jeton",
    ]);
    if (!held) throw new Error("la couche ne tient pas l'entité créée");
    const where = await selectCapture(page, held);

    // --- then one photo lands, the other is refused --------------------------------------------
    releaseUploads();
    const expected = [uploadedUrl(1), "jeton"];
    await expect
        .poll(async () => shapeOf(await galleryOnDevice(page)), {
            timeout: 60000,
            intervals: [500],
            message: "le scénario n'est pas réuni : une photo livrée pendant la sélection",
        })
        .toEqual(expected);

    // --- the subject: the move, validated after the delivery -----------------------------------
    await dragAndCommit(page, where);
    // The move is an edit of an entity not yet pushed: it joins its create in the queue.
    await expect
        .poll(async () => (await captureInLayer(page))?.at?.[0], {
            timeout: 15000,
            message: "le déplacement n'a pas été validé",
        })
        .not.toBe(held.at[0]);
    // 🛑 THE HEADLINE, on the device: read red before the fix — two tokens again.
    expect(
        shapeOf(await galleryOnDevice(page)),
        "le déplacement a rendu à l'entité le jeton d'une photo livrée"
    ).toEqual(expected);

    // --- and on the wire, once the write server answers ----------------------------------------
    // A create refused is deferred: about a minute, measured.
    writeDown = false;
    await expect
        .poll(() => written.some((w) => w.method === "POST"), {
            timeout: 150000,
            intervals: [1000],
            message: "la création n'est pas partie",
        })
        .toBe(true);
    expect(
        shapeOf(written.find((w) => w.method === "POST")?.body?.[GALLERY_FIELD]),
        "la création a porté au serveur le jeton d'une photo livrée"
    ).toEqual(expected);
});

test("[editor] une photo de galerie en attente d'envoi a un aperçu", async ({ page, context }) => {
    await armLayer(context, { uploadEndpoint: true });
    await openCaptureForm(page);
    await context.setOffline(true);
    await attachToGallery(page);

    // What the user sees: a thumbnail that DISPLAYS. A token is not an address the browser can
    // load, so an unresolved one leaves an image with nothing in it.
    await expect
        .poll(
            () =>
                page
                    .locator("img.gl-form-gallery__thumb")
                    .evaluateAll((imgs) =>
                        imgs.map((img) => (img as HTMLImageElement).naturalWidth > 0)
                    ),
            { timeout: 15000, message: "les vignettes de la galerie sont vides" }
        )
        .toEqual([true, true]);
});

test("[editor] la configuration LIVRÉE — sans endpoint — garde les photos d'une galerie", async ({
    page,
    context,
    request,
}) => {
    // Same declared precondition as spec 39: under a build made with GEOLEAF_BACKEND_BASE_URL
    // the upload endpoint is re-hosted, not stripped, and this case's subject does not exist.
    const served = await request.get(`${baseURL("full")}${layerConfigPath(LAYER)}`, {
        timeout: 8000,
    });
    const declared = served.ok()
        ? (((await served.json()) as LayerConfig).attributes?.fields ?? []).some(
              (f) => f.options?.["uploadEndpoint"]
          )
        : false;
    test.skip(
        declared,
        "la variante servie a été bâtie avec GEOLEAF_BACKEND_BASE_URL : son `uploadEndpoint` " +
            "est RÉ-HÉBERGÉ, pas retiré, donc le sujet de ce cas — la configuration livrée SANS " +
            "endpoint — n'existe pas sur cet artefact. Reconstruire avec `npm run build:deploy` nu."
    );

    // No `armLayer` here: the subject IS what the deploy ships.
    await openCaptureForm(page);
    await context.setOffline(true);
    await attachToGallery(page);
    await saveAndWaitQueued(page);

    const gallery = await galleryOnDevice(page);
    expect(gallery, "la galerie n'a pas été enregistrée avec l'entité").toHaveLength(2);
    for (const value of gallery ?? []) {
        // 🛑 The defect in its exact form: an object URL, dead the moment the document goes.
        expect(String(value)).not.toMatch(/^blob:/);
        expect(String(value)).toMatch(/^gl-img:/);
    }

    const images = await readStore<ImageRecord>(page, { db: GEOLEAF_DB, store: "local_images" });
    expect(images, "les photos n'ont pas été gardées").toHaveLength(2);
    for (const img of images) {
        // `null`, NOT missing — see spec 39: "no endpoint declared" and "endpoint lost" are two
        // states the retry must keep telling apart.
        expect(img.endpoint).toBeNull();
        expect(img.fieldPath).toBe(GALLERY_FIELD);
    }
});

// A gallery entry may be an object carrying the credit of its photo. A geometry edit sends back
// the attributes the layer holds: a list rebuilt from addresses would lose the author.
test("[editor] déplacer un point garde le crédit de ses photos, sur l'appareil et sur le fil", async ({
    page,
    context,
}) => {
    test.setTimeout(120_000);
    const written: Written[] = [];
    await armLayer(context, { uploadEndpoint: true, displayed: true });
    await context.route(`${ENDPOINT}**`, async (route) => {
        const request = route.request();
        const raw = request.postData();
        written.push({
            method: request.method(),
            body: raw ? (JSON.parse(raw) as WriteBody) : null,
        });
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([{ id: 7403, updated_at: "2026-12-30T12:00:00+00:00" }]),
        });
    });

    await openCaptureForm(page);
    await saveAndWaitQueued(page);
    await expect
        .poll(() => written.some((w) => w.method === "POST"), {
            timeout: 30000,
            message: "la création n'est pas partie",
        })
        .toBe(true);

    // The layer's data as a source would give it: one credited photo, one bare address.
    const credited = [
        { src: uploadedUrl(1), credit: "A. Martin, CC BY 4.0", page: "https://backend.test/p1" },
        uploadedUrl(2),
    ];
    await page.evaluate(
        ({ id, titleField, galleryField, title, gallery }) => {
            const G = (window as Win<Api>).GeoLeaf;
            const held = G.Layers.getFeatures(id).find((f) => f.properties?.[titleField] === title);
            if (held?.properties) held.properties[galleryField] = gallery;
        },
        {
            id: LAYER.id,
            titleField: TITLE_FIELD,
            galleryField: GALLERY_FIELD,
            title: TITLE,
            gallery: credited,
        }
    );
    const held = await captureInLayer(page);
    expect(held?.gallery, "la couche ne tient pas la galerie créditée").toEqual(credited);
    if (!held) throw new Error("la couche ne tient pas l'entité créée");

    const before = written.length;
    await moveCapture(page, held);
    await expect
        .poll(() => written.length, { timeout: 30000, message: "le déplacement n'est pas parti" })
        .toBeGreaterThan(before);
    expect(written.at(-1)?.body?.[GALLERY_FIELD], "un crédit s'est perdu en route").toEqual(
        credited
    );
    expect(await galleryOnDevice(page), "l'appareil a perdu un crédit").toEqual(credited);
});
