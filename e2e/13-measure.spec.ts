// E2E: 13-measure (@geoleaf-plugins/measure) — deploy-core (port 8766), LAZY.
//
// Sprint S7 (plugin-validation). measure is registered LAZY in init.js
// (`registerLazy('measure')` + `registerLazyForAction('measure','measure')`):
// `GeoLeaf.Measure`, the options of the tool and the lazy bundle only exist once the
// plugin is loaded (its button in the menu, or `GeoLeaf.plugins.load('measure')`).
// `armMeasure()` reproduces that load; the boot-state test asserts the real lazy
// boundary (namespace + bundle absent before first use).
//
// DOM contract — packages/plugins/measure/src/tool-options.ts:
//   - the tool         the function `measure.tool` of the menu
//   - its options      .gl-shell__options, in the left pane: the kinds of measure, the value, the
//                      units, « Details », « Clear », « Export » — buttons found by their names
//   - armed kind       aria-pressed="true"; starting the tool arms the first one, distance
//
// Tools capture pointer events on the map canvas:
//   - distance / polygon: DOM-capture click/dblclick on the container (target === canvas)
//   - gps:      its own navigator.geolocation.watchPosition (independent of the
//               geoloc control) → a fake watchPosition drives it
// The drag-based surface tools (rect, circle) rely on MapLibre's own map mouse
// events (mousedown/mousemove/mouseup), which are NOT raised by Playwright's
// synthetic mouse input in headless — their MOUSE path is covered by unit tests
// (tool-rect.test.ts / tool-circle.test.ts); the e2e proves a surface measure via
// the polygon tool (DOM-capture), like distance — a recorded finding.
// ⚠️ "They are covered by unit tests" held for BOTH paths until 2026-08-14,
// when these tools received a touch path: that one is proven in a real
// browser by `e2e/33-measure-drag.touch.spec.ts` (`chromium-touch` project,
// drag via CDP `Input.dispatchTouchEvent`). Playwright's limit bears on its
// synthetic mouse, not on its touch input.
// The public API `startMeasure()` only sets the active-button state; the drawing
// handlers are wired by the options' onToolSelect (a click on a kind) — so this
// spec drives the kinds through the options' buttons (see CDC §Validation S7, finding).
//
// NOTE: deploy-core ships a PWA service worker → serviceWorkers:'block' for
// deterministic chunk loading + fake-geolocation injection. Run after
// `npm run build:deploy:all`.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { scanComponent } from "./helpers/axe-config.js";
import { pressFunction, startTool, toolOptions } from "./helpers/shell.js";
import type { EarlyCoreMapApi, EarlyWin, PluginsApi, Win } from "./helpers/page-api.js";

const MEASURE_CHUNK = /geoleaf-measure\.plugin\.js/;
/** The name of each kind's button among the options, in the languages the page may boot in. */
const KINDS = {
    distance: /^Distance$/,
    gps: /^GPS$/,
    polygon: /^Polygone?$/,
} as const;

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** The measure units, as the plugin reads and returns them. */
interface MeasureUnits {
    distance: string;
    area: string;
}

/** The documented public surface of the measure plugin. */
interface MeasureSurface {
    startMeasure(...args: unknown[]): unknown;
    stopMeasure(): void;
    clearAll(...args: unknown[]): unknown;
    getCollection(): { features: { geometry?: { type?: string } }[] };
    exportGeoJSON(options: { download: boolean }): Promise<Blob>;
    setUnits(units: MeasureUnits): void;
    getUnits(): MeasureUnits;
    getPrintableAnnotations(...args: unknown[]): unknown;
    registerMeasureType(...args: unknown[]): unknown;
}

/** What this spec calls on the page once the plugin is loaded. */
interface Api extends PluginsApi {
    Measure: MeasureSurface;
}

/** A position fix, as the Geolocation API hands it to a watcher. */
interface Fix {
    coords: {
        longitude: number;
        latitude: number;
        accuracy: number;
        altitude: null;
        altitudeAccuracy: null;
        heading: null;
        speed: null;
    };
    timestamp: number;
}

/** `window` with the hook the GPS test lays to fire fake position fixes. */
type GeoFireWin = Window &
    typeof globalThis & { __measGeoFire: (lng: number, lat: number, ts: number) => void };

/** A rectangle of the viewport. */
interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** Navigates, waits for the map, and returns the collected page errors. */
async function boot(page: Page): Promise<string[]> {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("/");
    await waitMapUsable(page);
    return errors;
}

/**
 * Waits until the application can be used: the native map loaded, then the boot veil gone.
 *
 * ⚠️ Called again after a `reload()`. A spec that acts on the reloaded page without it acts
 * before the app exists — measured: a measure action fired before the native map exists is a
 * silent no-op, and one fired before its style loads throws "Style is not done loading". A
 * pointer user cannot get there (the `#gl-loader` veil covers the page until the app is
 * ready); a spec can.
 */
async function waitMapUsable(page: Page): Promise<void> {
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
    // Wait until the native MapLibre map is loaded (drawing relies on project/unproject).
    await page.waitForFunction(
        () => {
            const m = (
                window as EarlyWin<EarlyCoreMapApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            return !!m && typeof m.loaded === "function" && m.loaded();
        },
        null,
        { timeout: 15000 }
    );
    // The boot loader overlay intercepts pointer events until it clears.
    await page
        .locator("#gl-loader")
        .waitFor({ state: "hidden", timeout: 10000 })
        .catch(() => {});
}

/**
 * Loads the lazy measure plugin without its tool, and waits for its API. Never before
 * `openOptions`: the press of the function is what loads the plugin there.
 */
async function armMeasure(page: Page): Promise<void> {
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("measure"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Measure === "object",
        null,
        { timeout: 10000 }
    );
}

/** Starts the tool from its function in the menu, and waits for its options and its API. */
async function openOptions(page: Page): Promise<void> {
    const options = await startTool(page, "measure.tool");
    await expect(options.getByRole("button", { name: KINDS.distance })).toBeVisible();
}

/** Starts the tool and arms a kind with its button, returning once it is armed. */
async function activateTool(page: Page, kind: keyof typeof KINDS): Promise<void> {
    await openOptions(page);
    const btn = toolOptions(page).getByRole("button", { name: KINDS[kind] });
    // The start arms the first kind: pressed again, it would be put down.
    if ((await btn.getAttribute("aria-pressed")) !== "true") await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true", { timeout: 5000 });
    await page.waitForTimeout(300);
}

/** Returns the bounding box of the map canvas. */
async function canvasBox(page: Page): Promise<Box> {
    const cv = page.locator("#geoleaf-map canvas.maplibregl-canvas").first();
    await expect(cv).toBeVisible({ timeout: 10000 });
    const box = await cv.boundingBox();
    if (!box) throw new Error("canvas has no bounding box");
    return box;
}

/** Absolute viewport point at fractional (fx,fy) inside the canvas. */
function at(box: Box, fx: number, fy: number): { x: number; y: number } {
    return { x: Math.round(box.x + fx * box.width), y: Math.round(box.y + fy * box.height) };
}

function featureCount(page: Page): Promise<number> {
    return page.evaluate(
        () => (window as Win<Api>).GeoLeaf.Measure.getCollection().features.length
    );
}

// ---------------------------------------------------------------------------

test.describe("[measure] lazy boundary & options", () => {
    test("the namespace and the lazy bundle are both absent at boot", async ({ page }) => {
        await boot(page);
        const state = await page.evaluate(
            (re) => ({
                ns: typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Measure,
                chunk: performance
                    .getEntriesByType("resource")
                    .some((e) => new RegExp(re).test(e.name)),
            }),
            MEASURE_CHUNK.source
        );
        expect(state.ns).toBe("undefined");
        expect(state.chunk).toBe(false);
    });

    test("the measure function is in the menu at boot, and its press loads the plugin", async ({
        page,
    }) => {
        await boot(page);
        // Declared for the lazy action, the function is drawn before the bundle is there.
        await pressFunction(page, "measure.tool");
        await expect(page.locator('button[data-gl-function="measure.tool"]:visible')).toHaveCount(
            1
        );
        await expect
            .poll(() =>
                page.evaluate(
                    () => typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Measure === "object"
                )
            )
            .toBe(true);
    });

    test("loading the plugin fetches the bundle, mounts the API and shows the options", async ({
        page,
    }) => {
        await boot(page);
        await openOptions(page);

        const chunkLoaded = await page.evaluate(
            (re) =>
                performance.getEntriesByType("resource").some((e) => new RegExp(re).test(e.name)),
            MEASURE_CHUNK.source
        );
        expect(chunkLoaded).toBe(true);

        // At least the three groups of kinds (distance/gps, rect/circle/polygon, annotation).
        const kinds = await toolOptions(page).locator("button[aria-pressed]:has(svg)").count();
        expect(kinds).toBeGreaterThanOrEqual(4);
    });

    test("exposes the documented public API surface", async ({ page }) => {
        await boot(page);
        await armMeasure(page);
        const api = await page.evaluate(() => {
            const M = (window as Win<Api>).GeoLeaf.Measure;
            const members: (keyof MeasureSurface)[] = [
                "startMeasure",
                "stopMeasure",
                "clearAll",
                "getCollection",
                "exportGeoJSON",
                "setUnits",
                "getUnits",
                "getPrintableAnnotations",
                "registerMeasureType",
            ];
            return members.map((k) => typeof M[k]);
        });
        expect(api.every((t) => t === "function")).toBe(true);
    });
});

// ---------------------------------------------------------------------------

test.describe("[measure] tools (real pointer)", () => {
    test("distance: canvas clicks + dblclick commit a LineString measure", async ({ page }) => {
        const errors = await boot(page);
        await activateTool(page, "distance");

        const box = await canvasBox(page);
        const p1 = at(box, 0.45, 0.4);
        const p2 = at(box, 0.6, 0.55);
        const p3 = at(box, 0.7, 0.45);
        await page.mouse.click(p1.x, p1.y);
        await page.mouse.click(p2.x, p2.y);
        await page.mouse.click(p3.x, p3.y);
        await page.mouse.dblclick(p3.x, p3.y);

        await expect
            .poll(
                () =>
                    page.evaluate(() =>
                        (window as Win<Api>).GeoLeaf.Measure.getCollection().features.some(
                            (f) => f.geometry?.type === "LineString"
                        )
                    ),
                { timeout: 8000 }
            )
            .toBe(true);

        expect(errors.filter((e) => !/favicon|chrome-extension/.test(e))).toHaveLength(0);
    });

    // A tool used to leave `cursor: grab` inline on the canvas when it stopped. At rest that is
    // indistinguishable from the engine's own `grab`, but it overrides the engine's `:active`
    // rule, so dragging the map no longer showed `grabbing`. The first drag, before any measure,
    // is the witness that this probe can see `grabbing` at all.
    test("after a measure stops, dragging the map shows grabbing again", async ({ page }) => {
        const errors = await boot(page);
        const box = await canvasBox(page);
        const spot = at(box, 0.7, 0.75);

        /** Computed canvas cursor while the left button is held on `spot`. */
        async function cursorWhileDragging(): Promise<string> {
            await page.mouse.move(spot.x, spot.y);
            await page.mouse.down();
            const cursor = await page.evaluate(
                () =>
                    getComputedStyle(
                        document.querySelector(
                            "#geoleaf-map canvas.maplibregl-canvas"
                        ) as HTMLElement
                    ).cursor
            );
            await page.mouse.up();
            return cursor;
        }

        expect(await cursorWhileDragging()).toBe("grabbing");

        await activateTool(page, "distance");
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Measure.stopMeasure());

        const inline = await page.evaluate(
            () =>
                (document.querySelector("#geoleaf-map canvas.maplibregl-canvas") as HTMLElement)
                    .style.cursor
        );
        expect(await cursorWhileDragging()).toBe("grabbing");
        expect(inline).toBe("");

        expect(errors.filter((e) => !/favicon|chrome-extension/.test(e))).toHaveLength(0);
    });

    test("polygon: canvas clicks + dblclick commit a Polygon surface measure", async ({ page }) => {
        await boot(page);
        await activateTool(page, "polygon");

        const box = await canvasBox(page);
        const p1 = at(box, 0.4, 0.4);
        const p2 = at(box, 0.62, 0.42);
        const p3 = at(box, 0.6, 0.62);
        const p4 = at(box, 0.42, 0.6);
        await page.mouse.click(p1.x, p1.y);
        await page.mouse.click(p2.x, p2.y);
        await page.mouse.click(p3.x, p3.y);
        await page.mouse.dblclick(p4.x, p4.y);

        await expect
            .poll(
                () =>
                    page.evaluate(() =>
                        (window as Win<Api>).GeoLeaf.Measure.getCollection().features.some(
                            (f) => f.geometry?.type === "Polygon"
                        )
                    ),
                { timeout: 8000 }
            )
            .toBe(true);
    });

    test("gps: fake position fixes build a track that finishes as a feature", async ({ page }) => {
        await page.addInitScript(() => {
            const w = window as GeoFireWin;
            const cbs: ((fix: Fix) => void)[] = [];
            const fake = {
                watchPosition: (success: (fix: Fix) => void) => {
                    cbs.push(success);
                    return 7;
                },
                clearWatch: () => {},
                getCurrentPosition: () => {},
            };
            Object.defineProperty(navigator, "geolocation", {
                value: fake,
                configurable: true,
            });
            w.__measGeoFire = (lng, lat, ts) =>
                cbs.forEach((cb) =>
                    cb({
                        coords: {
                            longitude: lng,
                            latitude: lat,
                            accuracy: 5,
                            altitude: null,
                            altitudeAccuracy: null,
                            heading: null,
                            speed: null,
                        },
                        timestamp: ts,
                    })
                );
        });

        await boot(page);
        await activateTool(page, "gps");

        // Three fixes ~80 m apart, 10 s spacing (~8 m/s < gpsMaxJumpMps 25).
        const t0 = 1_700_000_000_000;
        await page.evaluate((t) => (window as GeoFireWin).__measGeoFire(2.35, 48.85, t), t0);
        await page.evaluate(
            (t) => (window as GeoFireWin).__measGeoFire(2.3508, 48.8505, t),
            t0 + 10_000
        );
        await page.evaluate(
            (t) => (window as GeoFireWin).__measGeoFire(2.3516, 48.851, t),
            t0 + 20_000
        );

        // Stop the tool → finishSession commits the collected track (≥2 vertices).
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Measure.stopMeasure());

        await expect.poll(() => featureCount(page), { timeout: 8000 }).toBeGreaterThan(0);
    });
});

// ---------------------------------------------------------------------------

test.describe("[measure] units, export, persistence, a11y", () => {
    test("setUnits / getUnits round-trip", async ({ page }) => {
        await boot(page);
        await armMeasure(page);
        const units = await page.evaluate(() => {
            const M = (window as Win<Api>).GeoLeaf.Measure;
            M.setUnits({ distance: "km", area: "ha" });
            return M.getUnits();
        });
        expect(units.distance).toBe("km");
        expect(units.area).toBe("ha");
    });

    test("exportGeoJSON returns a GeoJSON FeatureCollection Blob", async ({ page }) => {
        await boot(page);
        await armMeasure(page);
        const out = await page.evaluate(async () => {
            const blob = await (window as Win<Api>).GeoLeaf.Measure.exportGeoJSON({
                download: false,
            });
            const text = await blob.text();
            const parsed = JSON.parse(text);
            return {
                type: blob.type,
                fcType: parsed.type,
                isArray: Array.isArray(parsed.features),
            };
        });
        expect(out.type).toContain("geo+json");
        expect(out.fcType).toBe("FeatureCollection");
        expect(out.isArray).toBe(true);
    });

    test("persistence: a measure survives a page reload (localStorage)", async ({ page }) => {
        await boot(page);
        await activateTool(page, "polygon");

        const box = await canvasBox(page);
        const p1 = at(box, 0.4, 0.4);
        const p2 = at(box, 0.62, 0.42);
        const p3 = at(box, 0.6, 0.62);
        const p4 = at(box, 0.42, 0.6);
        await page.mouse.click(p1.x, p1.y);
        await page.mouse.click(p2.x, p2.y);
        await page.mouse.click(p3.x, p3.y);
        await page.mouse.dblclick(p4.x, p4.y);

        await expect.poll(() => featureCount(page), { timeout: 8000 }).toBeGreaterThan(0);
        const before = await featureCount(page);

        // 🛑 NO WAIT BEFORE THE RELOAD, and that is the subject. The write is debounced
        // (~300 ms); this test used to wait 600 ms "to let it flush", i.e. it proved the
        // measure survives a reload only if the user waits. Under load the timer fires later
        // than that — measured: 11 times out of 24 on two cores, the key was still absent
        // 600 ms after the measure was finished — and on the runner the reload won the race
        // 7 times out of 18. With no wait at all, the measure was lost every time: a real
        // user drawing then reloading lost it. The plugin now flushes a pending write on
        // `pagehide`; reloading at once is what proves it.
        await page.reload();
        await waitMapUsable(page);
        // Restoration from localStorage runs on the first start of the tool, not on plugin
        // load — start it to trigger it.
        await openOptions(page);

        await expect.poll(() => featureCount(page), { timeout: 8000 }).toBe(before);
    });

    test("the options of the measure tool pass a WCAG 2.2 AA axe scan", async ({ page }) => {
        const errors = await boot(page);
        await openOptions(page);
        const results = await scanComponent(page, ".gl-shell__options");
        expect(results.violations).toEqual([]);
        expect(errors.filter((e) => !/favicon|chrome-extension/.test(e))).toHaveLength(0);
    });
});
