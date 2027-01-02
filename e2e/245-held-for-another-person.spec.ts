/**
 * 245 — A CAPTURE HELD FOR ANOTHER PERSON CAN BE SEEN, AND DISCARDED
 *
 * On a shared device, what somebody captured leaves under their session only. While they are
 * away their capture waits, and nobody else may edit its object: without a gesture, an author who
 * never signs in again would close that object for good. Two windows offer the gesture — the
 * offline panel, and the editor's pending operations — and both say whose work is lost.
 *
 * ⚠️ THE QUEUE IS SEEDED and the session reader is the page's own: what is under test is what the
 * two windows do of a held capture, not how a connector signs somebody in.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { openPane, toolOptions } from "./helpers/shell.js";
import { readStore, seedStore, GEOLEAF_DB } from "./helpers/idb.js";
import { armEditor } from "./helpers/editor.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { EarlyWin, LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    layerWith,
    rewriteBundle,
    themeShowing,
    titleProperty,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

const LAYER = layerWith(
    { geometry: "polyline", localFile: true, titled: true },
    "une couche de lignes titrée, à fichier local"
);
const ENDPOINT = "https://backend.test/rows";

/** Two captures of somebody who signed out, and one of the person holding the device. */
const QUEUE = [
    { seq: 201, localId: "srv:h1", owner: "first" },
    { seq: 202, localId: "srv:h2", owner: "first" },
    { seq: 203, localId: "srv:m1", owner: "second" },
];

type Api = LayersApi & {
    Sync: {
        registerSessionReader(
            reader: () => Promise<{ state: string; expiresAt: null; subject: string }>
        ): void;
    };
};

interface OutboxEntry {
    localId: string;
}

/** Opens the page on a layer whose writes carry the session, and seeds the queue. */
async function openSharedDevice(page: Page, context: BrowserContext): Promise<string[]> {
    const sent: string[] = [];
    // Refused by the network, so that the present person's own capture stays in the queue too.
    await context.route(`${ENDPOINT}**`, async (route) => {
        sent.push(route.request().url());
        await route.abort();
    });
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: true };
        cfg.write = {
            enabled: true,
            endpoint: ENDPOINT,
            dialect: "collection",
            auth: "bearer",
            geometryProperty: "geom",
            properties: [titleProperty(LAYER)],
        };
    });
    await page.goto("/");
    await page.waitForFunction(
        (id) => {
            try {
                const layers = (window as EarlyWin<Partial<Api>>).GeoLeaf?.Layers;
                return (layers?.getFeatureCount(id) ?? 0) > 0;
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: 20000 }
    );
    expect(witness.served, "the served bundle was rewritten").toBeGreaterThan(0);
    await page.evaluate(() =>
        (window as Win<Api>).GeoLeaf.Sync.registerSessionReader(() =>
            Promise.resolve({ state: "valid", expiresAt: null, subject: "second" })
        )
    );
    const records = QUEUE.map((entry) => ({
        ...entry,
        id: `update:${LAYER.id}:${entry.localId}`,
        layerId: LAYER.id,
        kind: "update",
        state: "pending",
        attempts: 0,
        createdAt: Date.now(),
    }));
    expect(await seedStore(page, { db: GEOLEAF_DB, store: "outbox", records })).toBe(3);
    return sent;
}

const onDevice = async (page: Page): Promise<string[]> =>
    (await readStore<OutboxEntry>(page, { db: GEOLEAF_DB, store: "outbox" }))
        .map((entry) => entry.localId)
        .sort();

test("[offline] le panneau hors-ligne montre les saisies d'une autre personne et les abandonne sur confirmation", async ({
    page,
    context,
}) => {
    const sent = await openSharedDevice(page, context);
    await openPane(page, "offline-ui.cache");

    const held = page.locator('.gl-cache-quarantine__group[data-gl-reason="heldForOwner"]');
    await expect(held, "les saisies retenues ne sont pas montrées").toBeVisible({ timeout: 15000 });
    await expect(held).toContainText("2");
    await expect(held).toContainText("autre personne");
    await expect(held.locator(".gl-cache-quarantine__requeue")).toHaveCount(0);

    // Refused first: nothing leaves the device.
    await held.locator(".gl-cache-quarantine__discard").click();
    const confirm = page.locator(".gl-form-modal-confirm");
    await expect(confirm).toContainText("autre personne");
    await confirm.locator(".gl-form-modal__btn-cancel").click();
    await expect(confirm).toHaveCount(0);
    expect(await onDevice(page)).toEqual(["srv:h1", "srv:h2", "srv:m1"]);

    await held.locator(".gl-cache-quarantine__discard").click();
    await confirm.locator(".gl-form-modal__btn-delete").click();
    await expect
        .poll(() => onDevice(page), { message: "les saisies abandonnées sont encore là" })
        .toEqual(["srv:m1"]);
    await expect(held).toHaveCount(0);
    expect(sent.filter((url) => /h1|h2/.test(url))).toEqual([]);
});

test("[editor] la fenêtre des envois en attente abandonne une saisie d'une autre personne, et elle seule", async ({
    page,
    context,
}) => {
    await openSharedDevice(page, context);
    await armEditor(page);
    await toolOptions(page)
        .getByRole("button", { name: /en attente de synchronisation$/ })
        .click();
    const dialog = page.locator(".gl-editor-queue-detail");
    await expect(dialog).toBeVisible({ timeout: 10000 });

    // One discard per held capture; none for the one of the person present.
    await expect(dialog.locator(".gl-editor-queue-detail__discard")).toHaveCount(2);
    await dialog.locator(".gl-editor-queue-detail__discard").first().click();
    await expect(dialog.locator(".gl-editor-queue-detail__discard-warn")).toContainText(
        "autre personne"
    );
    // The first button gives way to the second, which is whole inside the window, on a phone too.
    await expect(dialog.locator(".gl-editor-queue-detail__discard:visible")).toHaveCount(1);
    await page.setViewportSize({ width: 412, height: 915 });
    const confirm = dialog.locator(".gl-editor-queue-detail__discard-confirm");
    await expect
        .poll(async () => {
            const [outer, inner] = [await dialog.boundingBox(), await confirm.boundingBox()];
            return !!outer && !!inner && inner.x + inner.width <= outer.x + outer.width;
        })
        .toBe(true);
    await confirm.click();
    await expect.poll(() => onDevice(page)).toEqual(["srv:h2", "srv:m1"]);
    await expect(dialog.locator(".gl-editor-queue-detail__discard")).toHaveCount(1);
});
