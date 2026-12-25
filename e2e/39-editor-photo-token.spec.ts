/**
 * 39 — AN OFF-NETWORK PHOTO DOES NOT TRAVEL AS BASE64 INSIDE THE FEATURE
 *
 * 🛑 THE DEFECT THIS SPEC EXISTS FOR. Off-network, the image field wrote the photo's
 * `data:image/...;base64,…` straight into the feature's attribute. That string then travelled
 * to the server INSIDE the create — a multi-megabyte value in a text column — while the real
 * upload's URL, obtained later, was thrown away. The attribute now holds a short, stable
 * token; the file itself waits in `local_images` with its return address.
 *
 * ⚠️ WHY THIS CANNOT BE A UNIT TEST. The chain crosses three packages and two stores: the
 * field component (`@geoleaf/field-renderer`), the plugin's upload strategy, the core's
 * IndexedDB, and the outbox. What the unit suites prove is each link; what only a browser
 * proves is that the bytes which LAND carry no base64 — and the store is where that shows.
 *
 * ⚠️ The assertion is on the OUTBOX and the `features` store, never on an event. That is the
 * lesson `e2e/helpers/idb.ts` was written for: an event fires just as happily when the
 * payload it carries is wrong.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readStore, GEOLEAF_DB } from "./helpers/idb.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { EarlyCoreMapApi, EarlyWin, PluginsApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    editedFields,
    layerConfigPath,
    layerWith,
    propertyName,
    rewriteBundle,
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

/** The single-image field the form captures on a layer, if it has one. */
function photoFieldOf(layer: LayerConfig): LayerField | undefined {
    return editedFields(layer).find((f) => f.widget === "image");
}

/** The proof layer: editable points, whose form captures a title and one photo. */
const LAYER = layerWith(
    {
        geometry: "point",
        editable: true,
        titled: true,
        where: (layer) => photoFieldOf(layer) !== undefined,
    },
    "une couche de points modifiable dont le formulaire saisit une photo"
);
/** The property the form's title lands in. */
const TITLE_FIELD = titleProperty(LAYER);
/** The property the photo lands in — the LEAF key, see the capture gesture below. */
const PHOTO_FIELD = ((): string => {
    const field = photoFieldOf(LAYER);
    if (!field) throw new Error(`\`${LAYER.id}\` ne déclare plus de champ photo saisi`);
    return propertyName(field);
})();

/** What this spec calls on the page. */
interface Api extends PluginsApi {
    Editor: { toggleMenu(): void };
}

/** The namespace before the boot: every member may be missing. */
interface EarlyApi extends EarlyCoreMapApi {
    Editor?: unknown;
}

/** The flag this spec lays on `window`. */
type FlagWindow = Window & typeof globalThis & { __edQueued?: boolean };

/** A record of the per-entity store, reduced to what this spec reads. */
interface FeatureRecord {
    layerId: string;
    feature: { properties?: Record<string, unknown> };
}

/** A record of the waiting photos, reduced to what this spec reads. */
interface ImageRecord {
    endpoint: string | null;
    fieldPath: string;
    layerId: string;
    localId: unknown;
    uploaded: number;
}

/**
 * Gives the photo field an upload endpoint.
 *
 * 🛑 THE DELIVERED PROFILE HAS NONE, and that is not an oversight of this test: `build-deploy`
 * strips the dev backend's bindings from every deliverable (`lib/dev-backend.cjs`, gated
 * `DNS-05`), `uploadEndpoint` included. So `deploy-full` ships a photo field that is
 * display-only — a real case, covered by the unit suites. The scenario the audit describes is
 * the OTHER one: a field that has somewhere to send the file, off-network. It is injected
 * here, into the bundle, rather than by editing `profiles/` — a shop window is not a fixture.
 *
 * ⚠️ The intercept is on `profile-bundle.json`: the deploy INLINES every layer config at build
 * time, so the layer's own configuration file is never fetched at runtime.
 *
 * @returns A live witness: `served` rises at each rewritten bundle.
 */
function armUploadEndpoint(page: Page): Promise<{ served: number }> {
    return rewriteBundle(page, (bundle) => {
        const fields = bundleLayer(bundle, LAYER).attributes?.fields ?? [];
        const photo = fields.find(
            (f) => f.field === `properties.${PHOTO_FIELD}` && f.edit !== undefined
        );
        if (!photo) throw new Error(`le bundle ne porte plus le champ \`${PHOTO_FIELD}\``);
        photo.options = { ...(photo.options ?? {}), uploadEndpoint: "/api/upload" };
    });
}

async function armEditor(page: Page): Promise<void> {
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("editor"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.Editor === "object",
        null,
        { timeout: 15000 }
    );
}

/**
 * Drives the whole field gesture: open the capture form, cut the network, attach the photo,
 * save. Shared by the two configurations this file compares — an endpoint, or none.
 *
 * @param context - The page's browser context, for the network cut.
 */
async function captureAPhotoOffNetwork(page: Page, context: BrowserContext): Promise<void> {
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    await armEditor(page);

    // ⚠️ `toggleMenu()` TOGGLES, so calling it blind depends on a state this test does not
    // own — measured here: the button was present and hidden, i.e. the call had CLOSED an
    // already-open menu. Toggling until the tool is reachable asserts the intent ("the menu
    // is open") instead of assuming the starting point.
    const pointBtn = page.locator('button.gl-editor-tool-btn[data-tool="point"]');
    for (let i = 0; i < 3 && !(await pointBtn.isVisible()); i++) {
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.toggleMenu());
        await page.waitForTimeout(300);
    }
    await expect(pointBtn).toBeVisible({ timeout: 10000 });
    await pointBtn.click();
    await page.waitForFunction(
        () => {
            const native = (
                window as EarlyWin<EarlyApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            try {
                return !!native?.getLayer("td-point");
            } catch {
                return false;
            }
        },
        null,
        { timeout: 20000 }
    );

    await page.locator(".maplibregl-canvas").click({ position: { x: 250, y: 180 } });
    await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 10000 });
    await page.locator(".gl-form-modal__layer select").selectOption(LAYER.id);
    await expect(page.locator(`#gl-field-${TITLE_FIELD}`)).toBeVisible({ timeout: 8000 });
    await page.locator(`#gl-field-${TITLE_FIELD}`).fill("E2E photo");

    // 🛑 OFFLINE BEFORE THE PHOTO, and that order is the scenario: the upload strategy checks
    // `navigator.onLine` and only then decides to keep the file. Cutting the network after the
    // capture would exercise the online path and prove nothing.
    await context.setOffline(true);

    // ⚠️ THE FIELD ID IS THE LEAF, NOT THE DOTTED PATH. `attributes-to-form` projects
    // `properties.<name>` onto the id `<name>`, and that is also the key the form's value
    // map — hence the feature's `properties` — is written under. Naming the input by the
    // schema path finds nothing. `input[type=file]` alone would not do either: the proof layer
    // declares BOTH a single photo and a gallery.
    await page
        .locator(`#gl-field-${PHOTO_FIELD}-file`)
        .setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG_1PX });

    // The strategy runs asynchronously; the preview appearing is what says it settled.
    await expect(page.locator(".gl-form-image__preview").first()).toBeVisible({ timeout: 15000 });
    // 🛑 AND IT MUST DISPLAY THE PHOTO — "visible" does not say so. Measured on 03/10/2026: the
    // preview of a capture held under a token was an `<img>` with an empty `src`, a 2 px strip
    // the assertion above took for a photo. The object URL the editor answers for its token was
    // refused by the library's protocol check.
    await expect
        .poll(
            () =>
                page
                    .locator("img.gl-form-image__preview")
                    .first()
                    .evaluate((img) => (img as HTMLImageElement).naturalWidth),
            { timeout: 15000, message: "l'aperçu de la photo en attente est vide" }
        )
        .toBeGreaterThan(0);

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

test("[editor] hors réseau, l'outbox porte un JETON — jamais la base64 de la photo", async ({
    page,
    context,
}) => {
    const witness = await armUploadEndpoint(page);
    await captureAPhotoOffNetwork(page, context);
    // The endpoint exists only by the rewrite: a bundle served as shipped would prove nothing.
    expect(witness.served, "the served bundle was rewritten").toBeGreaterThan(0);

    // --- what LANDED ------------------------------------------------------
    const features = await readStore<FeatureRecord>(page, { db: GEOLEAF_DB, store: "features" });
    const record = features.find((f) => f.layerId === LAYER.id);
    expect(record, "aucune entité enregistrée localement").toBeTruthy();

    const serialised = JSON.stringify(record?.feature.properties ?? {});
    // 🛑 THE HEADLINE. A single `data:` anywhere in the attributes means the photo is back
    // inside the entity, and on its way to the server that way.
    expect(serialised).not.toContain("data:image");
    expect(serialised).toContain("gl-img:");

    // The file itself is kept, WITH its return address — without which the upload that
    // eventually succeeds has nowhere to send the resulting URL back to.
    const images = await readStore<ImageRecord>(page, { db: GEOLEAF_DB, store: "local_images" });
    expect(images.length).toBeGreaterThan(0);
    const img = images[images.length - 1];
    expect(img?.endpoint, "l'endpoint n'a pas été persisté — la reprise serait un no-op").toBe(
        "/api/upload"
    );
    // The leaf key, which is what the feature's `properties` is keyed by.
    expect(img?.fieldPath).toBe(PHOTO_FIELD);
    expect(img?.layerId).toBe(LAYER.id);
    expect(img?.localId, "la photo n'a pas été liée à son entité").toBeTruthy();
    expect(img?.uploaded).toBe(0);
});

/**
 * 🛑 THE SHIPPED CONFIGURATION, AND NOTHING WAS EXERCISING IT.
 *
 * `build-deploy` strips a layer's upload endpoint when that layer is bound to the proof
 * backend — deliberately, and with a NARROW predicate: the layer is dev-bound because its
 * `offline.source.url` or its `write.endpoint` names a proof host, never because it happens
 * to declare an `uploadEndpoint` (`scripts/lib/dev-backend.cjs`). A client profile's upload is
 * therefore untouched. The consequence is that `deploy-full` ships a photo field with **no**
 * endpoint at all, which is the exact case four other shipped layers are in by declaration.
 *
 * ⚠️ THAT BRANCH USED TO LOSE THE PHOTO. With no endpoint the library fell back to
 * `URL.createObjectURL` and wrote the result into the attribute — a value that dies with the
 * document, so the capture was gone at the next reload and whatever reached a server
 * designated nothing. The unit suites cover the branch; only a run against the ARTEFACT says
 * the host's strategy was registered before the capture, which is what makes it work.
 */
test("[editor] la configuration LIVRÉE — sans endpoint — garde quand même la photo", async ({
    page,
    context,
    request,
}) => {
    // 🛑 THE PRECONDITION IS DECLARED, AND IT REDDENED FOR A DAY BECAUSE IT WAS NOT.
    //
    // This case's subject is *the absence of an endpoint in the shipped artefact* — and the
    // artefact is not always the same. `GEOLEAF_BACKEND_BASE_URL=<host> npm run build:deploy`
    // RE-HOSTS the key instead of stripping it (`scripts/lib/dev-backend.cjs`), which is the
    // build `30-sync-cycle.spec.ts` requires in order to run at all. Under that build this
    // test's own subject does not exist, and it failed announcing a lost photo when the truth
    // was that the deploy had an endpoint.
    //
    // ⚠️ The skip is NARROW on purpose: it triggers only when the served config actually
    // declares an `uploadEndpoint`. On a plain deliverable — what CI builds — nothing changes
    // and this case runs exactly as before. A broader guard would be a way of never running.
    //
    // 🖐 Symmetric with `30-sync-cycle.spec.ts`, which skips for the opposite reason on the
    // opposite build. Neither file can be green on both, and saying so is better than one of
    // them lying.
    const served = await request.get(`${baseURL("full")}${layerConfigPath(LAYER)}`, {
        timeout: 8000,
    });
    const declared = served.ok()
        ? (((await served.json()) as LayerConfig | null)?.attributes?.fields ?? []).some(
              (f) => f.options?.["uploadEndpoint"]
          )
        : false;
    test.skip(
        declared,
        "la variante servie a été bâtie avec GEOLEAF_BACKEND_BASE_URL : son `uploadEndpoint` " +
            "est RÉ-HÉBERGÉ, pas retiré, donc le sujet de ce cas — la configuration livrée SANS " +
            "endpoint — n'existe pas sur cet artefact. Reconstruire avec `npm run build:deploy` nu."
    );

    // No `armUploadEndpoint` here: the subject IS what the deploy ships.
    await captureAPhotoOffNetwork(page, context);

    const features = await readStore<FeatureRecord>(page, { db: GEOLEAF_DB, store: "features" });
    const record = features.find((f) => f.layerId === LAYER.id);
    expect(record, "aucune entité enregistrée localement").toBeTruthy();

    const photo = record?.feature.properties?.[PHOTO_FIELD];
    // 🛑 The defect in its exact form: an object URL, dead the moment the document goes.
    expect(String(photo)).not.toMatch(/^blob:/);
    expect(String(photo)).toMatch(/^gl-img:/);

    const images = await readStore<ImageRecord>(page, { db: GEOLEAF_DB, store: "local_images" });
    const img = images[images.length - 1];
    expect(img, "la photo n'a pas été gardée").toBeTruthy();
    // 🛑 `null`, NOT missing. "The field declared no endpoint" and "the endpoint was lost" are
    // two different states, and the retry must stay able to tell them apart — the second is a
    // defect that has to keep being loud.
    expect(img?.endpoint).toBeNull();
    expect(img?.fieldPath).toBe(PHOTO_FIELD);
});
