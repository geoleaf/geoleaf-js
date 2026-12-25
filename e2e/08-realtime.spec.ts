// E2E realtime activation + CDN fallback — `realtime-layer` plugin validation:
// bundled GTFS-RT decoder + SSE source.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import type { EarlyWin, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    layerDataPath,
    layerWith,
    positionInExtent,
    rewriteBundle,
} from "./helpers/reference-profile.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// `gtfs-realtime-bindings` lives under the plugin (not hoisted to repo root); resolve
// it from there so the spec can craft real GTFS-RT protobuf payloads in-process.
// require.resolve's `paths` option has no ESM equivalent — createRequire is the tool, not a
// genuine-CJS-target exception.
const require = createRequire(import.meta.url);
const { transit_realtime } = require(
    require.resolve("gtfs-realtime-bindings", {
        paths: [path.join(__dirname, "../packages/plugins/realtime-layer")],
    })
) as GtfsBindings;

/** What this spec uses of `gtfs-realtime-bindings` — the package is not resolvable from here. */
interface GtfsBindings {
    transit_realtime: {
        FeedMessage: {
            fromObject(message: object): object;
            encode(message: object): { finish(): Uint8Array };
        };
    };
}

/** What the realtime plugin reports of a layer. */
interface RealtimeStatus {
    active: boolean;
    source: string;
    lastUpdateAt: number | null;
}

/** What this spec reads on the page. */
interface Api {
    RealtimeLayer?: { getStatus?: (layerId: string) => RealtimeStatus | null };
    GeoJSON?: {
        getLayerData?: (layerId: string) => {
            features?: { properties?: Record<string, unknown> | null }[];
        } | null;
    };
}

/** The same, once the plugin is known to be there. */
interface BootedApi {
    RealtimeLayer: { getStatus(layerId: string): RealtimeStatus };
}

/** The realtime block of a layer, as the bundle carries it. */
type RealtimeBlock = NonNullable<
    NonNullable<import("./helpers/reference-profile.js").LayerConfig["data"]>["realtime"]
>;

/** `window`, with the payload and the stand-in the SSE test lays on it. */
type SseWin = Window & { __SSE_PAYLOAD__?: object; EventSource: unknown };

/** One stop of a crafted feed. */
interface CraftedStop {
    stopId: string;
    delay: number;
    kind?: "departure" | "arrival";
}

/**
 * The layer the profile reads live, on the map right after the boot: polled on a third-party
 * feed, with a local snapshot as its initial load and as its fallback.
 */
const LIVE = layerWith(
    { live: true, localFile: true, atBoot: true },
    "une couche lue en direct, à instantané local, montrée au démarrage"
);

/** The host of the live feed that layer polls. */
const LIVE_HOST = (() => {
    const url = LIVE.data?.realtime?.url;
    if (!url) throw new Error("la couche en direct du profil de référence ne déclare aucun flux");
    return new URL(url).hostname;
})();

/** Somewhere in the profile's extent, for the two forged stops. */
const SPOT = positionInExtent(0.5, 0.5);

test.use({ baseURL: baseURL("core") });

// ⚠️ WHAT THESE TESTS RIDE ON.
//
//   • The 3 live-feed / SSE tests run on the reference profile's own live layer
//     (a worldwide third-party feed, polling + fallback snapshot), asked for by
//     capability and never named.
//   • The GTFS-RT tests run on a fixture forged right here: they re-declare in
//     flight the realtime block of a layer of the served bundle, serve a crafted
//     protobuf in its place, and thus exercise the BUNDLED decoder in a real
//     browser. No SHIPPED profile carries a GTFS-RT feed. ⚠️ The refusal
//     to put one in a shipped profile still stands: any profile not
//     `_`-prefixed ships in the deployed variants, hence in production.
//     🛑 The third of those tests was NOT re-armed: its subject was the
//     removed profile's configuration file. Replacing it with the same
//     assertion on the fixture would attest only to the fixture. Full motive
//     where it used to live.

/**
 * Boot loads the active profile from `sessionStorage['gl-selected-profile']`.
 * Prime it before the first navigation so the target profile is used.
 */
async function selectProfile(page: Page, profileId: string): Promise<void> {
    await page.addInitScript((id) => {
        try {
            sessionStorage.setItem("gl-selected-profile", id);
        } catch (e) {
            console.warn("[e2e] sessionStorage unavailable:", e);
        }
    }, profileId);
}

// ── Bundled-decode helpers (GTFS-RT scenarios) ───────────────────────────────

/** Encode a real GTFS-RT TripUpdate FeedMessage. `stops`: {stopId, delay, kind?}. */
function craftGtfsFeed(stops: CraftedStop[]): Buffer {
    const entity = stops.map((s, i) => ({
        id: `e${i + 1}`,
        tripUpdate: {
            trip: { tripId: `T${i + 1}` },
            stopTimeUpdate: [{ stopId: s.stopId, [s.kind || "departure"]: { delay: s.delay } }],
        },
    }));
    const msg = transit_realtime.FeedMessage.fromObject({
        header: { gtfsRealtimeVersion: "2.0", incrementality: 0, timestamp: 0 },
        entity,
    });
    return Buffer.from(transit_realtime.FeedMessage.encode(msg).finish());
}

// ── What the GTFS-RT tests no longer use, and why it is REMOVED ──────────────────────
//
// A station set and a demonstration-profile router lived here, tailored to a
// removed profile. The tests that used them no longer do: the GTFS-RT fixture
// is forged above, against the bundle actually served. Keeping them "just in
// case" would have left dead harness whose only attestation was its own
// presence.

const EMPTY_FC = { type: "FeatureCollection", features: [] };

/**
 * Feature collection whose `stop_id`s match the crafted GTFS-RT feed.
 *
 * A GTFS-RT feed patches PROPERTIES on features the layer already holds — it never carries
 * geometry. Without a base layer whose ids line up, a perfectly decoded feed applies zero
 * update and the test would pass for the wrong reason.
 */
const GTFS_BASE_FC = {
    type: "FeatureCollection",
    features: [
        {
            type: "Feature",
            properties: { stop_id: "87391003", label: "Arrêt A" },
            geometry: { type: "Point", coordinates: [SPOT.lng, SPOT.lat] },
        },
        {
            type: "Feature",
            properties: { stop_id: "87391102", label: "Arrêt B" },
            geometry: { type: "Point", coordinates: [SPOT.lng + 0.01, SPOT.lat + 0.01] },
        },
    ],
};

/**
 * Boots a DELIVERED profile whose realtime layer is re-declared, in flight, as a GTFS-RT feed.
 *
 * ## Why the fixture is forged here and not put in a profile
 *
 * These tests exist to keep the protobuf decode path covered in a real browser. They used to
 * ride on a demonstration profile that was removed, and their designated replacement never
 * carried a real-time feed — so "reactivate them" had no target, whatever the profile.
 *
 * 🛑 **Putting a transport feed in a delivered profile was the wrong fix, and it was refused for
 * a good reason**: every profile under `profiles/` that is not `_`-prefixed ships in the
 * deployed variants, so the fixture would travel to production with no business meaning. Forging
 * it in the test keeps the coverage and ships nothing.
 *
 * ⚠️ **The patch is applied to the SERVED bundle, not to a copy of it.** The test fetches the
 * real `profile-bundle.json`, rewrites one layer's realtime block, and serves the result. A
 * hand-written bundle would be a second source of truth: it would keep passing after the real
 * one changed shape, which is the tautology these very tests are meant to avoid.
 *
 * @param page - Playwright page.
 * @param opts.fallbackBody - Bytes served as the profile-relative `.pb`; `null` serves an empty
 *                            (header-only) feed, which must decode cleanly and apply nothing.
 * @param opts.fallbackStatus - HTTP status for the `.pb`, to exercise the failure path.
 */
async function routeGtfsFixture(
    page: Page,
    {
        fallbackBody = null,
        fallbackStatus = 200,
    }: { fallbackBody?: Buffer | null; fallbackStatus?: number } = {}
): Promise<void> {
    const PB = `layers/${LIVE.id}/data/fixture_gtfsrt.pb`;

    await rewriteBundle(page, (bundle) => {
        // `bundleLayer` throws when the layer is missing — it refuses to serve a bundle we did
        // not manage to patch: a silently unpatched fixture would run the JSON decoder and the
        // test would prove nothing.
        const cfg = bundleLayer(bundle, LIVE);
        cfg.data = {
            ...cfg.data,
            realtime: {
                enabled: true,
                source: "polling",
                // Aborted below — the point of the scenario is the FALLBACK path.
                url: "https://gtfs-rt.fixture.invalid/feed.pb",
                intervalMs: 2000,
                decoder: "gtfs-rt",
                updateMode: "upsert",
                idField: "stop_id",
                mapping: { idField: "stop_id" },
                fallbackUrl: PB,
            } as RealtimeBlock,
            file: "fixture_gtfsrt.geojson",
        };
    });

    await page.route(
        (u) => u.href.includes("gtfs-rt.fixture.invalid"),
        (r) => r.abort("failed")
    );

    await page.route(
        (u) => u.href.includes("fixture_gtfsrt.geojson"),
        (r) =>
            r.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify(GTFS_BASE_FC),
            })
    );

    await page.route(
        (u) => u.href.includes("fixture_gtfsrt.pb"),
        (r) =>
            r.fulfill({
                status: fallbackStatus,
                contentType: "application/octet-stream",
                body: fallbackBody ?? craftGtfsFeed([]),
            })
    );

    await page.route(
        (u) => /data\.geopf\.fr|basemaps\.cartocdn\.com|server\.arcgisonline\.com/.test(u.href),
        (r) => r.abort("failed")
    );
}

/** Capture console + page errors into a growing array. */
function captureConsole(page: Page): string[] {
    const logs: string[] = [];
    page.on("console", (m) => logs.push(`${m.type()}: ${m.text()}`));
    page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
    return logs;
}

/**
 * Errors that are artifacts of the headless harness, not plugin defects:
 *  - SW registration fails because `serviceWorkers: 'block'` is set;
 *  - basemap tiles/styles fail because their remote hosts are routed off.
 */
function blockingErrors(logs: string[]): string[] {
    return logs
        .filter((l) => /^error:|^pageerror:/.test(l))
        .filter(
            (l) =>
                !/SWRegister|Service Worker|serviceworker/i.test(l) &&
                !/cartocdn|arcgisonline|data\.geopf\.fr|ERR_FAILED|Failed to load resource|AJAXError/i.test(
                    l
                )
        );
}

test.describe("08-realtime", () => {
    test("the live polled layer is active after boot", async ({ page }) => {
        await selectProfile(page, REFERENCE_PROFILE);
        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });

        // Allow polling boot + first fetch to complete
        await page.waitForTimeout(3500);

        const status = await page.evaluate((layerId) => {
            const api = (window as EarlyWin<Api>).GeoLeaf?.RealtimeLayer;
            return api?.getStatus?.(layerId) ?? null;
        }, LIVE.id);
        expect(status).not.toBeNull();
        expect(status?.active).toBe(true);
        expect(status?.source).toBe("polling");
    });

    test("fallback snapshot is served when primary URL is blocked", async ({ page }) => {
        await selectProfile(page, REFERENCE_PROFILE);
        // Realtime boots from REGISTERED layers (`bootFromProfile` → `GeoJSON.getAllLayers()`),
        // so the layer's initial load MUST succeed or no realtime source is ever started
        // (`loader/profile.ts` catches and returns null → the layer never reaches
        // `state.layers`) and the scenario under test is not reproduced at all.
        //
        // ⚠️ The boot reads the layer's LOCAL snapshot; the third-party feed only
        // serves the live path. The test's invariant: the layer
        // must start from 0 entities, otherwise `featureCount > 0` would be
        // true from boot on and would STOP DISCRIMINATING. The counter thus
        // sits on the local path — 1st hit (layer load) = EMPTY
        // FeatureCollection, next hits (the PollingSource's fallback, aiming at
        // the same file) = real body — and the live feed is cut without a counter.
        //
        // 🛑 Both routes on the CONTEXT: the service worker fetches too, and a page route never
        // sees what it fetches — measured by the witness of `helpers/test.js` (27/09/2026), on
        // the snapshot. A worker reaching the REAL live feed would fill the layer, and the
        // assertion below would pass with no fallback at all.
        await page.context().route(`**${LIVE_HOST}/**`, (route) => route.abort("failed"));

        let snapshotHits = 0;
        await page.context().route(`**${layerDataPath(LIVE)}`, (route) => {
            snapshotHits += 1;
            return snapshotHits === 1
                ? route.fulfill({
                      status: 200,
                      contentType: "application/json",
                      body: JSON.stringify(EMPTY_FC),
                  })
                : route.continue();
        });

        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });

        // Give the polling source time to hit the primary, fail, and fall back
        await page.waitForTimeout(4000);

        const featureCount = await page.evaluate((layerId) => {
            const gj = (window as EarlyWin<Api>).GeoLeaf?.GeoJSON;
            const data = gj?.getLayerData?.(layerId);
            return data?.features?.length ?? 0;
        }, LIVE.id);
        // The layer started from 0 entities (1st response = empty
        // FeatureCollection): whatever it holds can only come from the fallback
        // snapshot served by the PollingSource.
        expect(featureCount).toBeGreaterThan(0);
        // …and the fallback was indeed asked for: without it, a count above zero says nothing
        // of where the entities came from.
        expect(snapshotHits, "le repli n'a jamais été demandé").toBeGreaterThanOrEqual(2);
    });

    // ── The test with no subject left, and why it is not "re-armed" ──────────────────
    //
    // A third test lived here: it read the configuration file of a layer of
    // the removed DEMONSTRATION profile, and checked it did announce a
    // realtime feed and its fallback. Its subject was a file, and that file no
    // longer exists.
    //
    // 🛑 It is NOT replaced by the same assertion on the fixture below, and the
    // refusal is the point: the fixture is written three functions up, in this
    // very file. A test affirming it conform would attest only to itself —
    // exactly the configuration this repo has already paid for, "green tests
    // attest to removed APIs because their oracle is their own fixture". What
    // it verified for real — that a layer schema ACCEPTS a GTFS-RT realtime
    // block — is verified against the schema, not in a browser.
    //
    // The TWO tests that follow do guard something no other level guards: real
    // protobuf decoding, in the real bundle, in a real browser.

    // Scope restricted TO THE TWO GTFS-RT TESTS, not the file: the other three
    // pass without this setting, and extending it to them would change their
    // environment without necessity. A global setting one can no longer
    // attribute is a setting one no longer dares remove.
    test.describe("GTFS-RT (fixture forgée, décodeur embarqué)", () => {
        test.use({ serviceWorkers: "block" });

        test("GTFS-RT: bundled decoder patches the layer from a real protobuf fallback", async ({
            page,
        }) => {
            const logs = captureConsole(page);
            await selectProfile(page, REFERENCE_PROFILE);
            // Crafted feed: stop 87391003 → +300 s (departure), stop 87391102 → −60 s (arrival).
            await routeGtfsFixture(page, {
                fallbackBody: craftGtfsFeed([
                    { stopId: "87391003", delay: 300, kind: "departure" },
                    { stopId: "87391102", delay: -60, kind: "arrival" },
                ]),
            });

            await page.goto("/");
            await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });

            // Fallback path runs (primary aborted) → the BUNDLED decoder produces updates.
            await expect
                .poll(() => logs.some((l) => l.includes("using fallback snapshot")), {
                    timeout: 15000,
                })
                .toBe(true);
            // Read on the layer itself: a snapshot does not date the feed, `lastUpdateAt` is the
            // last answer of the live source.
            await expect
                .poll(
                    async () =>
                        page.evaluate(
                            (layerId) =>
                                (window as EarlyWin<Api>).GeoLeaf?.GeoJSON?.getLayerData?.(
                                    layerId
                                )?.features?.map((f) => f.properties?.["delay"]),
                            LIVE.id
                        ),
                    { timeout: 15000 }
                )
                .toEqual([300, -60]);

            const status = await page.evaluate(
                (layerId) => (window as Win<BootedApi>).GeoLeaf.RealtimeLayer.getStatus(layerId),
                LIVE.id
            );
            expect(status.active).toBe(true);
            expect(status.source).toBe("polling");
            expect(status.lastUpdateAt).toBeNull();

            // The decode really happened: no swallowed interop fault behind the green.
            expect(logs.filter((l) => /\[gtfs-rt\] Failed to decode/i.test(l))).toHaveLength(0);
            expect(blockingErrors(logs)).toHaveLength(0);
        });

        test("GTFS-RT: a profile-relative .pb fallback resolves and decodes cleanly (header-only)", async ({
            page,
        }) => {
            // Regression guard, and it is the reason this test survived its profile: the polling
            // source resolves a profile-relative `fallbackUrl` against the ACTIVE PROFILE base
            // path, not page-relative — the latter 404'd. A header-only feed (0 entity) must be
            // fetched and decoded without error, and must apply NO update: that second half is
            // what distinguishes "decoded an empty feed" from "never decoded anything".
            const logs = captureConsole(page);
            await selectProfile(page, REFERENCE_PROFILE);
            await routeGtfsFixture(page, { fallbackBody: craftGtfsFeed([]) });

            await page.goto("/");
            await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });

            await expect
                .poll(() => logs.some((l) => l.includes("using fallback snapshot")), {
                    timeout: 15000,
                })
                .toBe(true);
            expect(
                logs.filter((l) => /\[realtime-layer\]\[polling\]\[fallback\].*HTTP 404/i.test(l))
            ).toHaveLength(0);

            const status = await page.evaluate(
                (layerId) => (window as Win<BootedApi>).GeoLeaf.RealtimeLayer.getStatus(layerId),
                LIVE.id
            );
            expect(status.active).toBe(true);
            expect(status.source).toBe("polling");
            expect(status.lastUpdateAt).toBeNull(); // header-only feed → 0 entity → no update applied
            expect(logs.filter((l) => /\[gtfs-rt\] Failed to decode/i.test(l))).toHaveLength(0);
            expect(blockingErrors(logs)).toHaveLength(0);
        });
    });

    test("SSE: bundled EventSource source applies a decoded FeatureCollection", async ({
        page,
    }) => {
        const logs = captureConsole(page);

        // Deterministic SSE: a fake EventSource emits one message; no real stream.
        await page.addInitScript(() => {
            (window as SseWin).__SSE_PAYLOAD__ = {
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        properties: { id: "sse-1", name: "SSE Point" },
                        geometry: { type: "Point", coordinates: [1, 1] },
                    },
                ],
            };
            class FakeEventSource {
                url: string;
                onmessage: ((event: { data: string }) => void) | null;
                onerror: (() => void) | null;
                readyState: number;
                constructor(url: string) {
                    this.url = url;
                    this.onmessage = null;
                    this.onerror = null;
                    this.readyState = 1;
                    setTimeout(() => {
                        if (this.onmessage)
                            this.onmessage({
                                data: JSON.stringify((window as SseWin).__SSE_PAYLOAD__),
                            });
                    }, 80);
                }
                close() {}
                addEventListener() {}
                removeEventListener() {}
            }
            (window as SseWin).EventSource = FakeEventSource;
        });
        await selectProfile(page, REFERENCE_PROFILE);

        // Inject an SSE realtime block onto the live layer via the profile bundle.
        //
        // ⚠️ THROUGH `rewriteBundle`, as `routeGtfsFixture` above and for the same reason: the
        // kernel requests the bundle as `profile-bundle.json?t=<fingerprint>`
        // (`profile-loader.ts`), and Playwright ANCHORS a string glob. A glob without the
        // trailing wildcard stops matching in silence, since a route that never fires raises
        // nothing. Gated by `scripts/check-e2e-route-glob.cjs`.
        //
        // 🛑 The three routes of this test sit on the CONTEXT: the service worker is on here, it
        // fetches the basemap's tiles itself, and a page route never sees what it fetches.
        await rewriteBundle(page.context(), (bundle) => {
            // `bundleLayer` throws when the layer is missing: it refuses to serve a bundle we
            // did not manage to patch. An unpatched bundle keeps the profile's own
            // `source: "polling"`, and the assertion below then fails 12 s and three files
            // away from its cause.
            const cfg = bundleLayer(bundle, LIVE);
            cfg.data = {
                ...cfg.data,
                realtime: {
                    enabled: true,
                    source: "sse",
                    decoder: "json",
                    url: "http://sse.test/stream",
                    updateMode: "replace",
                    idField: "id",
                } as RealtimeBlock,
            };
        });
        await page.context().route(
            (u) => u.href.includes(LIVE_HOST),
            (r) =>
                r.fulfill({
                    status: 200,
                    contentType: "application/json",
                    body: JSON.stringify(EMPTY_FC),
                })
        );
        await page.context().route(
            (u) => /data\.geopf\.fr|basemaps\.cartocdn\.com|server\.arcgisonline\.com/.test(u.href),
            (r) => r.abort("failed")
        );

        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });

        await expect
            .poll(
                async () =>
                    page.evaluate(
                        (layerId) =>
                            (window as EarlyWin<Api>).GeoLeaf?.RealtimeLayer?.getStatus?.(layerId)
                                ?.source ?? null,
                        LIVE.id
                    ),
                { timeout: 12000 }
            )
            .toBe("sse");
        // ⚠️ Polled on the SSE ROW, not on a non-zero count: the layer boots from its local
        // snapshot, so a count is above zero before the stream says anything — measured once
        // under the full suite's load, `features[0]` was a snapshot entity (27/09/2026).
        await expect
            .poll(
                async () =>
                    page.evaluate((layerId) => {
                        const f = (window as EarlyWin<Api>).GeoLeaf?.GeoJSON?.getLayerData?.(
                            layerId
                        )?.features?.[0];
                        return f
                            ? {
                                  id: f.properties?.["_realtimeId"] ?? f.properties?.["id"],
                                  name: f.properties?.["name"],
                              }
                            : null;
                    }, LIVE.id),
                { timeout: 12000 }
            )
            .toMatchObject({ id: "sse-1", name: "SSE Point" });
        expect(blockingErrors(logs)).toHaveLength(0);
    });
});
