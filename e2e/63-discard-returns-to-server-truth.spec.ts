/**
 * 63 — A DESTROYED CAPTURE DOES NOT STAY ON THE MAP
 *
 * 🛑 THE DEFECT, MEASURED ON 25/09/2026. A quarantine is written on the queue entry, not on the
 * entity's local record, which keeps the `pending` state its edit gave it. Destroying the capture
 * (`Storage.discardQuarantined`, the confirmed exit) removed the entry and nothing else. What
 * remained was a record claiming local work that no entry would ever push — and that the pull
 * never replaces, since it preserves everything not `synced`. A layer that reads the device
 * before the network drew it on every load, online too.
 *
 * The case taken here is the one the contract names: the server deleted the entity
 * (`deletedOnServer`), the operator saw the capture and destroyed it. There is nothing on the
 * server to go back to, so the entity must be gone after the next load. Seen red on the bundle
 * built before the fix: the orphan was still drawn after the reload, and still in the store.
 *
 * ⚠️ The queue is SEEDED rather than produced by a real 404, as in `46`: what is under test
 * starts with the queue in that state. The unit half, every motive included, is
 * `packages/core/__tests__/capabilities/offline/quarantine-api.test.ts`.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readRecord, seedStore, GEOLEAF_DB } from "./helpers/idb.js";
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

const LAYER = layerWith(
    { geometry: "polyline", localFile: true, titled: true },
    "une couche de lignes titrée, à fichier local"
);
/** The property the orphan carries its mark in: the layer's title. */
const TITLE = titleProperty(LAYER);
/** A property value no shipped feature carries: the orphan is found by it, whatever its id. */
const MARK = "E2E-ORPHAN";
const LOCAL_ID = "srv:e2e-gone";
const ENTRY_ID = `update:${LAYER.id}:${LOCAL_ID}`;
const WAIT_MS = 20_000;
/** Two positions inside the profile's extent: the orphan's line. */
const FROM = positionInExtent(0.5, 0.5);
const TO = positionInExtent(0.51, 0.49);

/** What this spec calls on the page. */
type Api = LayersApi & {
    Storage: {
        whenReady(): Promise<void>;
        discardQuarantined(entryId: string, localId: string): Promise<{ ok: boolean }>;
        DB: {
            getLayerFeatureCollection(
                layerId: string
            ): Promise<{ features?: { properties?: Record<string, unknown> | null }[] } | null>;
        };
    };
};

/** Makes the layer read the device before the network — the case where the orphan was drawn. */
async function armOfflineRead(page: Page): Promise<{ served: number }> {
    // On the CONTEXT: the service worker fetches the bundle too, and a page route never sees
    // what it fetches — measured by the witness of `helpers/test.js` (27/09/2026).
    return rewriteBundle(page.context(), (bundle) => {
        // The layer must be on the map right after the boot.
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        const cfg = bundleLayer(bundle, LAYER);
        cfg.offline = { ...(cfg.offline ?? {}), enabled: true };
    });
}

/** Loads the map and waits for the layer to hold features. */
async function loadLayer(page: Page): Promise<void> {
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

test("[offline] une saisie `deletedOnServer` détruite ne reste pas sur la carte", async ({
    page,
}) => {
    const witness = await armOfflineRead(page);
    await page.goto("/");
    await loadLayer(page);
    expect(witness.served, "le bundle servi a été réécrit").toBeGreaterThan(0);

    // The state a server deletion leaves: the entity's local record, still `pending`, and its
    // queue entry set aside with the motive.
    expect(
        await seedStore(page, {
            db: GEOLEAF_DB,
            store: "features",
            records: [
                {
                    layerId: LAYER.id,
                    localId: LOCAL_ID,
                    serverId: "e2e-gone",
                    syncState: "pending",
                    updatedAt: Date.now(),
                    version: null,
                    feature: {
                        type: "Feature",
                        properties: { id: "e2e-gone", [TITLE]: MARK },
                        geometry: {
                            type: "LineString",
                            coordinates: [
                                [FROM.lng, FROM.lat],
                                [TO.lng, TO.lat],
                            ],
                        },
                    },
                },
            ],
        })
    ).toBe(1);
    expect(
        await seedStore(page, {
            db: GEOLEAF_DB,
            store: "outbox",
            records: [
                {
                    seq: 9001,
                    id: ENTRY_ID,
                    layerId: LAYER.id,
                    localId: LOCAL_ID,
                    kind: "update",
                    state: "quarantined",
                    quarantine: "deletedOnServer",
                    attempts: 1,
                    createdAt: Date.now(),
                    baseVersion: null,
                },
            ],
        })
    ).toBe(1);

    // Control: before the destruction, the layer reads the device and DRAWS the entity. Waited
    // for, not sampled: the layer can first be filled from the network when the offline engine
    // wires late, and a sample taken then would say "not drawn" for the wrong reason.
    await page.reload();
    await page.waitForFunction(
        ([id, title, mark]) => {
            const f = (window as EarlyWin<Partial<Api>>).GeoLeaf?.Layers?.getFeatures(id) ?? [];
            return f.some((x) => x.properties?.[title] === mark);
        },
        [LAYER.id, TITLE, MARK] as const,
        { timeout: WAIT_MS }
    );

    const outcome = await page.evaluate(
        async ([id, localId]) => {
            const storage = (window as Win<Api>).GeoLeaf.Storage;
            await storage.whenReady();
            return storage.discardQuarantined(id, localId);
        },
        [ENTRY_ID, LOCAL_ID] as const
    );
    expect(outcome).toEqual({ ok: true });

    // 🛑 THE MAP, NOW — not after a reload. The store went back to the server's truth and the
    // layer kept drawing the entity until the next page load: nothing in the destruction
    // touched it. Seen red on the bundle built before the layer followed the gesture.
    await expect
        .poll(
            () =>
                page.evaluate(
                    ([id, title, mark]) => {
                        const f = (window as Win<Api>).GeoLeaf.Layers.getFeatures(id);
                        return f.some((x) => x.properties?.[title] === mark);
                    },
                    [LAYER.id, TITLE, MARK] as const
                ),
            { message: "une saisie détruite ne reste pas dessinée jusqu'au rechargement" }
        )
        .toBe(false);

    // What the layer loader reads on the next load, asserted where it is decided rather than by
    // sampling a render: the record is gone, and the device no longer serves the entity.
    expect(
        await readRecord<Record<string, unknown>>(page, {
            db: GEOLEAF_DB,
            store: "features",
            key: [LAYER.id, LOCAL_ID],
        }),
        "l'enregistrement local d'une saisie détruite ne reste pas sur l'appareil"
    ).toBeNull();
    const servedByDevice = await page.evaluate(
        async ([id, title, mark]) => {
            const fc = await (window as Win<Api>).GeoLeaf.Storage.DB.getLayerFeatureCollection(id);
            return (fc?.features ?? []).some((x) => x.properties?.[title] === mark);
        },
        [LAYER.id, TITLE, MARK] as const
    );
    expect(servedByDevice, "l'appareil ne sert plus l'entité détruite au chargeur de couches").toBe(
        false
    );
});
