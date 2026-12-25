/**
 * 55 — « STOP » STOPS THE DOWNLOAD, THE ENTITIES INCLUDED — AND ITS CONFIRMATION IS REACHABLE
 *
 * 🛑 TWO DEFECTS OF ONE GESTURE, both measured on the shipped bundle before this spec was
 * written, and neither visible to any other test:
 *
 * 1. **The confirmation opened UNDER the download window.** It is a modal-shell dialog at
 *    `z-index: 10000`, the window sat at `10002`: « Confirmer » was covered by the window's own
 *    rows — measured, `document.elementFromPoint` returning `.gl-cache-zone__row-label`. Focus
 *    lands on « Annuler », so a keyboard could still confirm, blind; a mouse or a finger could
 *    not. The same held for the window's « Clear cache ».
 * 2. **The stop did not reach the entities.** `cancelDownload()` raised the resource
 *    downloader's controller, which no longer exists once the pull runs. Measured on the bundle,
 *    stopping during the pull: the source was asked for the NEXT page after the stop, the pull
 *    ran to its end and, being complete, removed the two entities the server had dropped — while
 *    the panel showed « Download stopped », then a success notice.
 *
 * WHAT THIS SPEC ADDS TO `cache-manager-orchestration.test.ts`: the gesture, with the mouse, on
 * the bundle. The stop is confirmed by CLICKING, so the stacking above is part of what it holds.
 *
 * ⚠️ THE SOURCE IS A ROUTE, NOT A BACKEND — `deploy-full` ships the proof layer of the reference
 * profile without its `offline.source` (gated `DNS-05`), so it is injected into the served bundle
 * (with its origin, which the profile must declare), and the collection is served here, in pages,
 * one of which is HELD while the stop is pressed.
 * `context.route`, not `page.route`: once the worker controls the page, a request it issues
 * never reaches a page route.
 *
 * ⚠️ THE HELD PAGE IS RELEASED WITHIN SECONDS: the service worker bounds every fetch at 10 s
 * (`fetchBounded`), and a page held past that comes back as a network error — which would make
 * the pull report `sourceUnreachable` and hide what this spec measures.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readStore, readRecord, GEOLEAF_DB } from "./helpers/idb.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import {
    PAGE_SIZE,
    armPullSource,
    downloadWithProfileZone,
    row,
    servePagedCollection,
} from "./helpers/paged-pull.js";
import {
    REFERENCE_PROFILE,
    bundleRoute,
    layerWith,
    positionInExtent,
} from "./helpers/reference-profile.js";

/** The layer that receives the pull source: a point layer read first on the device. */
const LAYER = layerWith(
    { geometry: "point", localFile: true, offline: true },
    "une couche de points lue d'abord sur l'appareil"
);
/** Where the pulled entities start from: inside the profile's extent, on no feature of it. */
const HEART = positionInExtent(0.5, 0.5);

/** A record of the per-entity store, reduced to what this spec reads. */
interface FeatureRecord {
    layerId: string;
    serverId: string | number;
}

/** The stored state of the pulls, by layer. */
interface PullStateRecord {
    value?: Record<string, { outcome?: string } | undefined>;
}

/** `window`, with the toasts this spec records as they are born. */
type ToastWin = Window & typeof globalThis & { __glToasts: string[] };

// It downloads: a browser of its own, so the next spec does not pay for its storage —
// see `ownBrowser` in `helpers/test.js`.
test.use({ baseURL: baseURL("full"), ownBrowser: "55-stop-stops-the-pull" });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** The server identities of the layer's entities held on the device. */
async function storedIds(page: Page): Promise<string[]> {
    const records = await readStore<FeatureRecord>(page, { db: GEOLEAF_DB, store: "features" });
    return records
        .filter((r) => r.layerId === LAYER.id)
        .map((r) => String(r.serverId))
        .sort();
}

test("[offline] « Arrêter » pendant le rapatriement l'arrête, et rien ne quitte l'appareil", async ({
    page,
    context,
}) => {
    test.setTimeout(150000);
    await armPullSource(page, { bundleRoute: bundleRoute(), layerId: LAYER.id });
    const source = await servePagedCollection(
        context,
        [1, 2, 3, 4, 5, 6, 7, 8].map((id) => row(id, [HEART.lng, HEART.lat]))
    );

    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    // Every toast as it is born: the success notice that follows a stop is one of the subjects,
    // and toasts remove themselves after a few seconds.
    await page.evaluate(() => {
        const seen: string[] = [];
        (window as ToastWin).__glToasts = seen;
        new MutationObserver((records) =>
            records.forEach((record) =>
                record.addedNodes.forEach((node) => {
                    if (!(node instanceof HTMLElement)) return;
                    const el = node;
                    if (el.classList?.contains("gl-toast"))
                        seen.push(`${el.className}|${el.textContent}`);
                })
            )
        ).observe(document.body, { childList: true, subtree: true });
    });

    // --- first download: the reference state ------------------------------------------------
    await downloadWithProfileZone(page, REFERENCE_PROFILE);
    await expect(page.locator("#gl-cache-download")).toBeEnabled({ timeout: 60000 });
    await expect
        .poll(() => storedIds(page), { timeout: 30000 })
        .toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);

    // ⚠️ INSTRUMENT, measured: the notice of the download that just succeeded sits at the bottom
    // of the viewport, over the window's own stop button, for its four seconds — and a click on
    // a covered button is not what this spec is about. It goes BEFORE the page is held, since
    // the worker bounds a held request at 10 s.
    await expect(page.locator("#gl-notifications .gl-toast")).toHaveCount(0, { timeout: 20000 });

    // --- the server drops two entities: a COMPLETE pull would remove them from the device ----
    source.rows.delete(7);
    source.rows.delete(8);
    const held = source.hold(PAGE_SIZE);

    await downloadWithProfileZone(page, REFERENCE_PROFILE);

    // --- the witness: the pull is walking, and the worker is the one asking ------------------
    await held.reachedAt;
    expect(
        await page.evaluate(() => !!navigator.serviceWorker.controller),
        "le worker ne contrôle pas la page : la route de contexte n'est pas éprouvée"
    ).toBe(true);
    const toastsBefore = (await page.evaluate(() => (window as ToastWin).__glToasts.length)) ?? 0;

    // --- the subject, first half: the confirmation is REACHABLE with the mouse ---------------
    await page.locator("#gl-cache-stop").click();
    const confirm = page.locator(".gl-form-modal-confirm");
    await expect(confirm).toBeVisible({ timeout: 5000 });
    // 🛑 Not `force`, and not the keyboard: a click is what a defect of stacking stops. Under
    // the window, this one times out on the covering element.
    await confirm.locator(".gl-form-modal__btn-delete").click({ timeout: 10000 });

    const askedAtStop = source.asked.length;
    held.release();

    // The gesture is over when the button comes back.
    await expect(page.locator("#gl-cache-download")).toBeEnabled({ timeout: 60000 });

    // --- the subject, second half ------------------------------------------------------------
    // Soft, so a red run on a bundle that predates the fix names EVERY link that is missing.
    expect
        .soft(
            source.asked.slice(askedAtStop).map((a) => a.offset),
            "la source a été redemandée après l'arrêt"
        )
        .toEqual([]);
    expect
        .soft(await storedIds(page), "un rapatriement arrêté a retiré des entités")
        .toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
    const toasts = await page.evaluate(() => (window as ToastWin).__glToasts.slice(0));
    expect
        .soft(
            toasts.slice(toastsBefore).filter((t) => t.includes("gl-toast--success")),
            "un téléchargement arrêté s'est annoncé réussi"
        )
        .toEqual([]);
    const state = await readRecord<PullStateRecord>(page, {
        db: GEOLEAF_DB,
        store: "preferences",
        key: "offline.pullState",
    });
    expect
        .soft(state?.value?.[LAYER.id]?.outcome, "le rapatriement arrêté se dit complet")
        .toBe("partial");
});
