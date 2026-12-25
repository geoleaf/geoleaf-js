// E2E: 48 — the host's token reaches every loading path, not only `window.fetch`.
//
// A map loads by three routes the page's `fetch` never sees whole: the GeoJSON worker (a
// dedicated worker, fed by a header hook the core reads), the vector tiles MapLibre fetches in
// its own worker (fed by `transformRequest`), and the PMTiles archive the `pmtiles` library
// reads through the main thread's global `fetch`, with a `Range` header carried by a `Headers`
// object. In `getToken` mode the token belongs to the host and is PULLED at each request; this
// spec proves it arrives on all three, is re-read after the host rotates it, and that a host
// that cannot produce one (no network) breaks none of them. The archive is also proven in
// `auth.endpoint` mode, where it carried no token either.
//
// Routing measured before writing, Service Worker blocked: `page.route` sees all three — see
// `helpers/connector.js`. A cut network is an ABORTED route, not `setOffline` alone.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { withOffline } from "./helpers/offline.js";
import { bootWithoutServiceWorker, seedConnectorToken } from "./helpers/connector.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { askForConnector, positionInExtent } from "./helpers/reference-profile.js";

/** The connector's configuration, in the two modes this spec uses. */
interface ConnectorConfig {
    baseUrl: string;
    getToken?: () => Promise<string>;
    auth?: { endpoint: string };
}

/** What this spec calls on the page. */
interface Api extends CoreMapApi {
    Connector: { configure(config: ConnectorConfig): Promise<unknown> };
    Layers: { create(definition: { id: string; label: string; url: string }): unknown };
}

/** `window` with the host's token, the worker header hook and the two witnesses of the spec. */
type HostWindow = Win<Api> & {
    __hostToken: string;
    __hookCalls: string[];
    __mainFetch: string[];
    __GEOLEAF_WORKER_HEADERS_HOOK__: (url: string, caps: unknown) => unknown;
};

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const BASE = "https://api.geoleaf-e2e.test";
const HOST_TOKEN = "host.tok.1";
const ROTATED = "host.tok.2";
const STORED = "eyJzdG9yZWQ.payload.sig";
// Somewhere in the profile's extent: where the point lies is not this spec's subject.
const SOMEWHERE = positionInExtent(0.5, 0.5);
const FEATURES = JSON.stringify({
    type: "FeatureCollection",
    features: [
        {
            type: "Feature",
            geometry: { type: "Point", coordinates: [SOMEWHERE.lng, SOMEWHERE.lat] },
            properties: { name: "p" },
        },
    ],
});

/**
 * Every request made to the protected origin, in arrival order — and whether the network is
 * cut. The spec flips `cut`; the handler reads it at request time.
 */
interface Protected {
    cut: boolean;
    seen: { url: string; authorization: string | null; range: string | null }[];
}

async function routeProtected(page: Page): Promise<Protected> {
    const state: Protected = { cut: false, seen: [] };
    await page.route(`${BASE}/**`, async (route) => {
        const request = route.request();
        const url = request.url();
        state.seen.push({
            url,
            authorization: request.headers()["authorization"] ?? null,
            range: request.headers()["range"] ?? null,
        });
        if (state.cut) return route.abort("internetdisconnected");
        if (url.includes(".geojson"))
            return route.fulfill({
                status: 200,
                contentType: "application/geo+json",
                body: FEATURES,
            });
        if (url.includes("/tiles/"))
            return route.fulfill({
                status: 200,
                contentType: "application/x-protobuf",
                body: Buffer.alloc(0),
            });
        if (url.includes(".pmtiles"))
            return route.fulfill({
                status: 200,
                contentType: "application/octet-stream",
                body: Buffer.alloc(64),
            });
        return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });
    return state;
}

const seenFor = (state: Protected, fragment: string) =>
    state.seen.filter((s) => s.url.includes(fragment));

/**
 * Configures the connector in `getToken` mode with an ASYNCHRONOUS provider reading
 * `window.__hostToken` — the shape of an identity SDK. With `rejectOffline`, the provider
 * rejects while `navigator.onLine` is false, as a host whose own session is unreachable.
 *
 * Then installs two witnesses: the worker header hook is wrapped (calls recorded), and so is
 * the page's `fetch` (requests to the protected origin recorded) — together they tell a load
 * the worker carried from one the main thread did.
 */
async function configureHostToken(page: Page, opts: { rejectOffline?: boolean } = {}) {
    await page.evaluate(
        async ({ baseUrl, token, rejectOffline }) => {
            const w = window as HostWindow;
            w.__hostToken = token;
            await w.GeoLeaf.Connector.configure({
                baseUrl,
                getToken: async () => {
                    if (rejectOffline && !navigator.onLine)
                        throw new Error("host session unreachable");
                    return w.__hostToken;
                },
            });
            const hook = w.__GEOLEAF_WORKER_HEADERS_HOOK__;
            w.__hookCalls = [];
            w.__GEOLEAF_WORKER_HEADERS_HOOK__ = (url: string, caps: unknown) => {
                w.__hookCalls.push(url);
                return hook(url, caps);
            };
            const patched = w.fetch;
            w.__mainFetch = [];
            w.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
                const url =
                    typeof input === "string"
                        ? input
                        : input instanceof URL
                          ? input.href
                          : input.url;
                if (url.startsWith(baseUrl)) w.__mainFetch.push(url);
                return patched(input, init);
            };
        },
        { baseUrl: BASE, token: HOST_TOKEN, rejectOffline: !!opts.rejectOffline }
    );
}

/**
 * Loads a GeoJSON layer from the protected origin through the real loader. A failed load is
 * swallowed here, so that it cannot surface as an unhandled rejection the spec would misread.
 */
async function createLayer(page: Page, name: string) {
    await page.evaluate(
        ({ id, url }) => {
            void Promise.resolve(
                (window as Win<Api>).GeoLeaf.Layers.create({ id, label: id, url })
            ).catch(() => undefined);
        },
        { id: `host-${name}`, url: `${BASE}/layers/${name}.geojson` }
    );
}

/**
 * Adds a vector-tile source and a layer drawing it, both under the protected origin.
 */
async function addTileSource(page: Page, kind: "tiles" | "pmtiles") {
    await page.evaluate(
        ({ base, kind }) => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const source =
                kind === "pmtiles"
                    ? { type: "vector" as const, url: `pmtiles://${base}/archive.pmtiles` }
                    : {
                          type: "vector" as const,
                          tiles: [`${base}/tiles/{z}/{x}/{y}.pbf`],
                          minzoom: 0,
                          maxzoom: 14,
                      };
            map.addSource(`host-${kind}`, source);
            map.addLayer({
                id: `host-${kind}-line`,
                type: "line",
                source: `host-${kind}`,
                "source-layer": "probe",
            });
        },
        { base: BASE, kind }
    );
}

test.describe("48-connector-host-token-paths", () => {
    test.beforeEach(async ({ page }) => {
        await askForConnector(page);
        await page.route("**/connector.local.js*", (route) =>
            route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
        );
    });

    test("une couche GeoJSON chargée par l'ouvrier porte le jeton de l'hôte", async ({ page }) => {
        const state = await routeProtected(page);
        await bootWithoutServiceWorker(page);
        await configureHostToken(page);

        await createLayer(page, "worker");
        await expect.poll(() => seenFor(state, "/layers/worker.geojson").length).toBeGreaterThan(0);

        // The witness: the WORKER carried this load — the hook was asked, the main thread was not.
        const witness = await page.evaluate(() => ({
            hook: (window as HostWindow).__hookCalls,
            main: (window as HostWindow).__mainFetch,
        }));
        expect(witness.hook).toContain(`${BASE}/layers/worker.geojson`);
        expect(witness.main).not.toContain(`${BASE}/layers/worker.geojson`);

        expect(seenFor(state, "/layers/worker.geojson")[0]?.authorization).toBe(
            `Bearer ${HOST_TOKEN}`
        );
    });

    test("une tuile vectorielle porte le jeton de l'hôte", async ({ page }) => {
        const state = await routeProtected(page);
        await bootWithoutServiceWorker(page);
        await configureHostToken(page);

        await addTileSource(page, "tiles");
        await expect.poll(() => seenFor(state, "/tiles/").length).toBeGreaterThan(0);

        expect([...new Set(seenFor(state, "/tiles/").map((s) => s.authorization))]).toEqual([
            `Bearer ${HOST_TOKEN}`,
        ]);
    });

    test("une archive PMTiles porte le jeton de l'hôte, et garde son en-tête Range", async ({
        page,
    }) => {
        const state = await routeProtected(page);
        await bootWithoutServiceWorker(page);
        await configureHostToken(page);

        await addTileSource(page, "pmtiles");
        await expect.poll(() => seenFor(state, "/archive.pmtiles").length).toBeGreaterThan(0);

        const first = seenFor(state, "/archive.pmtiles")[0];
        expect(first?.range, "the Range header was lost on the way").toMatch(/^bytes=0-/);
        expect(first?.authorization).toBe(`Bearer ${HOST_TOKEN}`);
    });

    test("mode auth.endpoint : une archive PMTiles porte le jeton stocké", async ({ page }) => {
        const state = await routeProtected(page);
        await bootWithoutServiceWorker(page);
        await seedConnectorToken(page, {
            baseUrl: BASE,
            token: STORED,
            expiresAt: Date.now() + 3600 * 1000,
        });
        await page.evaluate(
            (baseUrl) =>
                (window as Win<Api>).GeoLeaf.Connector.configure({
                    baseUrl,
                    auth: { endpoint: `${baseUrl}/auth` },
                }),
            BASE
        );

        await addTileSource(page, "pmtiles");
        await expect.poll(() => seenFor(state, "/archive.pmtiles").length).toBeGreaterThan(0);

        const first = seenFor(state, "/archive.pmtiles")[0];
        expect(first?.range, "the Range header was lost on the way").toMatch(/^bytes=0-/);
        expect(first?.authorization).toBe(`Bearer ${STORED}`);
    });

    test("un jeton que l'hôte fait tourner (401) est relu à la requête suivante, ouvrier et tuiles", async ({
        page,
    }) => {
        const state = await routeProtected(page);
        await bootWithoutServiceWorker(page);
        await configureHostToken(page);

        await addTileSource(page, "tiles");
        await expect.poll(() => seenFor(state, "/tiles/").length).toBeGreaterThan(0);

        // The host rotated its token after a 401 — nothing tells the connector, and nothing must.
        await page.evaluate((token) => {
            (window as HostWindow).__hostToken = token;
        }, ROTATED);
        const mark = state.seen.length;

        // NEW tiles: MapLibre never replays the ones it already has.
        await page.evaluate(() => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            map.jumpTo({ zoom: Math.min(map.getZoom() + 3, 13) });
        });
        await createLayer(page, "rotated");

        // Judged: the tiles of a zoom level the route had NOT seen before the rotation.
        // MapLibre asked for those after it, by construction. ⚠️ This test used to judge the
        // LAST tile the route saw, and it was unstable under load: a tile requested before
        // the rotation can reach the route after the new ones, and it carries the token it
        // left with — rightly. The order of arrival says nothing about the order of asking;
        // the zoom level does.
        const zoomOf = (url: string) => /\/tiles\/(\d+)\//.exec(url)?.[1];
        const zoomsBefore = new Set(state.seen.slice(0, mark).map((s) => zoomOf(s.url)));
        const freshTiles = () =>
            state.seen.slice(mark).filter((s) => {
                const zoom = zoomOf(s.url);
                return zoom !== undefined && !zoomsBefore.has(zoom);
            });

        await expect
            .poll(() => freshTiles().length, "the jump asked for no tile of a new zoom level")
            .toBeGreaterThan(0);
        await expect
            .poll(() => seenFor(state, "/layers/rotated.geojson").length)
            .toBeGreaterThan(0);

        expect(
            freshTiles()
                .filter((s) => s.authorization !== `Bearer ${ROTATED}`)
                .map((s) => `${s.url} — ${s.authorization}`),
            "tile(s) of a new zoom level sent with a token from before the rotation"
        ).toEqual([]);
        expect(seenFor(state, "/layers/rotated.geojson")[0]?.authorization).toBe(
            `Bearer ${ROTATED}`
        );
    });

    test("réseau coupé : un getToken qui rejette ne casse ni l'ouvrier ni les tuiles, et la requête suivante porte le jeton", async ({
        page,
        context,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        const state = await routeProtected(page);
        await bootWithoutServiceWorker(page);
        await configureHostToken(page, { rejectOffline: true });

        await withOffline(context, page, async () => {
            state.cut = true;
            await createLayer(page, "offline");
            await addTileSource(page, "tiles");
            // Positive witness: both paths reached for the network, and the network was gone.
            await expect
                .poll(() => seenFor(state, "/layers/offline.geojson").length)
                .toBeGreaterThan(0);
            await expect.poll(() => seenFor(state, "/tiles/").length).toBeGreaterThan(0);
            state.cut = false;
        });

        expect(
            pageErrors.filter((m) => m.includes("host session unreachable")),
            "the host's rejection escaped the loading paths"
        ).toEqual([]);

        await createLayer(page, "back");
        await expect.poll(() => seenFor(state, "/layers/back.geojson").length).toBeGreaterThan(0);
        expect(seenFor(state, "/layers/back.geojson")[0]?.authorization).toBe(
            `Bearer ${HOST_TOKEN}`
        );
    });
});
