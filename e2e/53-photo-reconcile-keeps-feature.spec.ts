/**
 * 53 — A PHOTO SENT AFTER THE FACT DOES NOT ERASE THE ENTITY THAT OWNS IT
 *
 * 🛑 THE DEFECT THIS SPEC EXISTS FOR. A photo taken off-network waits in `local_images` with its
 * return address. When the network comes back, the editor uploads it and writes the URL onto the
 * owning entity with an `update` whose `feature` carries that ONE attribute
 * (`packages/plugins/editor/src/persistence/image-reconcile.ts`). The core's store kept
 * `input.feature ?? current.feature`: a partial `feature` REPLACED the entity, so the local record
 * lost its position and every other attribute — the point vanished from the offline map, and the
 * next edit would have been built from a feature with nothing left in it.
 *
 * 🛑 THE ORDER IS THE FIELD'S, AND THE FIRST DRAFT OF THIS SPEC DID NOT HAVE IT. On reconnection
 * the drain runs its pre-drain hooks first, and the editor's uploads the waiting photos there: the
 * reconciliation lands while the create is STILL QUEUED, coalesces into it, and the create left
 * with the URL and the client identity alone — no position, no attribute. The first draft
 * measured the opposite order (create first, complete; then the upload and a `PATCH`), and it was
 * the instrument's: a context route answers a request even while `setOffline(true)` holds, so the
 * create "reached" the server off-network. The write route now refuses while the test holds the
 * network cut, as a real network would.
 *
 * ⚠️ THE ENDPOINTS ARE INJECTED. `deploy-full` ships the proof layer with no upload endpoint and
 * its write target disabled (`scripts/lib/dev-backend.cjs`, gated `DNS-05`): both are set here, in
 * the bundle, rather than in `profiles/` — a shop window is not a fixture.
 *
 * ⚠️ `context.route`, not `page.route`: a request the Service Worker issues never reaches a page
 * route, and one routed on the context is seen whoever sends it.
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

/** Where the drain is told to write. Fulfilled here, so every request is readable. */
const ENDPOINT = "https://backend.test/rows";
/** What the upload endpoint answers: the address the file landed at. */
const UPLOADED = "https://backend.test/uploads/photo-53.png";
/** The title typed into the form — the attribute the partial edit must not take away. */
const TITLE = "E2E 53";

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
/** The property the photo's address lands in. */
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

/** The body of a write, reduced to what this spec reads. */
type WriteBody = Record<string, unknown> & { geom?: { type?: string } };

/** A request one of the two fake servers received. */
interface Sent {
    method: string;
    url: string;
    body: WriteBody | null;
}

/** A record of the per-entity store, reduced to what this spec reads. */
interface FeatureRecord {
    layerId: string;
    feature?: { geometry?: { type?: string }; properties?: Record<string, unknown> };
}

/**
 * Gives the proof layer an upload endpoint and a write target, in the served bundle, which is
 * rewritten to start on a theme that shows the layer.
 *
 * ⚠️ The intercept is on `profile-bundle.json`: the deploy INLINES every layer config at build
 * time, so the layer's own configuration file is never fetched at runtime.
 *
 * @returns A live witness: `served` rises at each rewritten bundle.
 */
function armEndpoints(context: BrowserContext): Promise<{ served: number }> {
    // On the CONTEXT: the service worker fetches the bundle too.
    return rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        const cfg = bundleLayer(bundle, LAYER);
        const photo = (cfg.attributes?.fields ?? []).find(
            (f) => f.field === `properties.${PHOTO_FIELD}` && f.edit !== undefined
        );
        if (!photo) throw new Error(`le bundle ne porte plus le champ \`${PHOTO_FIELD}\``);
        photo.options = { ...(photo.options ?? {}), uploadEndpoint: "/api/upload" };
        cfg.write = { ...cfg.write, enabled: true, endpoint: ENDPOINT };
    });
}

/**
 * Places a point, fills its title, and attaches a photo OFF-NETWORK — then saves.
 *
 * 🛑 OFFLINE BEFORE THE PHOTO: the upload strategy reads `navigator.onLine` and only then decides
 * to keep the file for later. Cutting the network after the capture would take the online path,
 * where no reconciliation ever happens.
 *
 * @param markOffline - Told when the network is cut, so the routes can refuse as a real network
 *   would.
 */
async function captureAPhotoOffNetwork(
    page: Page,
    context: BrowserContext,
    markOffline: (cut: boolean) => void
): Promise<void> {
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("editor"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.Editor === "object",
        null,
        { timeout: 15000 }
    );

    // `toggleMenu()` TOGGLES: toggling until the tool is reachable asserts the intent instead of
    // assuming the starting state (see spec 39).
    const pointBtn = page.locator('button.gl-editor-tool-btn[data-tool="point"]');
    // …and only once the map exists: before it the menu is not built, and the three tries ran out
    // in a second — a boot slowed by a failing DNS lost them all.
    await page.waitForFunction(
        () => !!(window as EarlyWin<EarlyApi>).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.(),
        null,
        { timeout: 30000 }
    );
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
    await page.locator(`#gl-field-${TITLE_FIELD}`).fill(TITLE);

    await context.setOffline(true);
    markOffline(true);
    await page
        .locator(`#gl-field-${PHOTO_FIELD}-file`)
        .setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG_1PX });
    await expect(page.locator(".gl-form-image__preview").first()).toBeVisible({ timeout: 15000 });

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

test("[editor] la photo envoyée après coup garde l'entité : position et attributs restent", async ({
    page,
    context,
}) => {
    const sent: Sent[] = [];
    // Whether the TEST holds the network cut — see the header: a route answers regardless.
    let offline = false;
    const witness = await armEndpoints(context);
    await context.route("**/api/upload**", async (route) => {
        sent.push({ method: route.request().method(), url: route.request().url(), body: null });
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ url: UPLOADED }),
        });
    });
    await context.route(`${ENDPOINT}**`, async (route) => {
        if (offline) {
            await route.abort("internetdisconnected");
            return;
        }
        const request = route.request();
        const raw = request.postData();
        sent.push({
            method: request.method(),
            url: request.url(),
            body: raw ? (JSON.parse(raw) as WriteBody) : null,
        });
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([{ id: 5301, updated_at: "2026-09-19T12:00:00+00:00" }]),
        });
    });

    await captureAPhotoOffNetwork(page, context, (cut) => {
        offline = cut;
    });
    // The endpoints exist only by the rewrite: a bundle served as shipped would prove nothing.
    expect(witness.served, "the served bundle was rewritten").toBeGreaterThan(0);
    offline = false;
    await context.setOffline(false);

    // --- the witness: the reconciliation really ran --------------------------------------------
    // The upload reached its endpoint, and an edit carrying the URL it answered left for the row.
    // Without both, the store below would be read before the partial edit exists — and a green
    // result would say nothing.
    await expect
        .poll(() => sent.some((s) => s.body?.[PHOTO_FIELD] === UPLOADED), {
            timeout: 60000,
            intervals: [500],
            message:
                "aucune écriture n'a porté l'URL de la photo : la réconciliation n'a pas eu lieu",
        })
        .toBe(true);
    expect(
        sent.some((s) => s.url.includes("/api/upload")),
        "l'envoi de la photo n'a pas eu lieu"
    ).toBe(true);

    // 🛑 On the wire: no create may leave without the position and the title — in the field's
    // order, the create carries the URL too, since the two entries coalesced.
    for (const create of sent.filter((s) => s.method === "POST" && s.url.startsWith(ENDPOINT))) {
        expect(create.body?.geom?.type, "une création est partie sans position").toBe("Point");
        expect(create.body?.[TITLE_FIELD]).toBe(TITLE);
    }

    // --- the subject: what the DEVICE holds once the URL is written back ------------------------
    await expect
        .poll(
            async () => {
                const features = await readStore<FeatureRecord>(page, {
                    db: GEOLEAF_DB,
                    store: "features",
                });
                const record = features.find((f) => f.layerId === LAYER.id);
                return record?.feature?.properties?.[PHOTO_FIELD] ?? null;
            },
            { timeout: 15000, intervals: [300] }
        )
        .toBe(UPLOADED);

    const features = await readStore<FeatureRecord>(page, { db: GEOLEAF_DB, store: "features" });
    const record = features.find((f) => f.layerId === LAYER.id);
    // 🛑 THE HEADLINE. Read red on the shipped bundle before the fix: the record held
    // `{ properties: { <photo> } }` and nothing else.
    expect(record?.feature?.geometry?.type, "l'entité a perdu sa position").toBe("Point");
    expect(record?.feature?.properties?.[TITLE_FIELD], "l'entité a perdu ses attributs").toBe(
        TITLE
    );
});
