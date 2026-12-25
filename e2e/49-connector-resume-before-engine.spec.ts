/**
 * e2e/49 — a session renewed BEFORE the offline engine is wired still brings the queue back.
 *
 * 🛑 THE ORDER OF A REAL BOOT. A host configures the connector before `GeoLeaf.boot()` — the
 * application shell does exactly that with `window.GEOLEAF_DEV_CONNECTOR`, which `init.js`
 * reads before preloading the profile's plugins. An expired session is renewed at that moment,
 * and `token-refreshed` reaches the queue resume while `GeoLeaf.Storage` has no engine yet: its
 * two gestures answer `engineUnavailable`. The capture a previous session set aside under
 * `authRequired` then stayed quarantined — the core's arming pass replays `pending` and
 * `failed`, never a quarantine.
 *
 * ⚠️ TWO LOADS. The first seeds what a previous session left: the capture set aside, and an
 * expired token. The second is the next morning, configured before boot.
 *
 * ⚠️ THE WITNESS OF THE ORDER is the core's own warning, « offline engine not wired », which
 * `Storage.requeueAll` prints while the engine is not wired. Without it, a green would say
 * nothing about this case: a renewal after boot resumes the queue anyway.
 *
 * Service Workers are blocked: every request this spec fills is routed, and a worker would
 * serve the profile's `GET`s past the routes.
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readStore, seedStore, GEOLEAF_DB } from "./helpers/idb.js";
import { seedConnectorToken } from "./helpers/connector.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { EarlyCoreMapApi, EarlyWin } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    layerWith,
    positionInExtent,
    rewriteBundle,
    titleProperty,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** The layer made writable: any layer the profile reads from a local file will do. */
const LAYER = layerWith(
    { geometry: "polyline", localFile: true, titled: true },
    "une couche de lignes titrée, à fichier local"
);
/** The one property the layer's writes carry: its title. */
const TITLE = titleProperty(LAYER);
/** Where the seeded entities sit: inside the profile's extent, on no feature of it. */
const SPOT = positionInExtent(0.5, 0.5);
const BASE = "https://backend.test";
const ENDPOINT = `${BASE}/rows`;
const AUTH = `${BASE}/auth`;
// Dotted values, so the connector's "static token" heuristic stays quiet.
const STORED = "eyJzdG9yZWQ.payload.sig";
const RENEWED = "eyJyZW5ld2Vk.payload.sig";
const PULLED_AT = "2026-09-01T08:00:00+00:00";
const WRITTEN_AT = "2026-09-01T11:00:00+00:00";
const ASIDE = { seq: 101, id: `update:${LAYER.id}:srv:a1`, localId: "srv:a1" };

/** What this spec reads on the page, before and after the boot. */
interface Api extends EarlyCoreMapApi {
    Storage?: { whenReady?: () => Promise<unknown> };
}

/** `window` with the configuration the application shell reads before booting. */
type ShellWindow = Window &
    typeof globalThis & {
        GEOLEAF_DEV_CONNECTOR?: { baseUrl: string; auth: { endpoint: string } };
    };

/** What the fake servers received, and the witness of the rewritten bundle. */
interface Seen {
    renewals: number;
    sent: { method: string; authorization: string | undefined }[];
    rewritten: { served: number };
}

/** An entry of the outbox, reduced to what this spec reads. */
interface OutboxEntry {
    id: string;
}

/**
 * Makes the layer writable — the drain refuses a layer without a write target — and answers
 * the renewal and the write.
 */
async function routeServers(context: BrowserContext): Promise<Seen> {
    const seen: Seen = { renewals: 0, sent: [], rewritten: { served: 0 } };
    seen.rewritten = await rewriteBundle(context, (bundle) => {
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
    await context.route(`${AUTH}/refresh**`, async (route) => {
        seen.renewals += 1;
        await route.fulfill({ json: { token: RENEWED, expiresIn: 3600 } });
    });
    await context.route(`${ENDPOINT}**`, async (route) => {
        const request = route.request();
        seen.sent.push({
            method: request.method(),
            authorization: (await request.allHeaders())["authorization"],
        });
        await route.fulfill({
            json: [{ id: "a1", [TITLE]: "vu", updated_at: WRITTEN_AT }],
        });
    });
    return seen;
}

/** Seeds the entity and its set-aside entry, as a tour whose session died leaves them. */
async function seedSetAsideCapture(page: Page): Promise<void> {
    const feature = {
        layerId: LAYER.id,
        localId: ASIDE.localId,
        serverId: "a1",
        syncState: "pending",
        updatedAt: Date.now(),
        version: { kind: "timestamp", value: PULLED_AT },
        feature: {
            type: "Feature",
            properties: { id: "a1", [TITLE]: "a1" },
            geometry: { type: "Point", coordinates: [SPOT.lng, SPOT.lat] },
        },
    };
    expect(await seedStore(page, { db: GEOLEAF_DB, store: "features", records: [feature] })).toBe(
        1
    );
    const entry = {
        seq: ASIDE.seq,
        id: ASIDE.id,
        layerId: LAYER.id,
        localId: ASIDE.localId,
        kind: "update",
        state: "quarantined",
        quarantine: "authRequired",
        attempts: 1,
        createdAt: Date.now(),
        baseVersion: { kind: "timestamp", value: PULLED_AT },
    };
    expect(await seedStore(page, { db: GEOLEAF_DB, store: "outbox", records: [entry] })).toBe(1);
}

test("[connector] une session renouvelée avant le câblage du moteur remet quand même la file en route", async ({
    page,
    context,
}) => {
    const seen = await routeServers(context);

    // ── Day one: what a previous session left behind ─────────────────────────────────────
    await page.goto("/");
    await page.waitForFunction(
        () =>
            (window as EarlyWin<Api>).GeoLeaf?.Storage?.whenReady?.().then(
                () => true,
                () => false
            ),
        null,
        { timeout: 30000 }
    );
    await seedSetAsideCapture(page);
    await seedConnectorToken(page, { baseUrl: BASE, token: STORED, expiresAt: Date.now() - 60000 });

    // ── The next morning: configured BEFORE boot, the session expired overnight ────────────
    const warnings: string[] = [];
    page.on("console", (message) => {
        if (message.type() === "warning") warnings.push(message.text());
    });
    await page.addInitScript(
        ({ baseUrl, endpoint }) => {
            (window as ShellWindow).GEOLEAF_DEV_CONNECTOR = { baseUrl, auth: { endpoint } };
        },
        { baseUrl: BASE, endpoint: AUTH }
    );
    await page.reload();
    await page.waitForFunction(
        () => !!(window as EarlyWin<Api>).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.(),
        null,
        { timeout: 30000 }
    );

    // The layer is writable only by the rewrite: a bundle served as shipped would prove nothing.
    expect(seen.rewritten.served, "the served bundle was rewritten").toBeGreaterThan(0);

    // THE WITNESS FIRST: the renewal happened while the engine was not wired yet. Without it,
    // the subject below would pass or fail on a case this spec does not claim to test.
    expect(seen.renewals).toBe(1);
    expect(
        warnings.some((w) => w.includes("offline engine not wired")),
        "la session a été renouvelée après le câblage du moteur : ce n'est pas le cas éprouvé"
    ).toBe(true);

    // THE SUBJECT: the capture left the quarantine and was sent, with the renewed session.
    await expect.poll(() => seen.sent.length, { timeout: 30000 }).toBeGreaterThan(0);
    expect(seen.sent[0]?.authorization).toBe(`Bearer ${RENEWED}`);
    await expect
        .poll(
            async () => {
                const rows = await readStore<OutboxEntry>(page, {
                    db: GEOLEAF_DB,
                    store: "outbox",
                });
                return rows.filter((r) => r.id === ASIDE.id).length;
            },
            { timeout: 15000 }
        )
        .toBe(0);
});
