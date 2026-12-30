/**
 * 46 — "RETRY ALL (MOTIVE X)" REPLAYS THAT MOTIVE, AND ONLY IT
 *
 * 🛑 THE DEFECT, MEASURED ON 17/09/2026. The editor's pending-operations window listed every
 * non-`synced` entry, set-aside ones included, showing two fields: the operation and the
 * layer. Nothing said an entry was quarantined, nothing said why, and its single "Retry now"
 * button called the drain — which replays `pending` and `failed` only. The one gesture the
 * window offered had, by construction, no effect on the entries it had been opened for.
 *
 * 🛑 AND TWO MOTIVES HAD NO EXIT AT ALL. `rejectedByServer` and `deletedOnServer` are what
 * the core's `REQUEUEABLE` excludes: their only contractual exit is `discardQuarantined`,
 * which had zero callers anywhere.
 *
 * 🛑 WHAT THIS SPEC ADDS TO THE UNIT SUITE: the CHAIN. `quarantine-actions.test.ts` proves
 * the window renders and calls back; only the shipped bundle proves that the callback reaches
 * the core's queue, that the core's rule — read through `Storage.requeueableReasons()` —
 * arrives in the plugin, and that a requeued entry is then actually SENT.
 *
 * ⚠️ THE SERVER IS A ROUTE, NOT A BACKEND. The subject is which entries leave, not what a
 * backend answers.
 *
 * ⚠️ The queue is SEEDED rather than produced by failing sends: producing an `authRequired`
 * quarantine for real would mean driving a 401 through the connector, i.e. testing the
 * connector. What is under test starts with the queue in that state.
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
    positionInExtent,
    rewriteBundle,
    themeShowing,
    titleProperty,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** The layer made writable — linear, and read from a local file. */
const LAYER = layerWith(
    { geometry: "polyline", localFile: true, titled: true },
    "une couche de lignes titrée, à fichier local"
);
/** The one property the layer's writes carry: its title. */
const TITLE = titleProperty(LAYER);
/** Where the seeded entities sit: inside the profile's extent, on no feature of it. */
const SPOT = positionInExtent(0.5, 0.5);
const ENDPOINT = "https://backend.test/rows";
const PULLED_AT = "2026-09-01T08:00:00+00:00";
const WRITTEN_AT = "2026-09-01T11:00:00+00:00";

/** The two set-aside entries a dead session leaves, and the one a refusal leaves. */
const ASIDE = [
    { seq: 101, id: "update:releves:srv:a1", localId: "srv:a1", quarantine: "authRequired" },
    { seq: 102, id: "update:releves:srv:a2", localId: "srv:a2", quarantine: "authRequired" },
    { seq: 103, id: "update:releves:srv:b1", localId: "srv:b1", quarantine: "rejectedByServer" },
];

/** What this spec calls on the page. */
type Api = LayersApi & {
    Storage: { requeueableReasons(): string[] };
    Editor?: unknown;
};

/** An entry of the outbox, reduced to what this spec reads. */
interface OutboxEntry {
    state: string;
    quarantine?: string;
}

/** A request the write endpoint received. */
interface Sent {
    method: string;
    url: string;
}

/**
 * Makes the layer writable — the drain refuses a layer without a write target. The bundle is
 * rewritten to start on a theme that shows the layer: the spec waits for its features.
 *
 * @returns A live witness: `served` rises at each rewritten bundle.
 */
function armWritableLayer(context: BrowserContext): Promise<{ served: number }> {
    // On the CONTEXT: the service worker fetches the bundle too.
    return rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: true };
        cfg.write = {
            enabled: true,
            endpoint: ENDPOINT,
            dialect: "collection",
            geometryProperty: "geom",
            properties: [TITLE],
        };
    });
}

/** Answers every write with one accepted row, and records what was sent. */
async function serveWrites(context: BrowserContext): Promise<Sent[]> {
    const sent: Sent[] = [];
    await context.route(`${ENDPOINT}**`, async (route) => {
        const request = route.request();
        sent.push({ method: request.method(), url: request.url() });
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([{ id: "a1", [TITLE]: "vu", updated_at: WRITTEN_AT }]),
        });
    });
    return sent;
}

/** Seeds one entity and its set-aside queue entry, as a failed tour leaves them. */
async function seedQuarantinedTour(page: Page): Promise<void> {
    const features = ASIDE.map((e) => ({
        layerId: LAYER.id,
        localId: e.localId,
        serverId: e.localId.replace("srv:", ""),
        syncState: "pending",
        updatedAt: Date.now(),
        version: { kind: "timestamp", value: PULLED_AT },
        feature: {
            type: "Feature",
            properties: { id: e.localId.replace("srv:", ""), [TITLE]: e.localId },
            geometry: { type: "Point", coordinates: [SPOT.lng, SPOT.lat] },
        },
    }));
    expect(await seedStore(page, { db: GEOLEAF_DB, store: "features", records: features })).toBe(
        ASIDE.length
    );

    const entries = ASIDE.map((e) => ({
        seq: e.seq,
        id: e.id,
        layerId: LAYER.id,
        localId: e.localId,
        kind: "update",
        state: "quarantined",
        quarantine: e.quarantine,
        attempts: 3,
        createdAt: Date.now(),
        baseVersion: { kind: "timestamp", value: PULLED_AT },
    }));
    expect(await seedStore(page, { db: GEOLEAF_DB, store: "outbox", records: entries })).toBe(
        ASIDE.length
    );
}

test("[editor] « réessayer tout (motif X) » ne rejoue que ce motif, et l'envoie", async ({
    page,
    context,
}) => {
    const sent = await serveWrites(context);

    const witness = await armWritableLayer(context);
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

    await seedQuarantinedTour(page);
    await armEditor(page);

    // 🛑 THE CORE'S RULE REACHES THE PLUGIN. Without it the window offers no group at all —
    // the honest reading of "the engine did not tell me" — so a missing relay would look like
    // a rendering bug rather than the broken seam it is.
    const requeueable = await page.evaluate(() =>
        (window as Win<Api>).GeoLeaf.Storage.requeueableReasons()
    );
    expect(requeueable, "la règle du rejeu n'atteint pas le plugin").toContain("authRequired");
    expect(requeueable).not.toContain("rejectedByServer");

    // The count among the options of the tool is what the operator actually presses.
    const badge = toolOptions(page).getByRole("button", { name: /en attente de synchronisation$/ });
    await expect(badge).toBeVisible({ timeout: 15000 });
    await badge.click();
    await expect(page.locator(".gl-editor-queue-detail")).toBeVisible({ timeout: 10000 });

    // One group, and it is the requeueable motive. The refusal has no retry — it has a discard.
    const groups = page.locator(".gl-editor-queue-detail__requeue");
    await expect(groups).toHaveCount(1);
    await expect(groups.first()).toHaveAttribute("data-gl-reason", "authRequired");
    await expect(page.locator(".gl-editor-queue-detail__discard")).toHaveCount(1);

    await groups.first().click();

    // THE SUBJECT: the two entries of that motive left the quarantine and were SENT; the
    // third one did not move.
    await expect
        .poll(
            async () => {
                const rows = await readStore<OutboxEntry>(page, {
                    db: GEOLEAF_DB,
                    store: "outbox",
                });
                return rows.filter((r) => r.state === "quarantined").map((r) => r.quarantine);
            },
            { timeout: 20000, message: "le motif n'a pas été remis en file" }
        )
        .toEqual(["rejectedByServer"]);

    await expect
        .poll(async () => sent.filter((r) => r.method === "PATCH").length, {
            timeout: 20000,
            message: "les entrées remises en file ne sont jamais parties",
        })
        .toBe(2);

    // ⚠️ The window stays open and re-reads itself: both gestures change the queue on the
    // core's side, so patching the DOM would make it a second, divergent tally.
    await expect(page.locator(".gl-editor-queue-detail")).toBeVisible();
    await expect(page.locator(".gl-editor-queue-detail__requeue")).toHaveCount(0);
});

test("[offline] sans l'éditeur, le panneau hors-ligne relance un motif et abandonne une saisie", async ({
    page,
    context,
}) => {
    // 🛑 THE SAME TWO EXITS, WITHOUT THE EDITOR. The offline panel counted the set-aside
    // captures and offered nothing: an application that does not ship the editor showed a red
    // number with no gesture. Read red on the bundle built before the block existed.
    const sent = await serveWrites(context);

    const witness = await armWritableLayer(context);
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
    await seedQuarantinedTour(page);
    expect(
        await page.evaluate(() => typeof (window as EarlyWin<Api>).GeoLeaf?.Editor),
        "l'éditeur est chargé : ce test n'éprouverait plus le panneau hors-ligne seul"
    ).toBe("undefined");

    await openPane(page, "offline-ui.cache");
    const block = page.locator(".gl-cache-quarantine");
    await expect(block, "le panneau ne montre pas les saisies mises de côté").toBeVisible({
        timeout: 15000,
    });

    // One row per motive; the retry is offered where the CORE says a retry can work.
    const auth = block.locator('.gl-cache-quarantine__group[data-gl-reason="authRequired"]');
    const rejected = block.locator(
        '.gl-cache-quarantine__group[data-gl-reason="rejectedByServer"]'
    );
    await expect(auth).toContainText("2");
    await expect(auth.locator(".gl-cache-quarantine__requeue")).toHaveCount(1);
    await expect(rejected.locator(".gl-cache-quarantine__requeue")).toHaveCount(0);

    const asideOnDevice = async (): Promise<(string | undefined)[]> =>
        (await readStore<OutboxEntry>(page, { db: GEOLEAF_DB, store: "outbox" }))
            .filter((r) => r.state === "quarantined")
            .map((r) => r.quarantine);

    // --- the first exit: the motive is requeued, and SENT ---------------------------------------
    await auth.locator(".gl-cache-quarantine__requeue").click();
    await expect
        .poll(asideOnDevice, { timeout: 20000, message: "le motif n'a pas été remis en file" })
        .toEqual(["rejectedByServer"]);
    await expect
        .poll(() => sent.filter((r) => r.method === "PATCH").length, {
            timeout: 20000,
            message: "les saisies remises en file ne sont jamais parties",
        })
        .toBe(2);
    // The block repaints from the queue: the requeued motive is gone, the other stays.
    await expect(auth).toHaveCount(0);

    // --- the second exit: a discard, on confirmation --------------------------------------------
    await rejected.locator(".gl-cache-quarantine__discard").click();
    const confirm = page.locator(".gl-form-modal-confirm");
    await expect(confirm).toBeVisible({ timeout: 5000 });
    await confirm.locator(".gl-form-modal__btn-delete").click({ timeout: 10000 });
    await expect
        .poll(asideOnDevice, { timeout: 20000, message: "la saisie refusée est encore de côté" })
        .toEqual([]);
    // Nothing left aside: the block withdraws, and the discarded capture was never sent.
    await expect(block).toBeHidden({ timeout: 10000 });
    expect(sent.filter((r) => r.method === "PATCH")).toHaveLength(2);
});
