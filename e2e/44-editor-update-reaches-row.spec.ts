/**
 * 44 — A DOWNLOADED ENTITY, EDITED, REACHES ITS OWN SERVER ROW
 *
 * 🛑 THE DEFECT THIS SPEC EXISTS FOR, proven in the unit suite on 17/09/2026 and closed the
 * same day. The picker names an existing entity by the id the map shows — its SERVER identity
 * — while the store keys a downloaded entity under `srv:<id>` (or the client identity the
 * server echoes back). Nothing resolved one to the other: the edit landed on a SECOND record
 * with no server identity, and the request left as `?id=eq.null`. With the offline capability
 * on, the editor queues every write, so this missed the row for every modification and every
 * deletion of an existing entity — downloaded or not.
 *
 * 🛑 WHAT THIS SPEC ADDS TO THE UNIT SUITE: the REQUEST. `write-cycle-defects.test.ts` proves
 * the chain against `fake-indexeddb` with a controlled `fetch`; only a browser running the
 * shipped bundle proves that the picker, the plugin's adapter, the core's store and the drain
 * still agree once they are bundled — the exact seam three of this repository's measured
 * defects lived in.
 *
 * ⚠️ THE SERVER IS A ROUTE, NOT A BACKEND. The layer's `write.endpoint` is fulfilled by
 * Playwright, which is what makes the URL readable: the subject is the filter the drain built,
 * and a real backend would only answer it.
 *
 * ⚠️ The entity is seeded as a DOWNLOAD leaves it — `srv:<id>`, a server identity and the
 * freshness marker that came with it — rather than pulled for real: a pull needs an OGC source
 * this deliverable does not carry (`DNS-05` strips it), and what is under test starts after it.
 *
 * 🛑 AND A DELETED ONE REACHES IT TOO — the defect the two deletion tests exist for, measured on
 * 27/09/2026 on the shipped bundle. Delete from the pill or the `Delete` key, confirm, and
 * NOTHING: no `feature-deleted`, no queued write, the feature still in its layer, and a page
 * error for anyone looking. Removing a SELECTED shape makes the drawing engine deselect it first,
 * synchronously, and the editor's deselect handler reconciled the host as for a cancelled edit:
 * it removed that very copy and showed the original back, then the engine threw on an id it no
 * longer held. After a move, the deselect committed the move instead — the deletion left, but
 * preceded by an update and a `feature-saved` for a feature being deleted. No test deleted
 * anything, and no drawing-engine fake of the unit suite deselects on removal: only the real
 * engine says it. Both tests were seen red on the bundle built before the fix.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readStore, seedStore, GEOLEAF_DB } from "./helpers/idb.js";
import { armEditor, drawOption, projectMidVertex } from "./helpers/editor.js";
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
    type ProfileFeature,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** The layer the substitute feature takes the place of — linear, and read from a local file. */
const LAYER = layerWith(
    { geometry: "polyline", localFile: true, titled: true },
    "une couche de lignes titrée, à fichier local"
);
/** The one property the layer's writes carry: its title. */
const TITLE = titleProperty(LAYER);

/** The server identity of the edited entity, carried in `properties` like every real layer. */
const ROW_ID = "cable-44";

/** Where the drain is told to write. Fulfilled here, so the request is readable. */
const ENDPOINT = "https://backend.test/rows";

/** The marker the download left on the record, and the one the server hands back. */
const PULLED_AT = "2026-09-01T08:00:00+00:00";
const WRITTEN_AT = "2026-09-01T09:30:00+00:00";

/** What this spec calls on the page. */
type Api = CoreMapApi &
    LayersApi & {
        Sync: {
            registerSessionReader(
                reader: () => Promise<{ state: string; expiresAt: null; subject: string }>
            ): void;
        };
        Storage: { pushOutbox(): Promise<unknown> };
    };

/** The drawing engine's source, read through whichever of its two faces is there. */
interface DrawnSource {
    serialize?: () => { data?: DrawnData };
    _data?: DrawnData;
}

/** What the drawing engine's source holds. */
interface DrawnData {
    features?: unknown[];
}

/** A request the write endpoint received. */
interface Sent {
    method: string;
    url: string;
    body: string | null;
}

/** One write event of the editor, as this spec records it. */
interface EditorWrite {
    name: string;
    detail: { kind?: string; featureId?: string; layerId?: string };
}

/** The flag this spec lays on `window`. */
interface Flags {
    __editorWrites: EditorWrite[];
}

/** A record of the outbox or of the per-entity store, reduced to what this spec reads. */
interface StoreRecord {
    layerId: string;
    serverId?: string;
    version?: { value?: string };
}

/**
 * Makes the layer editable and writable, and gives it one identified feature.
 *
 * The intercept is on `profile-bundle.json`: the deploy inlines every layer config at build
 * time, so `<id>_config.json` is never fetched at runtime (measured in spec 38).
 */
async function armWritableLayer(
    context: BrowserContext,
    auth?: "bearer"
): Promise<{ served: number }> {
    // On the CONTEXT: the GeoJSON loader fetches from a Web Worker.
    const witness = await rewriteBundle(context, (bundle) => {
        // Started on a theme that shows the layer, which is left the ONLY editable one of the
        // page and read from the network alone — the motives are in spec 38.
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        for (const other of Object.values(bundle.layerConfigs)) delete other.edition;
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: true };
        cfg.editableGeometryTypes = ["LineString"];
        cfg.interactiveShape = true;
        cfg.offline = { ...(cfg.offline ?? {}), enabled: false };
        cfg.write = {
            enabled: true,
            endpoint: ENDPOINT,
            dialect: "collection",
            geometryProperty: "geom",
            properties: [TITLE],
            ...(auth && { auth }),
        };
    });

    await context.route(`**${layerDataPath(LAYER)}**`, async (route) => {
        const fc = (await (await route.fetch()).json()) as { features?: ProfileFeature[] };
        const line = (fc.features ?? []).find((f) => f.geometry.type === "LineString");
        if (!line) throw new Error(`aucune LineString dans les données de \`${LAYER.id}\``);
        await route.fulfill({
            json: {
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        properties: { id: ROW_ID, [TITLE]: "Câble 44", updated_at: PULLED_AT },
                        geometry: line.geometry,
                    },
                ],
            },
        });
    });
    return witness;
}

/**
 * Serves the entity, seeds it as a download leaves it, arms the editor and SELECTS the entity's
 * copy at its middle vertex — the ground every test below starts from.
 *
 * The write endpoint answers every request with the row the server now holds, and records it.
 * From the selection on, the page's errors and the editor's write events are recorded too.
 */
async function openServedEntity(
    page: Page,
    context: BrowserContext,
    auth?: "bearer"
): Promise<{ sent: Sent[]; errors: string[]; mid: { x: number; y: number } }> {
    const sent: Sent[] = [];
    await context.route(`${ENDPOINT}**`, async (route) => {
        const request = route.request();
        sent.push({
            method: request.method(),
            url: request.url(),
            body: request.postData(),
        });
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([{ id: ROW_ID, [TITLE]: "Câble 44", updated_at: WRITTEN_AT }]),
        });
    });

    const witness = await armWritableLayer(context, auth);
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
    // The layer is writable only by the rewrite: a bundle served as shipped would prove nothing.
    expect(witness.served, "the served bundle was rewritten").toBeGreaterThan(0);

    // The record a download leaves: keyed `srv:<id>`, and carrying the marker it came with.
    const geometry = await page.evaluate(
        (id) => (window as Win<Api>).GeoLeaf.Layers.getFeatures(id)[0]?.geometry ?? null,
        LAYER.id
    );
    expect(geometry, "la couche ne tient pas l'entité servie").not.toBeNull();
    const written = await seedStore(page, {
        db: GEOLEAF_DB,
        store: "features",
        records: [
            {
                layerId: LAYER.id,
                localId: `srv:${ROW_ID}`,
                serverId: ROW_ID,
                syncState: "synced",
                updatedAt: Date.now(),
                version: { kind: "timestamp", value: PULLED_AT },
                feature: {
                    type: "Feature",
                    properties: { id: ROW_ID, [TITLE]: "Câble 44", updated_at: PULLED_AT },
                    geometry,
                },
            },
        ],
    });
    expect(written, "l'entité rapatriée n'a pas été semée").toBe(1);

    await armEditor(page);

    // 🛑 No gesture before the camera is posed: a basemap applied late tilts it to `pitch: 60`
    // mid-drag, and the drag is lost in silence (see `helpers/camera.js`).
    await awaitSettledCamera(page);

    // Select — the gesture of spec 38, on a writable layer this time.
    const mid = await projectMidVertex(page, LAYER.id);
    await page.mouse.click(mid.x, mid.y);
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

    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.evaluate(() => {
        const w = window as Window & typeof globalThis & Flags;
        w.__editorWrites = [];
        for (const name of ["feature-deleted", "feature-saved", "feature-sync-queued"]) {
            document.addEventListener(`geoleaf:editor:${name}`, (e) =>
                w.__editorWrites.push({
                    name,
                    detail: (e as CustomEvent<EditorWrite["detail"]>).detail,
                })
            );
        }
    });
    return { sent, errors, mid };
}

/**
 * The editor's write events since the selection, in order.
 */
function editorWrites(page: Page): Promise<EditorWrite[]> {
    return page.evaluate(() => (window as Window & typeof globalThis & Flags).__editorWrites);
}

/**
 * Answers the deletion's confirmation.
 */
async function confirmDeletion(page: Page): Promise<void> {
    const confirm = page.locator(".gl-form-modal-confirm .gl-form-modal__btn-delete");
    await expect(confirm, "la suppression ne demande pas de confirmation").toBeVisible({
        timeout: 5000,
    });
    await confirm.click();
}

/**
 * Waits until the deletion has left the layer: announced, then out of the layer's store.
 */
async function expectDeletedFromLayer(page: Page): Promise<void> {
    await expect
        .poll(
            async () =>
                (await editorWrites(page))
                    .filter((w) => w.name === "feature-deleted")
                    .map((w) => w.detail),
            { timeout: 10000, message: "aucune suppression annoncée" }
        )
        .toEqual([{ featureId: ROW_ID, layerId: LAYER.id }]);
    await expect
        .poll(
            async () =>
                page.evaluate(
                    (id) => (window as Win<Api>).GeoLeaf.Layers.getFeatureCount(id),
                    LAYER.id
                ),
            { timeout: 10000, message: "la couche tient encore l'entité supprimée" }
        )
        .toBe(0);
}

test("[editor] une entité rapatriée, modifiée, atteint SA ligne serveur", async ({
    page,
    context,
}) => {
    const { sent, mid } = await openServedEntity(page, context);

    // Move a vertex, commit.
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x, mid.y - 40, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.press("Enter");

    // 🛑 ONE record for the entity, under the key the download used — a second one would be
    // the defect in its first form, and the map would draw the entity twice.
    await expect
        .poll(
            async () => {
                const rows = await readStore<StoreRecord>(page, {
                    db: GEOLEAF_DB,
                    store: "features",
                });
                return rows.filter((r) => r.layerId === LAYER.id).length;
            },
            { timeout: 15000, message: "l'édition n'a pas atteint le magasin" }
        )
        .toBe(1);

    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Storage.pushOutbox());
    await expect
        .poll(async () => sent.length, { timeout: 20000, message: "rien n'est parti au serveur" })
        .toBeGreaterThan(0);

    // THE SUBJECT: the request the drain built.
    const patch = sent.find((r) => r.method === "PATCH");
    expect(patch, "aucune modification n'a été envoyée").toBeTruthy();
    expect(patch?.url).toContain(`id=eq.${ROW_ID}`);
    expect(patch?.url).not.toContain("id=eq.null");
    // The marker the download left is the filter: that is what makes a conflict observable.
    expect(patch?.url).toContain(`updated_at=eq.${encodeURIComponent(PULLED_AT)}`);

    // And what the server answered is kept: the next edit will not take its own write for
    // someone else's.
    await expect
        .poll(
            async () => {
                const rows = await readStore<StoreRecord>(page, {
                    db: GEOLEAF_DB,
                    store: "features",
                });
                return rows.find((r) => r.serverId === ROW_ID)?.version?.value;
            },
            { timeout: 10000, message: "le marqueur rendu par le serveur n'a pas été repris" }
        )
        .toBe(WRITTEN_AT);

    const outbox = await readStore<StoreRecord>(page, { db: GEOLEAF_DB, store: "outbox" });
    expect(outbox.filter((r) => r.layerId === LAYER.id)).toHaveLength(0);
});

test("[editor] une entité rapatriée, supprimée par la pastille, quitte sa couche et atteint SA ligne serveur", async ({
    page,
    context,
}) => {
    const { sent, errors } = await openServedEntity(page, context);

    await drawOption(page, "delete").click();
    await confirmDeletion(page);

    // Before the fix: nothing announced, the layer still holding the entity.
    await expectDeletedFromLayer(page);

    // ⚠️ The outbox is NOT read here: queuing a write asks for a drain, which the route answers
    // at once — measured, the entry is often gone before a read reaches it. The request says
    // which entry left, and under which key.
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Storage.pushOutbox());
    await expect
        .poll(async () => sent.length, { timeout: 20000, message: "rien n'est parti au serveur" })
        .toBeGreaterThan(0);

    // THE SUBJECT: the request the drain built — the row, and the marker the download left.
    expect(sent.map((r) => r.method)).toEqual(["DELETE"]);
    expect(sent[0]?.url).toContain(`id=eq.${ROW_ID}`);
    expect(sent[0]?.url).toContain(`updated_at=eq.${encodeURIComponent(PULLED_AT)}`);

    // Answered: nothing is owed any more, and the device no longer holds the entity.
    await expect
        .poll(
            async () => {
                const owed = await readStore<StoreRecord>(page, {
                    db: GEOLEAF_DB,
                    store: "outbox",
                });
                const held = await readStore<StoreRecord>(page, {
                    db: GEOLEAF_DB,
                    store: "features",
                });
                return [...owed, ...held].filter((r) => r.layerId === LAYER.id).length;
            },
            { timeout: 10000, message: "la suppression poussée reste due ou tenue" }
        )
        .toBe(0);
    expect(errors, "la suppression a levé une erreur").toEqual([]);
});

test("[editor] une entité rapatriée, modifiée PUIS supprimée au clavier, n'écrit que sa suppression", async ({
    page,
    context,
}) => {
    const { errors, mid } = await openServedEntity(page, context);

    // A move, NOT committed: the selection is still open when the deletion comes.
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x, mid.y - 40, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.press("Delete");
    await confirmDeletion(page);

    await expectDeletedFromLayer(page);
    // A negative needs a window: before the fix, the move was committed as an update a few
    // milliseconds after the deletion was queued, and announced as saved.
    await page.waitForTimeout(1000);

    const writes = await editorWrites(page);
    expect(
        writes.filter((w) => w.name === "feature-sync-queued").map((w) => w.detail.kind),
        "la suppression a écrit autre chose qu'elle-même"
    ).toEqual(["delete"]);
    expect(
        writes.filter((w) => w.name === "feature-saved"),
        "une entité supprimée a été annoncée enregistrée"
    ).toEqual([]);
    expect(errors, "la suppression a levé une erreur").toEqual([]);
});

// 🛑 THE SAME SILENCE, REACHED FROM THE KEYBOARD — measured on 27/09/2026, after the fix above.
// The editor listens for Enter and Delete on the whole document, and only excluded text fields.
// Enter on the confirmation's own button was taken for "leave the select tool": the button's
// activation was cancelled, the tool disarmed, the drawing engine deselected, and the dialog stayed
// open over a selection that no longer existed — its "Supprimer" then did nothing, without a word.
// Delete, pressed again inside the dialog, stacked a second confirmation over the first.
test("[editor] une suppression confirmée AU CLAVIER part, sans empiler de seconde confirmation", async ({
    page,
    context,
}) => {
    const { errors } = await openServedEntity(page, context);

    const dialogs = page.locator(".gl-form-modal-confirm");
    await page.keyboard.press("Delete");
    await expect(dialogs, "la suppression ne demande pas de confirmation").toHaveCount(1, {
        timeout: 5000,
    });

    // The focus is in the dialog now. A negative needs a window: a stacked dialog would be
    // created synchronously by the key, so a short one is enough.
    await page.keyboard.press("Delete");
    await page.waitForTimeout(300);
    expect(await dialogs.count(), "une seconde confirmation s'est empilée").toBe(1);

    // The first action (cancel) holds the focus; the confirmation is the next one.
    await page.keyboard.press("Tab");
    await expect(
        page.locator(".gl-form-modal-confirm .gl-form-modal__btn-delete"),
        "le bouton de confirmation n'a pas le focus"
    ).toBeFocused();
    await page.keyboard.press("Enter");

    // Before the fix: the dialog still open, nothing announced, the layer still holding it.
    await expectDeletedFromLayer(page);
    await expect(dialogs, "la confirmation est restée ouverte").toHaveCount(0);
    expect(errors, "la suppression a levé une erreur").toEqual([]);
});

// A shared device: the same object was captured by somebody who has signed out since. Written over,
// their capture was lost under the next person's name, without a word.
test("[editor] une entité dont la saisie attend une autre personne n'est pas réécrite, et l'écran le dit", async ({
    page,
    context,
}) => {
    const { sent, mid } = await openServedEntity(page, context, "bearer");
    await page.evaluate(() =>
        (window as Win<Api>).GeoLeaf.Sync.registerSessionReader(() =>
            Promise.resolve({ state: "valid", expiresAt: null, subject: "second" })
        )
    );
    const held = {
        seq: 301,
        id: `update:${LAYER.id}:srv:${ROW_ID}`,
        layerId: LAYER.id,
        localId: `srv:${ROW_ID}`,
        kind: "update",
        state: "pending",
        owner: "first",
        attempts: 0,
        createdAt: Date.now(),
        baseVersion: { kind: "timestamp", value: PULLED_AT },
    };
    expect(await seedStore(page, { db: GEOLEAF_DB, store: "outbox", records: [held] })).toBe(1);

    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x, mid.y - 40, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.press("Enter");

    await expect(
        page.getByText(/faite par une autre personne attend sa reconnexion/).first(),
        "le refus n'est pas dit à l'écran"
    ).toBeVisible({ timeout: 10000 });
    const owed = await readStore<StoreRecord & { owner?: string; createdAt?: number }>(page, {
        db: GEOLEAF_DB,
        store: "outbox",
    });
    expect(
        owed.filter((r) => r.layerId === LAYER.id).map((r) => [r.owner, r.createdAt]),
        "la saisie de l'autre personne a changé"
    ).toEqual([["first", held.createdAt]]);
    expect(sent, "la saisie est partie sous une autre session").toEqual([]);
});
