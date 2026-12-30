// E2E: lifecycle create → destroy → recreate
//
// Validates the lifecycle teardown seam (Core.destroy → runLifecycleTeardowns,
// map/index.ts) in a real Chromium + MapLibre GL context. The exact
// shared-store invariants (POIShared/GeoJSONShared/LMShared/ProfileManager reset
// to empty) are pinned by the unit oracle:
//   packages/core/__tests__/app/lifecycle-create-destroy-recreate.test.ts
// This E2E confirms the BROWSER-LEVEL outcome the oracle cannot see:
//   - clean teardown: the MapLibre canvas and POI markers are removed, slot freed;
//   - clean recreate: exactly one functional map mounts (no visual doubling);
//   - stability: ten destroy → recreate cycles accumulate no canvas, no marker,
//     no orphan of the interface and NO LISTENER (the CDC asks for a
//     "tested guarantee that destroy() leaves no listener, reference or residual
//     state", and counting canvases alone never gave it);
//   - indicative heap snapshot (Chromium-only, logged — no hard gate).

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { scanPage } from "./helpers/axe-config.js";
import { installListenerProbe, liveListeners } from "./helpers/listener-probe.js";
import type { EngineMap, EarlyWin, Win } from "./helpers/page-api.js";

/** A map as the registry hands it back. */
interface MapHandle {
    getNativeMap(): EngineMap | null;
    getContainer(): HTMLElement;
}

/** The view a map is recreated on. */
interface MapState {
    id: string;
    center: [number, number];
    zoom: number;
}

/** What this spec calls on the page. */
interface LifecycleApi {
    getMap(mapId?: string): MapHandle | null;
    getAllMaps(): unknown[];
    Core: {
        getMap(mapId?: string): MapHandle;
        listMaps(): string[];
        init(options: { mapId: string; center: [number, number]; zoom: number }): unknown;
        destroy(mapId?: string): boolean;
        isAttached(mapId: string): boolean;
        reattach(mapId: string, parent: HTMLElement): boolean;
    };
}

/** The same surface on a page that may not have booted. */
interface EarlyLifecycleApi {
    Core?: {
        getMap?: () => { getNativeMap?: () => EngineMap | null } | null;
        listMaps?: () => string[];
    };
}

/** One boot signal recorded by the page. */
interface BootSignal {
    name: string;
    reason: string | null;
}

/** `window` with the signals this spec records. */
type SignalWin = Win<LifecycleApi> & { __bootSignals: BootSignal[] };

const MAP_SELECTOR = "#geoleaf-map";
const CANVAS_SELECTOR = "#geoleaf-map .maplibregl-canvas";
const MARKER_SELECTOR = ".maplibregl-marker";
/** The header of the interface: one interface at most is on the page. */
const SHELL_SELECTOR = ".gl-shell__header";
const MAP_TIMEOUT = 20_000;

/** Boot the page and wait for the GeoLeaf map to be fully initialized. */
// Local on purpose — what actually differs from `helpers/boot.js#bootMap`, named so the
// next reader does not have to diff the bodies: ① this one NAVIGATES (page.goto with
// networkidle) where bootMap assumes the caller already did; ② it accepts a map whose
// style is not yet resolved (native !== null) where bootMap waits for a live getStyle().
// Lifecycle scenarios destroy/recreate the map, so "a map object exists" is exactly the
// signal they need — waiting for a settled style here would hide the window they test.
async function waitForMap(page: Page): Promise<void> {
    await page.goto("/", { waitUntil: "networkidle" });
    await page.locator(MAP_SELECTOR).waitFor({ state: "visible", timeout: MAP_TIMEOUT });
    await page.waitForFunction(
        () => {
            try {
                const G = (window as EarlyWin<LifecycleApi>).GeoLeaf;
                const a = G && G.Core && G.Core.getMap();
                return a && a.getNativeMap && a.getNativeMap() !== null;
            } catch {
                return false;
            }
        },
        null,
        { timeout: MAP_TIMEOUT }
    );
}

/** Reads the active map id + its current center/zoom (used to recreate identically). */
async function readMapState(page: Page): Promise<MapState> {
    return page.evaluate((): MapState => {
        const G = (window as Win<LifecycleApi>).GeoLeaf;
        const ids = G.Core.listMaps();
        const id = ids[0];
        const native = G.Core.getMap().getNativeMap();
        if (id === undefined || !native) throw new Error("no map is registered");
        const c = native.getCenter();
        return { id, center: [c.lat, c.lng], zoom: native.getZoom() };
    });
}

/** Current used JS heap in MB (Chromium only; 0 when unavailable). */
async function heapMb(page: Page): Promise<number> {
    return page.evaluate(() => {
        const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } })
            .memory;
        return memory ? Math.round((memory.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : 0;
    });
}

// Served from deploy-core (port 8766). MapLibre needs a WebGL context; on a
// GPU-less host (CI/WSL) the software-GL launchOptions come from the shared
// config (use.launchOptions, sourced from e2e/helpers/launch-options.ts).
test.use({ baseURL: baseURL("core") });

test.describe("10-lifecycle — create → destroy → recreate", () => {
    // The top-level shortcuts and the Core façade read ONE registry.
    // Only an E2E can see this: it takes a real boot for the discrepancy to exist at
    // all (the mirror was filled by `GeoLeaf.createMap()`, which the boot never calls),
    // so every unit oracle saw two empty maps agreeing.
    test("GeoLeaf.getMap/getAllMaps and Core.getMap/listMaps read the same registry", async ({
        page,
    }) => {
        await waitForMap(page);
        const { id } = await readMapState(page);

        const agree = await page.evaluate((mapId) => {
            const G = (window as Win<LifecycleApi>).GeoLeaf;
            return {
                topLevel: G.getMap(mapId),
                core: G.Core.getMap(mapId),
                same: G.getMap(mapId) === G.Core.getMap(mapId),
                topCount: G.getAllMaps().length,
                coreCount: G.Core.listMaps().length,
            };
        }, id);

        // Before the fix `topLevel` was null and `topCount` 0 for a live, booted map.
        expect(agree.topLevel, "GeoLeaf.getMap returned nothing for a live map").toBeTruthy();
        expect(agree.core, "GeoLeaf.Core.getMap returned nothing for a live map").toBeTruthy();
        expect(agree.same, "the two registries handed back different objects").toBe(true);
        expect(agree.topCount, "GeoLeaf.getAllMaps() count").toBe(agree.coreCount);
        expect(agree.coreCount).toBe(1);
    });

    // Moving a live map instead of destroying and rebuilding it.
    test("reattach() moves the live map and the canvas takes the new parent's size", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));

        await waitForMap(page);
        const { id } = await readMapState(page);

        const result = await page.evaluate((mapId) => {
            const G = (window as Win<LifecycleApi>).GeoLeaf;
            const before = {
                attached: G.Core.isAttached(mapId),
                canvasWidth:
                    document.querySelector("#geoleaf-map .maplibregl-canvas")?.clientWidth ?? 0,
            };

            // A slot of DELIBERATELY different width. Without `resize()` the WebGL
            // drawing buffer keeps the size it was built with, so the canvas would stay
            // at `before.canvasWidth` inside a container that is no longer that wide —
            // which is the whole point of asserting dimensions and not just parentage.
            const slot = document.createElement("div");
            slot.id = "reattach-slot";
            slot.style.cssText = "width:400px;height:300px;position:relative;";
            document.body.appendChild(slot);

            const moved = G.Core.reattach(mapId, slot);
            const container = G.Core.getMap(mapId).getContainer();
            const canvas = document.querySelector("#geoleaf-map .maplibregl-canvas");
            if (!canvas) throw new Error("the map canvas is gone");
            return {
                before,
                moved,
                inSlot: container.parentElement === slot,
                stillAttached: G.Core.isAttached(mapId),
                stillRegistered: G.Core.listMaps().includes(mapId),
                containerWidth: container.clientWidth,
                canvasWidth: canvas.clientWidth,
                canvasCount: document.querySelectorAll("#geoleaf-map .maplibregl-canvas").length,
            };
        }, id);

        expect(result.before.attached, "the booted map should read as attached").toBe(true);
        expect(result.moved, "reattach() returned false").toBe(true);
        expect(result.inSlot, "the container did not end up in the new parent").toBe(true);
        expect(result.stillAttached).toBe(true);
        expect(result.stillRegistered, "the map left the registry while being moved").toBe(true);
        // Moved, not rebuilt: exactly one canvas, and it is the same one.
        expect(result.canvasCount, "the map was rebuilt rather than moved").toBe(1);
        // The engine re-read its container. `resize()` removed → this is what goes red.
        expect(
            Math.abs(result.canvasWidth - result.containerWidth),
            `canvas ${result.canvasWidth}px vs container ${result.containerWidth}px — resize() did not happen`
        ).toBeLessThanOrEqual(1);
        expect(result.canvasWidth, "the canvas kept its pre-move width").not.toBe(
            result.before.canvasWidth
        );

        expect(pageErrors, `uncaught errors during reattach: ${pageErrors.join(" | ")}`).toEqual(
            []
        );
    });

    test("destroy() frees the registry slot and clears the map from the DOM", async ({ page }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));

        await waitForMap(page);

        // Snapshot the booted state.
        const { id } = await readMapState(page);
        expect(id).toBeTruthy();
        expect(
            await page.evaluate(() => (window as Win<LifecycleApi>).GeoLeaf.Core.listMaps())
        ).toEqual([id]);
        expect(await page.locator(CANVAS_SELECTOR).count()).toBe(1);

        // Destroy the last (only) map → lifecycle seam tears the shared state down.
        const destroyed = await page.evaluate(
            (mapId) => (window as Win<LifecycleApi>).GeoLeaf.Core.destroy(mapId),
            id
        );
        expect(destroyed).toBe(true);

        // Registry slot freed.
        expect(
            await page.evaluate(() => (window as Win<LifecycleApi>).GeoLeaf.Core.listMaps())
        ).toEqual([]);
        // MapLibre canvas removed (map.remove()) and any POI markers gone.
        await page.waitForFunction(
            (sel) => document.querySelectorAll(sel).length === 0,
            CANVAS_SELECTOR,
            { timeout: MAP_TIMEOUT }
        );
        expect(await page.locator(CANVAS_SELECTOR).count()).toBe(0);
        expect(await page.locator(MARKER_SELECTOR).count()).toBe(0);

        expect(pageErrors, `uncaught errors during destroy: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("recreate after destroy mounts exactly one functional map (no doubling)", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));

        await waitForMap(page);
        const state = await readMapState(page);

        // destroy → recreate with the same id and viewport.
        await page.evaluate(
            (mapId) => (window as Win<LifecycleApi>).GeoLeaf.Core.destroy(mapId),
            state.id
        );
        const recreated = await page.evaluate(
            (s) =>
                !!(window as Win<LifecycleApi>).GeoLeaf.Core.init({
                    mapId: s.id,
                    center: s.center,
                    zoom: s.zoom,
                }),
            state
        );
        expect(recreated).toBe(true);

        // Exactly one map registered, exactly one canvas mounted (no stacking).
        expect(
            await page.evaluate(() => (window as Win<LifecycleApi>).GeoLeaf.Core.listMaps())
        ).toEqual([state.id]);
        await page.waitForFunction(
            (sel) => document.querySelectorAll(sel).length === 1,
            CANVAS_SELECTOR,
            { timeout: MAP_TIMEOUT }
        );
        expect(await page.locator(CANVAS_SELECTOR).count()).toBe(1);

        // The recreated map is functional (native map reachable).
        const usable = await page.evaluate(() => {
            const a = (window as Win<LifecycleApi>).GeoLeaf.Core.getMap();
            return !!(a && a.getNativeMap && a.getNativeMap());
        });
        expect(usable).toBe(true);

        expect(pageErrors, `uncaught errors during recreate: ${pageErrors.join(" | ")}`).toEqual(
            []
        );
    });

    test("repeated destroy → recreate leaves no residual listener, node or marker", async ({
        page,
    }) => {
        test.setTimeout(180_000);
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));

        await installListenerProbe(page);
        await waitForMap(page);
        const state = await readMapState(page);
        const heapStart = await heapMb(page);

        // Ten cycles, not three: a per-cycle leak of one or two listeners is inside
        // the noise of three rounds and unmistakable over ten.
        const CYCLES = 10;
        const counts: number[] = [];
        for (let i = 1; i <= CYCLES; i++) {
            await page.evaluate(
                (mapId) => (window as Win<LifecycleApi>).GeoLeaf.Core.destroy(mapId),
                state.id
            );
            await page.waitForFunction(
                (sel) => document.querySelectorAll(sel).length === 0,
                CANVAS_SELECTOR,
                { timeout: MAP_TIMEOUT }
            );

            await page.evaluate(
                (s) =>
                    (window as Win<LifecycleApi>).GeoLeaf.Core.init({
                        mapId: s.id,
                        center: s.center,
                        zoom: s.zoom,
                    }),
                state
            );
            await page.waitForFunction(
                (sel) => document.querySelectorAll(sel).length === 1,
                CANVAS_SELECTOR,
                { timeout: MAP_TIMEOUT }
            );

            // Invariant across every cycle: a single canvas, a single registered map,
            // and no residual markers carried over from a previous instance.
            expect(await page.locator(CANVAS_SELECTOR).count(), `cycle ${i}: canvas count`).toBe(1);
            expect(
                await page.evaluate(() => (window as Win<LifecycleApi>).GeoLeaf.Core.listMaps()),
                `cycle ${i}: listMaps`
            ).toEqual([state.id]);
            expect(
                await page.locator(MARKER_SELECTOR).count(),
                `cycle ${i}: residual markers`
            ).toBe(0);

            // The interface is mounted once or not at all — never stacked. An
            // orphan here is the shape a teardown that forgets its DOM produces.
            expect(
                await page.locator(SHELL_SELECTOR).count(),
                `cycle ${i}: ${SHELL_SELECTOR} nodes`
            ).toBeLessThanOrEqual(1);

            counts.push(await liveListeners(page));
        }

        // Listeners: judged on the SERIES, not cycle by cycle. Measured on this suite,
        // the count jitters by ±1 around its steady state — an async release landing
        // just after the canvas is back, so the sampling instant decides whether it is
        // counted. A per-cycle "==" red on that jitter means nothing and would get
        // stamped away; a leak, by contrast, DRIFTS: one handler per cycle is +9 over
        // ten rounds, an order of magnitude outside the noise. So we allow 2 (one more
        // than the jitter ever observed) and let drift blow straight through it.
        const JITTER = 2;
        // Non-vacuity floor. A probe that stopped observing — prototype methods
        // reassigned later, init script not applied — would return 0 forever, and
        // "0 - 0 ≤ 2" is the green of a gate that reads nothing.
        const first = counts[0] ?? 0;
        expect(first, "listener probe observed nothing — it is not wired").toBeGreaterThan(50);
        expect(
            Math.max(...counts) - first,
            `live listeners drifted across ${CYCLES} cycles: ${counts.join(", ")}`
        ).toBeLessThanOrEqual(JITTER);

        // Indicative heap snapshot — Chromium-only, logged, NO hard gate (GC is
        // non-deterministic without --expose-gc; a real leak shows as steady growth).
        const heapEnd = await heapMb(page);
        console.info(
            `[lifecycle] live listeners over ${CYCLES} cycles: ${counts.join(", ")} (gated, drift ≤ ${JITTER})`
        );
        if (heapStart || heapEnd) {
            console.info(
                `[lifecycle] heap: start=${heapStart}MB, after ${CYCLES} cycles=${heapEnd}MB, delta=${Math.round((heapEnd - heapStart) * 10) / 10}MB (indicative)`
            );
        } else {
            console.info("[lifecycle] heap: performance.memory not available");
        }

        expect(pageErrors, `uncaught errors during cycles: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    // The two windows the tests above reach only BY CHANCE — `waitForMap` returns once a native
    // map exists, often before the boot has ended, and on the runner that decided the verdict
    // (`:237`, `:305` and `:395` each failed there). Measured in the browser, both
    // deterministic: 3 times out of 3 each, before the fix. Forced here.
    test("destroy during the boot ends it cleanly: geoleaf:boot:aborted, no failure screen", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await page.addInitScript(() => {
            const w = window as SignalWin;
            w.__bootSignals = [];
            for (const name of ["geoleaf:boot:failed", "geoleaf:boot:aborted"]) {
                document.addEventListener(name, (e) =>
                    w.__bootSignals.push({
                        name,
                        reason: (e as CustomEvent<{ reason?: string }>).detail?.reason ?? null,
                    })
                );
            }
        });
        await page.goto("/", { waitUntil: "domcontentloaded" });
        // Destroy at the first native map — well before geoleaf:app:ready.
        await page.evaluate(async () => {
            const early = window as EarlyWin<EarlyLifecycleApi>;
            while (!early.GeoLeaf?.Core?.getMap?.()?.getNativeMap?.()) {
                await new Promise((r) => setTimeout(r, 2));
            }
            const G = (window as Win<LifecycleApi>).GeoLeaf;
            G.Core.destroy(G.Core.listMaps()[0]);
        });
        await expect
            .poll(() => page.evaluate(() => (window as SignalWin).__bootSignals), {
                timeout: MAP_TIMEOUT,
            })
            .toEqual([{ name: "geoleaf:boot:aborted", reason: "destroyed" }]);
        // The failure screen was the visible half of the defect: it stayed up over whatever
        // the host drew next.
        expect(await page.locator(".gl-boot-failure").count()).toBe(0);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("destroy right after geoleaf:app:ready leaves no late mount on the destroyed map", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        // Once every app:ready listener has run — the capabilities that mount on the event
        // are then mounted — but while the legend's debounced rebuild (150 ms) is still
        // pending: the window where it mounted its control on the destroyed map. Measured in
        // that window, the uncaught error came from the legend (stack decoded by source map).
        // ⚠️ NOT inside the listener itself: a destroy there runs BEFORE the capabilities'
        // own app:ready listeners. That is another window — the scale control mounted on the
        // destroyed map there, measured — and the next test pins it.
        await page.addInitScript(() => {
            document.addEventListener(
                "geoleaf:app:ready",
                () => {
                    setTimeout(() => {
                        const G = (window as Win<LifecycleApi>).GeoLeaf;
                        G.Core.destroy(G.Core.listMaps()[0]);
                    }, 0);
                },
                { once: true }
            );
        });
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await page.waitForFunction(
            () => (window as EarlyWin<EarlyLifecycleApi>).GeoLeaf?.Core?.listMaps?.().length === 0,
            null,
            { timeout: MAP_TIMEOUT }
        );
        // Long enough for every debounced rebuild to have fired.
        await page.waitForTimeout(1500);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    // The case the test above leaves out on purpose, and the one an integrator reaches: the
    // destroy runs INSIDE an app:ready listener laid before the capabilities' own. Their
    // listeners are still to run in that same dispatch — and each one mounted on the map that
    // had just been destroyed: "map is not ready", uncaught on the page.
    test("destroy INSIDE an app:ready listener: the capabilities still to mount are disarmed", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        // An init script runs before the application's modules: this listener is the first one
        // on the event, so it runs before every capability's.
        await page.addInitScript(() => {
            document.addEventListener(
                "geoleaf:app:ready",
                () => {
                    const G = (window as Win<LifecycleApi>).GeoLeaf;
                    G.Core.destroy(G.Core.listMaps()[0]);
                },
                { once: true }
            );
        });
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await page.waitForFunction(
            () => (window as EarlyWin<EarlyLifecycleApi>).GeoLeaf?.Core?.listMaps?.().length === 0,
            null,
            { timeout: MAP_TIMEOUT }
        );
        // Long enough for every late mount and debounced rebuild to have fired.
        await page.waitForTimeout(1500);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("[a11y] page passes WCAG 2.2 AA after a destroy → recreate cycle", async ({ page }) => {
        await waitForMap(page);
        const state = await readMapState(page);

        await page.evaluate(
            (mapId) => (window as Win<LifecycleApi>).GeoLeaf.Core.destroy(mapId),
            state.id
        );
        await page.evaluate(
            (s) =>
                (window as Win<LifecycleApi>).GeoLeaf.Core.init({
                    mapId: s.id,
                    center: s.center,
                    zoom: s.zoom,
                }),
            state
        );
        await page.waitForFunction(
            (sel) => document.querySelectorAll(sel).length === 1,
            CANVAS_SELECTOR,
            { timeout: MAP_TIMEOUT }
        );

        const results = await scanPage(page);
        expect(results.violations).toEqual([]);
    });
});
