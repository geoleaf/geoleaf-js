// @ts-check
/**
 * 54 — THE SECOND DOWNLOAD CONVERGES: IT REWRITES WHAT CHANGED, AND WHAT THE SERVER DELETED LEAVES
 *
 * 🛑 THE DEFECTS THIS SPEC EXISTS FOR, three links of one chain, each proven on the real engine
 * by `packages/core/__tests__/capabilities/offline/pull-converges.test.ts` and
 * `cache-manager-orchestration.test.js`:
 *
 * 1. the zone drawn in the download window bounded the vector tiles and nothing else — the
 *    entities left as the whole collection, with no `bbox`;
 * 2. every synchronised entity was rewritten on every pull, the freshness marker stored from the
 *    first one never read back;
 * 3. nothing removed an entity the server had stopped serving — it stayed on the device.
 *
 * WHAT THIS SPEC ADDS TO THE UNIT SUITES: the gesture. The zone is set by the window's own
 * "profile area" button — which offered the current view until it read the profile's declared
 * extent — and the download is the window's own button, on the shipped bundle.
 *
 * ⚠️ MEASURED BEFORE THIS SPEC WAS WRITTEN, on the bundle it was first run against: the request
 * left as `…/items?f=json&limit=1000`; the window asks for `profile-bundle.json` again with `HEAD`
 * during the download; and the Service Worker controls the page by the second download.
 *
 * ⚠️ THE SOURCE IS A ROUTE, NOT A BACKEND. `deploy-full` ships `sites_rosario` without its
 * `offline.source` (`scripts/lib/dev-backend.cjs`, gated `DNS-05`): it is injected into the
 * bundle, and the collection is served here, with state — the test edits it between the two
 * downloads. `context.route`, not `page.route`: once the worker controls the page, a request it
 * issues never reaches a page route.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readStore, readRecord, GEOLEAF_DB } from "./helpers/idb.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";

// It downloads: a browser of its own, so the next spec does not pay for its storage —
// see `ownBrowser` in `helpers/test.js`.
test.use({ baseURL: baseURL("full"), ownBrowser: "54-pull-converges" });

// ⏱️ PHASE STAMPS, READ IN THE RUN'S TIMELINE. On the CI runner the first test of this file has
// been reported as hanging while its context was torn down, at 167 to 169 s — when its green
// passes there took 110 to 156 s against a budget of 150 s. A budget that runs out during the
// teardown and a teardown that hangs leave the same message. Each stamp is an annotation
// `timing` (`<phase> @<epoch ms>`) in `timeline.json`, kept even when the attempt times out; what
// the attempt lasted after the last stamp is the rest of the fixtures' teardown. `test.step` was
// tried first: the JSON reporter gives a step a duration but no start, and drops hooks' steps.
// Measured locally on 2 cores under nginx (03/11/2026): closing the CONTEXT took 55 s of this
// test's 71 s, its body 10 s; closing it explicitly below is what isolates that cost.
// Read on thirteen nightly runner passes (04 to 16/11/2026): the body takes 13 to 20 s, closing the
// context 88 to 152 s, and the two failures of those nights ran out of budget at 149 and 152 s of
// closing — a budget spent, not a hang: the close always ends. Releasing the context's routes
// before closing it (`unrouteAll`) only moved that cost into the release (nine local passes each).
/**
 * Each test's budget, the context's close INCLUDED — the fixture's teardown counts against it.
 * The worst runner total seen is 168 s; the margin keeps a slow night from passing for a hang.
 */
const PULL_TEST_BUDGET_MS = 240_000;

/** @param {string} phase */
function stamp(phase) {
    test.info().annotations.push({ type: "timing", description: `${phase} @${Date.now()}` });
}

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    stamp("beforeEach");
    await serveBasemapTilesLocally(context);
    stamp("corps");
});

// 🛑 THIS TEST CLOSES ITS PAGE ITSELF, AND WAITS — OR THE NEXT TEST IN THE WORKER CANNOT START.
// On the CI runner (never locally: 12 passes, 9 of them on 2 cores), the test that FOLLOWED a test
// of this file in the same worker hung for 60 s creating its browser context
// (`browser.newContext: Test ended`, or `Failed to find browser context for id`) — 13 full runs
// out of 15 between 20 and 24/09/2026; `cfg-b6` and `cfg-c1-root-features` were only collateral.
// Two counter-experiments on the runner, one variable each:
// - releasing the storage (~28 MB) and the service worker before the context closed changed
//   nothing: 4 runs out of 4 still hung;
// - closing the PAGE first, awaited, stopped it: 0 runs out of 3, the close taking 0.4 to 1.6 s
//   there.
// Why the fixture's own teardown — the context closed with this heavy page still open — leaves the
// browser unable to create the next context is not established; closing the page first is what
// was measured to prevent it.
test.afterEach(async ({ page, context }) => {
    stamp("afterEach");
    await page.close();
    stamp("context.close");
    await context.close();
    stamp("démontage");
});

/** Where the injected pull source lives. Fulfilled here, so every request is readable. */
const OGC = "https://backend.test/ogc";
const T1 = "2026-09-01T08:00:00+00:00";
const T2 = "2026-09-01T09:30:00+00:00";
/**
 * The extent `tourism` declares — `map.bounds`, `[[south, west], [north, east]]` — as the `bbox`
 * OGC reads: `west,south,east,north`. Read from the served configuration by the test itself, so
 * a profile edit cannot leave this spec asserting a stale extent.
 */
let declaredBbox = "";

/** An entity as an OGC API Features server returns it, inside the declared extent. */
function row(id, updatedAt = T1, title = `Site 54-${id}`) {
    return {
        type: "Feature",
        id,
        geometry: { type: "Point", coordinates: [-60.64 + id / 100, -32.94] },
        properties: { id, local_id: null, title, updated_at: updatedAt },
    };
}

/**
 * Gives `sites_rosario` its pull source, in the served bundle — and a delta declaration when
 * the case is about one.
 *
 * ⚠️ Only a `200` to a `GET` is rewritten: the window asks for the bundle again with `HEAD` while
 * it downloads, and a conditional request may answer `304` — neither carries a body to parse.
 *
 * @param {import("@playwright/test").Page} page
 * @param {Record<string, unknown>} [delta] - The `offline.source.delta` block, if any.
 * @param {{ displayed?: boolean }} [options] - `displayed` puts the layer in the default theme:
 *   no theme of the shipped profile names it, so it is pulled without being drawn.
 */
async function armPullSource(page, delta, { displayed = false } = {}) {
    // On the CONTEXT: the service worker fetches the bundle too, and a page route never sees
    // what it fetches — measured by the witness of `helpers/test.js` (27/09/2026).
    await page.context().route("**/profiles/tourism/profile-bundle.json**", async (route) => {
        const response = await route.fetch();
        if (route.request().method() !== "GET" || response.status() !== 200) {
            await route.fulfill({ response });
            return;
        }
        const bundle = await response.json();
        const cfg = bundle.layerConfigs?.sites_rosario;
        if (!cfg) throw new Error("le bundle ne porte plus la couche `sites_rosario`");
        cfg.offline = {
            ...(cfg.offline ?? {}),
            enabled: true,
            maxFeatures: 5000,
            source: { url: OGC, ...(delta ? { delta } : {}) },
        };
        if (displayed) {
            const theme = (bundle.themes?.themes ?? []).find(
                (/** @type {any} */ t) => t.id === bundle.themes.defaultTheme
            );
            if (!theme) throw new Error("le bundle ne nomme plus son thème par défaut");
            theme.layers.push({ id: "sites_rosario", visible: true, style: "defaut" });
        }
        await route.fulfill({ response, json: bundle });
    });
}

/**
 * Serves the collection with state, and records every URL it was asked for.
 *
 * It honours `datetime=<start>/..` the way OGC API Features Part 1 reads it — the rows whose
 * temporal property, here the freshness marker, falls in the interval, closed at its start.
 *
 * @param {import("@playwright/test").BrowserContext} context
 * @param {ReturnType<typeof row>[]} initial
 */
async function serveCollection(context, initial) {
    const rows = new Map(initial.map((f) => [f.id, f]));
    /** @type {URL[]} */
    const asked = [];
    await context.route(`${OGC}/**`, async (route) => {
        const url = new URL(route.request().url());
        asked.push(url);
        const since = url.searchParams.get("datetime")?.split("/")[0];
        const features = [...rows.values()].filter(
            (f) => !since || Date.parse(f.properties.updated_at) >= Date.parse(since)
        );
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                type: "FeatureCollection",
                numberMatched: features.length,
                numberReturned: features.length,
                features,
                links: [],
            }),
        });
    });
    return { rows, asked };
}

/** What is in flight and what the page said, per context — read by {@link diagnose}. */
const watched = new WeakMap();

// Observes only: no route, no wait, nothing the subject could depend on.
test.beforeEach(async ({ context }) => {
    /** @type {{ pending: Map<any, number>, last: string[], logs: string[] }} */
    const w = { pending: new Map(), last: [], logs: [] };
    watched.set(context, w);
    const ended = (/** @type {any} */ req) => {
        w.pending.delete(req);
        w.last.push(`${req.method()} ${new URL(req.url()).pathname} @${Date.now()}`);
        if (w.last.length > 5) w.last.shift();
    };
    context.on("request", (req) => w.pending.set(req, Date.now()));
    context.on("requestfinished", ended);
    context.on("requestfailed", ended);
    context.on("console", (msg) => {
        if (msg.type() !== "warning" && msg.type() !== "error") return;
        w.logs.push(`${msg.type()}: ${msg.text().slice(0, 160)}`);
        if (w.logs.length > 15) w.logs.shift();
    });
});

/**
 * Says WHERE a download stopped, as one `diagnostic` annotation — kept in `timeline.json` even
 * when the retry passes, where the trace and the video of the failed attempt are not.
 *
 * 🛑 WHY. On the CI runner a download has been seen to send its `HEAD` requests and then nothing
 * for 60 s, never locally: « no request » does not say whether the page, the worker, the store or
 * the network stopped. Each probe answers for ONE of them, under its own deadline — a probe that
 * hangs is an answer, not a second hang.
 *
 * @param {import("@playwright/test").Page} page
 */
async function diagnose(page) {
    const within = async (/** @type {Promise<any>} */ probe) => {
        const from = Date.now();
        const late = new Promise((done) => setTimeout(() => done("aucune réponse en 5 s"), 5000));
        const value = await Promise.race([probe.catch((e) => `erreur : ${e.message}`), late]);
        return { ms: Date.now() - from, value };
    };
    const w = watched.get(page.context());
    const now = Date.now();
    const report = {
        at: now,
        // A request the worker issues is listed beside the page's: `sw` tells them apart.
        pending: [...(w?.pending ?? [])].slice(0, 20).map(([req, t]) => ({
            r: `${req.method()} ${new URL(req.url()).pathname}`,
            s: Math.round((now - t) / 1000),
            sw: !!req.serviceWorker(),
        })),
        pendingCount: w?.pending.size,
        last: w?.last,
        logs: w?.logs,
        page: await within(
            page.evaluate(() => {
                const sw = navigator.serviceWorker?.controller;
                const text = (/** @type {string} */ q) =>
                    document.querySelector(q)?.textContent?.trim().slice(0, 120) ?? null;
                return {
                    button: text("#gl-cache-download"),
                    disabled: /** @type {any} */ (document.querySelector("#gl-cache-download"))
                        ?.disabled,
                    modal: text("#gl-cache-modal"),
                    worker: sw ? sw.state : null,
                };
            })
        ),
        store: await within(
            readStore(page, { db: GEOLEAF_DB, store: "outbox" }).then((r) => r.length)
        ),
        // Through the page, hence through the worker when there is one; then around both.
        viaPage: await within(
            page.evaluate(() =>
                fetch("/manifest.json", { method: "HEAD", cache: "no-store" }).then((r) => r.status)
            )
        ),
        viaNode: await within(page.request.head("/manifest.json").then((r) => r.status())),
    };
    test.info().annotations.push({ type: "diagnostic", description: JSON.stringify(report) });
}

/**
 * {@link downloadWithProfileZone}, which on failure leaves a diagnosis before failing the same way.
 *
 * @param {import("@playwright/test").Page} page
 * @param {() => number} askedCount - How many requests the source has received so far.
 */
async function download(page, askedCount) {
    try {
        await downloadWithProfileZone(page, askedCount);
    } catch (error) {
        await diagnose(page);
        throw error;
    }
}

/**
 * Opens the download window, sets the zone with its "profile area" button, and downloads.
 *
 * @param {import("@playwright/test").Page} page
 * @param {() => number} askedCount - How many requests the source has received so far.
 */
async function downloadWithProfileZone(page, askedCount) {
    const before = askedCount();
    const modal = page.locator("#gl-cache-modal");
    if ((await modal.count()) === 0 || !(await modal.isVisible())) {
        await page.locator('[data-gl-toolbar-action="offline-ui"]').first().click();
        await expect(modal).toHaveCount(1, { timeout: 5000 });
    }
    await page.locator(".gl-cache-zone__buttons .gl-btn").nth(1).click();
    // 🛑 The witness that the zone EXISTS before the download reads it. The button persists it
    // asynchronously, and a download started on the next tick loaded a selection without it —
    // measured: the first green-candidate run sent no `bbox` at all for that reason alone. The
    // witness holds on a bundle that predates the fix too (the button then persisted the VIEW,
    // under the same `source`), so it hides nothing the subject below asserts.
    await expect
        .poll(
            async () => {
                const saved = await readRecord(page, {
                    db: GEOLEAF_DB,
                    store: "preferences",
                    key: "cache_layer_selection_tourism",
                });
                return saved?.value?.vectorZone?.source ?? null;
            },
            { timeout: 10000, message: "la zone n'est pas enregistrée avant le téléchargement" }
        )
        .toBe("profile");
    const download = page.locator("#gl-cache-download");
    await expect(download).toBeEnabled({ timeout: 30000 });
    await download.click();
    await expect
        .poll(askedCount, { timeout: 60000, message: "la source n'a reçu aucune requête" })
        .toBeGreaterThan(before);
    // The pull writes after the source answers: the button coming back is what says it is over.
    await expect(download).toBeEnabled({ timeout: 60000 });
}

/** The stored records of `sites_rosario`, by server identity. */
async function stored(page) {
    const records = await readStore(page, { db: GEOLEAF_DB, store: "features" });
    return new Map(
        records.filter((r) => r.layerId === "sites_rosario").map((r) => [String(r.serverId), r])
    );
}

/**
 * What the map DRAWS of `sites_rosario`, beside what its layer holds in memory — the titles, sorted.
 *
 * Read off the engine's own source through `getData()`, not `._data`: under MapLibre 6 `setData`
 * lands in a worker, and the member the page can read synchronously is not what is painted.
 *
 * @param {import("@playwright/test").Page} page
 * @returns {Promise<{ drawn: string[] | null, held: string[] }>} `drawn` is `null` while the
 *   layer has no source on the map.
 */
function shown(page) {
    return page.evaluate(async () => {
        const gl = /** @type {any} */ (window).GeoLeaf;
        const titles = (/** @type {any[]} */ features) =>
            features.map((f) => String(f.properties?.title)).sort();
        // The container shows before the map exists, and the map before its style.
        const map = gl?.Core?.getMap?.()?.getNativeMap?.();
        const sources = map?.getStyle?.()?.sources ?? {};
        const id = Object.keys(sources).find((s) => s.includes("sites_rosario"));
        const data = id ? await map.getSource(id).getData() : null;
        return {
            drawn: data ? titles(data.features) : null,
            held: titles(gl?.Layers?.getFeatures?.("sites_rosario") ?? []),
        };
    });
}

test("[offline] le second téléchargement ne réécrit que la modifiée, et la supprimée quitte l'appareil", async ({
    page,
    context,
}) => {
    test.setTimeout(PULL_TEST_BUDGET_MS);
    await armPullSource(page);
    const source = await serveCollection(context, [row(1), row(2), row(3)]);

    stamp("démarrage");
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    // The container shows before the profile is merged: wait for the declaration itself.
    await page.waitForFunction(
        () => Array.isArray(/** @type {any} */ (window).GeoLeaf?.Config?.get?.("map.bounds")),
        null,
        { timeout: 20000 }
    );
    const declared = await page.evaluate(() =>
        /** @type {any} */ (window).GeoLeaf.Config.get("map.bounds")
    );
    declaredBbox = [declared[0][1], declared[0][0], declared[1][1], declared[1][0]].join(",");

    // --- first download: the reference state ------------------------------------------------
    stamp("premier téléchargement");
    await download(page, () => source.asked.length);
    await expect.poll(async () => (await stored(page)).size, { timeout: 30000 }).toBe(3);
    const first = await stored(page);

    // --- the server moves on: one entity edited, one deleted ---------------------------------
    source.rows.set(2, row(2, T2, "Renommée côté serveur"));
    source.rows.delete(3);
    const askedBefore = source.asked.length;

    stamp("second téléchargement");
    await download(page, () => source.asked.length);
    stamp("assertions");

    // --- the witness: the second download really reached the source, through the worker ------
    // Without it, a store read after a download that never ran would say "nothing changed" and
    // look like convergence.
    expect(source.asked.length).toBeGreaterThan(askedBefore);
    expect(
        await page.evaluate(() => !!navigator.serviceWorker.controller),
        "le worker ne contrôle pas la page : la route de contexte n'est pas éprouvée"
    ).toBe(true);

    // --- the subject --------------------------------------------------------------------------
    // Soft, so a red run on a bundle that predates the fix names EVERY link that is missing.
    for (const url of source.asked) {
        expect
            .soft(url.searchParams.get("bbox"), `requête sans l'emprise : ${url}`)
            .toBe(declaredBbox);
    }
    const second = await stored(page);
    expect
        .soft([...second.keys()].sort(), "la supprimée est restée sur l'appareil")
        .toEqual(["1", "2"]);
    expect
        .soft(second.get("1")?.updatedAt, "l'inchangée a été réécrite")
        .toBe(first.get("1")?.updatedAt);
    expect.soft(second.get("2")?.feature?.properties?.title).toBe("Renommée côté serveur");
    expect.soft(second.get("2")?.version?.value).toBe(T2);
});

test("[offline] la carte montre ce que le rapatriement vient d'écrire, sans rechargement", async ({
    page,
    context,
}) => {
    // 🛑 THE DEFECT: a layer declaring `offline.enabled` is drawn from the local store — read ONCE,
    // when it loads. A download rewrote the store and nothing told the layer: an entity the
    // server had deleted left the device and stayed on the map, an edited one kept its old
    // drawing, until the page was reloaded.
    test.setTimeout(PULL_TEST_BUDGET_MS);
    await armPullSource(page, undefined, { displayed: true });
    const source = await serveCollection(context, [row(1), row(2), row(3)]);

    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    // The witness: the layer IS drawn before any download, from its shipped display file — the
    // store is empty, so it fell back. Without it, an empty map would « follow » an empty store.
    await expect
        .poll(async () => (await shown(page)).drawn?.length ?? 0, {
            timeout: 30000,
            message: "la couche n'est pas dessinée : rien ne sera relu",
        })
        .toBeGreaterThan(0);
    expect((await shown(page)).drawn, "la carte montre déjà la source du test").not.toContain(
        "Site 54-1"
    );

    // --- first download: the store now holds the three served entities ------------------------
    await download(page, () => source.asked.length);
    await expect.poll(async () => (await stored(page)).size, { timeout: 30000 }).toBe(3);
    const pulled = ["Site 54-1", "Site 54-2", "Site 54-3"];
    await expect
        .poll(() => shown(page), {
            timeout: 15000,
            message: "la carte n'a pas été relue après le premier rapatriement",
        })
        .toEqual({ drawn: pulled, held: pulled });

    // --- the server moves on: one entity edited, one deleted ----------------------------------
    source.rows.set(2, row(2, T2, "Renommée côté serveur"));
    source.rows.delete(3);
    await download(page, () => source.asked.length);
    await expect
        .poll(async () => [...(await stored(page)).keys()].sort(), { timeout: 30000 })
        .toEqual(["1", "2"]);

    const converged = ["Renommée côté serveur", "Site 54-1"];
    await expect
        .poll(() => shown(page), {
            timeout: 15000,
            message: "la supprimée est restée dessinée, ou la modifiée a gardé son ancien dessin",
        })
        .toEqual({ drawn: converged, held: converged });
});

test("[offline] une couche qui DÉCLARE fraîcheur et suppressions ne demande que ce qui a changé", async ({
    page,
    context,
}) => {
    test.setTimeout(PULL_TEST_BUDGET_MS);
    const T0 = "2026-09-01T07:00:00+00:00";
    const T3 = "2026-09-01T11:00:00+00:00";
    await armPullSource(page, { freshness: "datetime", deletedProperty: "deleted_at" });
    const source = await serveCollection(context, [row(1, T0), row(2, T0), row(3, T1)]);

    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });

    // --- first download: complete, and it leaves the mark T1 --------------------------------
    await download(page, () => source.asked.length);
    await expect.poll(async () => (await stored(page)).size, { timeout: 30000 }).toBe(3);
    const first = await stored(page);

    // --- the server moves on: one entity edited, one deleted — served as a tombstone ---------
    source.rows.set(2, row(2, T2, "Renommée côté serveur"));
    const buried = row(3, T3);
    source.rows.set(3, { ...buried, properties: { ...buried.properties, deleted_at: T3 } });
    const askedBefore = source.asked.length;

    await download(page, () => source.asked.length);

    // --- the witness: the second download reached the source ---------------------------------
    expect(source.asked.length).toBeGreaterThan(askedBefore);
    const second = source.asked.at(-1);

    // --- the subject --------------------------------------------------------------------------
    // Soft, so a red run on a bundle that predates the fix names EVERY link that is missing.
    expect
        .soft(second?.searchParams.get("datetime"), "le second n'a pas demandé le delta")
        .toBe(`${T1}/..`);
    const after = await stored(page);
    expect
        .soft([...after.keys()].sort(), "la pierre tombale est restée sur l'appareil")
        .toEqual(["1", "2"]);
    expect
        .soft(after.get("1")?.updatedAt, "une entité hors du delta a été réécrite")
        .toBe(first.get("1")?.updatedAt);
    expect.soft(after.get("2")?.feature?.properties?.title).toBe("Renommée côté serveur");
});

test("[offline] une zone choisie avant que le tableau des couches soit rempli n'en perd aucune", async ({
    page,
    context,
}) => {
    // 🛑 THE DEFECT: choosing a zone saved the layers the table SHOWED. Before its first row, that
    // was none — the preparation skipped every layer, said it had succeeded, and the empty list
    // stayed saved. A slow profile is all it takes: here, its files answer after three seconds.
    test.setTimeout(PULL_TEST_BUDGET_MS);
    await armPullSource(page);
    const source = await serveCollection(context, [row(1), row(2), row(3)]);
    let held = 0;
    await context.route(
        /profiles\/tourism\/(profile|config\/core\/layers)\.json$/,
        async (route) => {
            held += 1;
            await new Promise((resolve) => setTimeout(resolve, 3000));
            await route.fallback();
        }
    );

    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    await page.waitForFunction(
        () => Array.isArray(/** @type {any} */ (window).GeoLeaf?.Config?.get?.("map.bounds")),
        null,
        { timeout: 20000 }
    );
    await download(page, () => source.asked.length);
    await expect.poll(async () => (await stored(page)).size, { timeout: 30000 }).toBe(3);

    expect(held, "rien n'a été retenu : le tableau n'était pas en retard").toBeGreaterThan(0);
    const saved = await readRecord(page, {
        db: GEOLEAF_DB,
        store: "preferences",
        key: "cache_layer_selection_tourism",
    });
    const rows = await page.locator("input[data-layer-id]").count();
    expect(rows, "le tableau est vide").toBeGreaterThan(1);
    expect(saved?.value?.layers, "la sélection enregistrée est partielle").toHaveLength(rows);
});

test("[offline] la fenêtre de terrain dit une liste courte, et un geste la rend entière", async ({
    page,
    context,
}) => {
    // 🛑 THE DEFECT: the field window has no table. A short list saved beforehand applied there
    // without a word and without a way back — every preparation left the same layers out.
    test.setTimeout(PULL_TEST_BUDGET_MS);
    await armPullSource(page);
    const source = await serveCollection(context, [row(1), row(2), row(3)]);
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    await page.waitForFunction(
        () => {
            const g = /** @type {any} */ (window).GeoLeaf;
            return (
                Array.isArray(g?.Config?.get?.("map.bounds")) &&
                !!g?.Core?.getMap?.() &&
                !!g?.UI?.CacheButton?.openModal &&
                !!g?.Storage?.Cache?.Storage?.saveLayerSelection
            );
        },
        null,
        { timeout: 30000 }
    );
    await page.evaluate(() =>
        /** @type {any} */ (window).GeoLeaf.Storage.Cache.Storage.saveLayerSelection("tourism", {
            layers: ["villes_principales"],
            basemaps: [],
            styles: {},
        })
    );
    await page.evaluate(() =>
        /** @type {any} */ (window).GeoLeaf.UI.CacheButton.openModal({ mode: "simple" })
    );

    const line = page.locator(".gl-cache-simple__selection");
    await expect(line, "la liste courte n'est pas dite").toBeVisible({ timeout: 30000 });
    const rows = await page.locator("input[data-layer-id]").count();
    await expect(line).toContainText(`1 sur ${rows}`);
    await line.getByRole("button").click();
    await expect(line).toContainText(`${rows} sur ${rows}`);
    await expect
        .poll(
            async () =>
                (
                    await readRecord(page, {
                        db: GEOLEAF_DB,
                        store: "preferences",
                        key: "cache_layer_selection_tourism",
                    })
                )?.value?.layers?.length,
            { timeout: 30000, message: "la liste entière n'est pas enregistrée" }
        )
        .toBe(rows);
    await download(page, () => source.asked.length);
    await expect.poll(async () => (await stored(page)).size, { timeout: 30000 }).toBe(3);
});
