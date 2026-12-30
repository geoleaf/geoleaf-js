// E2E: 14-print (@geoleaf-plugins/print) — deploy-core (port 8766), LAZY.
//
// Plugin-validation suite. print is registered LAZY in init.js
// (`registerLazy('print')` + `registerLazyForAction('print','print')`):
// `GeoLeaf.Print`, the toolbar action and the lazy bundle only exist once the
// plugin is loaded (its button in the menu, or `GeoLeaf.plugins.load('print')`).
//
// DOM contract:
//   - print panel        .gl-print-panel, in the left pane, opened by `print.panel`
//   - area button        .gl-print-area: starts the choice of the area, a tool of the map
//   - emprise overlay   .gl-emprise-overlay  (area-selector.ts — DOM events on
//                        an overlay div + document, NOT MapLibre map events, so a
//                        real Playwright drag CAN draw the rectangle)
//   - drawn rect         .gl-emprise-rect; the way out is « Finish », among the tool's options
//   - title input        #gl-print-title
//   - checkboxes         #gl-print-chk-scale | #gl-print-chk-north | #gl-print-chk-legend
//   - format select      .gl-print-format-select   (A4 / A3)
//   - scale locked       .gl-print-scale-locked    (🔒 1:n)
//   - export buttons     .gl-print-btn--pdf | .gl-print-btn--jpg
//
// jsPDF lazy chunk (lazy-chunk refactor): pdf-exporter.ts loads jsPDF via a dynamic
// `import("jspdf")`, so it lands in a separate chunk `geoleaf-print.jspdf-<hash>.js`
// (+ its optional html2canvas/dompurify deps as their own chunks) that the browser
// only fetches on the FIRST PDF export — never at plugin load. This is asserted via
// performance resource timing. The jsPDF import precedes any canvas.toDataURL(), so
// it loads even when the offscreen basemap canvas is CORS-tainted (the SecurityError
// is then caught → console.warn, never an uncaught pageerror).
//
// Blob + MIME are asserted deterministically via GeoLeaf.Print._getExporter(fmt) on
// a synthetic (never-tainted) canvas — this proves the exporter wiring + the jsPDF
// dynamic import produce a valid Blob, independent of the offscreen map render.
//
// NOTE: deploy-core ships a PWA service worker → serviceWorkers:'block' for
// deterministic chunk loading. Run after `npm run build:deploy:all`.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { scanComponent } from "./helpers/axe-config.js";
import { openPane, pressFunction, toolOptions } from "./helpers/shell.js";
import type { EarlyCoreMapApi, EarlyWin, PluginsApi, Win } from "./helpers/page-api.js";

/** The options an exporter of the print plugin receives. */
interface ExportOptions {
    format: string;
    orientation: string;
    widthMm: number;
    heightMm: number;
    quality: number;
}

/** An exporter of the print plugin: a canvas in, a typed Blob out. */
type Exporter = (canvas: HTMLCanvasElement, options: ExportOptions) => Promise<Blob>;

/** The members of `GeoLeaf.Print` this spec reads, once the lazy plugin is loaded. */
interface PrintApi {
    Print: Record<string, unknown> & { _getExporter(format: string): Exporter };
}

/** The latch `armPreviewReady` lays on `window`. */
interface PreviewLatch {
    __glPreviewReady?: boolean;
}

/** A rectangle of the viewport, as `boundingBox()` gives it. */
interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

const PANEL = ".gl-shell__pane .gl-print-panel";
const PRINT_CHUNK = /geoleaf-print\.plugin\.js/;
const OVERLAYS_CHUNK = /geoleaf-print\.map-overlays-/;
const LEGEND_CHUNK = /geoleaf-print\.legend-inline-/;
const JSPDF_CHUNK = /geoleaf-print\.jspdf-/;
const HTML2CANVAS_CHUNK = /geoleaf-print\.html2canvas/;

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** Navigates, waits for the map, and returns the collected page errors. */
async function boot(page: Page): Promise<string[]> {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    // A profile may load 100+ layer styles/tiles → the default 250-entry
    // resource-timing buffer overflows and drops the late jsPDF chunk request.
    // Enlarge it so resourceLoaded() reliably sees on-demand chunks.
    await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
    // Wait until the native MapLibre map is loaded (emprise unproject relies on it).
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
    return errors;
}

/** Loads the lazy print plugin (what the function of the menu does) and waits for its API. */
async function armPrint(page: Page): Promise<void> {
    await page.evaluate(() => (window as Win<PluginsApi>).GeoLeaf.plugins.load("print"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<Partial<PrintApi>>).GeoLeaf?.Print === "object",
        null,
        { timeout: 10000 }
    );
}

/** Returns whether a resource matching `re` has been requested by the page. */
function resourceLoaded(page: Page, re: RegExp): Promise<boolean> {
    return page.evaluate(
        (src) => performance.getEntriesByType("resource").some((e) => new RegExp(src).test(e.name)),
        re.source
    );
}

/**
 * Arms a one-shot latch on `geoleaf:print:preview:ready`.
 *
 * ⚠️ ARMED BEFORE THE ACTION, always: arming afterwards would run after the event, and on
 * a fast machine it would already have passed.
 */
async function armPreviewReady(page: Page): Promise<void> {
    await page.evaluate(() => {
        const w = window as Window & PreviewLatch;
        w.__glPreviewReady = false;
        document.addEventListener(
            "geoleaf:print:preview:ready",
            () => {
                w.__glPreviewReady = true;
            },
            { once: true }
        );
    });
}

/**
 * Waits for the latch armed by `armPreviewReady`.
 *
 * ⚠️ 240 s, and this budget MUST stay STRICTLY ABOVE the print plugin's `IDLE_TIMEOUT_MS`
 * (180 s today) — the two are IN SERIES, not an independent setting. A slow off-screen
 * render consumes the plugin's own budget FIRST, and only then does the composition run.
 * Setting them equal (both at 90 s, 2026-08-01) makes the event unobservable and has the
 * suite return an opaque "wait timeout" INSTEAD of the console error which does say what
 * really happened.
 */
async function waitPreviewReady(page: Page): Promise<void> {
    await page.waitForFunction(
        () => (window as Window & PreviewLatch).__glPreviewReady === true,
        null,
        { timeout: 240000 }
    );
}

/**
 * Runs `fn`, then waits for the print re-composition it triggers to ACTUALLY finish.
 *
 * ⚠️ WHY THIS IS NOT A FLAKE, AND WHY A LONGER TIMEOUT DOES NOT SUFFICE.
 *
 * Changing the format debounces 150 ms, then launches an off-screen map capture + a
 * composition. On a 2-4 core runner that work SATURATES THE MAIN THREAD for several
 * seconds, and the next interaction expires on `actionTimeout` WITHOUT THE ELEMENT HAVING
 * MOVED.
 *
 * Measured on 2026-08-01, and both measurements count:
 *   • the checkbox does NOT move after the format change (0 movement over 6 s, sampled
 *     every 80 ms) — the "layout shift" hypothesis is FALSE;
 *   • under ×8 CPU throttling, `uncheck()` fails at **10,005 ms**, exactly the CI
 *     signature; with this wait, the recomposition settles then the interaction passes.
 *
 * ⚠️ AT WHICH STAGE IT BLOCKS — established on 2026-09-09, and the earlier entry had it
 * WRONG BY OMISSION rather than by mistake. The 5 clicks that fell in CI on 08-01 (run
 * 30703087739) all printed
 *
 *     - element is visible, enabled and stable      ← the stability check PASSES
 *     - performing click action                     ← the block is HERE
 *
 * so the latency is in the renderer's DISPATCH ack, not in actionability. That entry then
 * said no call log of the `uncheck` had survived, so its own stage stayed "not
 * established". Run 34327527370 established it: the `uncheck` prints the SAME five lines
 * and stops at the same one, three attempts in a row.
 *
 * 🛑 AND THE ORACLE WAS THE DEFECT. This helper waited on `geoleaf:print:render:end`,
 * which fires from `OffscreenSession.resize()`'s `finally` — i.e. when the off-screen
 * MapLibre goes idle, while `_copyCanvas`, `createComposedCanvas` and `toDataURL` are all
 * still ahead (~17 Mpx of synchronous work in A3@300dpi). The wait therefore RETURNED
 * INTO the heaviest block. Waiting for the real signal is correct by construction, where a
 * wider budget only bets on a duration — but the signal has to mean what it says, and that
 * one did not. `geoleaf:print:preview:ready` fires when `previewImg.src` carries an image.
 *
 * ⚠️ The product side of the same finding: the band toggles now debounce like the format
 * selector, so a checkbox click no longer runs a full composition inside its own event
 * dispatch. `actionTimeout` was moreover raised to 30 s on 08-01 — complementary, not
 * redundant.
 *
 * ⚠️ The real durations, measured under `taskset -c 0,1`, and the FIRST switch dominates:
 *     A4→A3 (1st) 109,280 ms · A3→A4 28,062 ms · A4→A3 (2nd) 34,819 ms
 * A budget set on a warm sample (~36 s) was already laid here, then disproven by the cold
 * measurement. Calibrate on the COLD switch, never on an average.
 *
 * @param fn Action triggering the recomposition.
 */
async function withRenderSettled(page: Page, fn: () => Promise<unknown>): Promise<void> {
    await armPreviewReady(page);
    await fn();
    await waitPreviewReady(page);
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

/** Opens the panel from its function in the menu: the page shows the current view at once. */
async function openPrint(page: Page): Promise<void> {
    await openPane(page, "print.panel");
    await expect(page.locator(PANEL)).toBeVisible({ timeout: 8000 });
}

/**
 * Chooses the area on the map, from the panel: a real drag, told at its release — nothing has to
 * be confirmed. « Finish » ends the choice, and the panel is still there.
 */
async function drawArea(page: Page): Promise<void> {
    await page.locator(".gl-print-area").click();
    await expect(page.locator(".gl-emprise-overlay")).toBeVisible({ timeout: 8000 });
    const box = await canvasBox(page);
    const start = at(box, 0.45, 0.32);
    const mid = at(box, 0.55, 0.45);
    const end = at(box, 0.65, 0.55);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.move(end.x, end.y);
    await page.mouse.up();
    await expect(page.locator(".gl-emprise-rect")).toBeVisible({ timeout: 5000 });
    await toolOptions(page)
        .getByRole("button", { name: /^(Terminer|Finish)$/ })
        .click();
    await expect(page.locator(".gl-emprise-overlay")).toBeHidden();
    await expect(page.locator(PANEL)).toBeVisible({ timeout: 8000 });
}

// ---------------------------------------------------------------------------

test.describe("[print] lazy boundary & API", () => {
    test("the namespace and the lazy bundle are both absent at boot", async ({ page }) => {
        await boot(page);
        const ns = await page.evaluate(
            () => typeof (window as EarlyWin<Partial<PrintApi>>).GeoLeaf?.Print
        );
        expect(ns).toBe("undefined");
        expect(await resourceLoaded(page, PRINT_CHUNK)).toBe(false);
    });

    test("the print function is in the menu at boot, and its press loads the plugin", async ({
        page,
    }) => {
        await boot(page);
        // Declared for the lazy action, the function is drawn before the bundle is there.
        await pressFunction(page, "print.panel");
        await expect(page.locator('button[data-gl-function="print.panel"]:visible')).toHaveCount(1);
        await expect.poll(() => resourceLoaded(page, PRINT_CHUNK)).toBe(true);
    });

    test("loading the plugin fetches the bundle and mounts the documented API", async ({
        page,
    }) => {
        await boot(page);
        await armPrint(page);
        expect(await resourceLoaded(page, PRINT_CHUNK)).toBe(true);
        const api = await page.evaluate(() => {
            const P = (window as Win<PrintApi>).GeoLeaf.Print;
            return [
                "openPrintFlow",
                "captureExtent",
                "captureViewport",
                "exportImage",
                "exportPDF",
                "registerExporter",
                "registerPageFormat",
            ].map((k) => typeof P[k]);
        });
        expect(api.every((t) => t === "function")).toBe(true);
    });
});

// ---------------------------------------------------------------------------

test.describe("[print] panel and area (real pointer)", () => {
    test("the function opens the panel; a real drag chooses the area of its page", async ({
        page,
    }) => {
        // Two off-screen renders, the view then the area: the budget of the PDF journey.
        test.setTimeout(660000);
        const errors = await boot(page);
        await withRenderSettled(page, () => openPrint(page));
        // The scale is the map's own, locked (🔒): the area chooses the place, not the scale.
        const scale = page.locator(".gl-print-scale-locked");
        await expect(scale).toBeVisible();
        const shownScale = (await scale.textContent()) ?? "";
        const preview = page.locator(".gl-print-preview-img");
        const pageOfTheView = await preview.getAttribute("src");
        await withRenderSettled(page, () => drawArea(page));
        expect(await preview.getAttribute("src")).not.toBe(pageOfTheView);
        await expect(scale).toHaveText(shownScale);
        const formats = await page.locator(".gl-print-format-select option").allTextContents();
        expect(formats).toContain("A4");
        expect(formats).toContain("A3");
        // Composition checkboxes (scale + north arrow always present).
        await expect(page.locator("#gl-print-chk-scale")).toBeAttached();
        await expect(page.locator("#gl-print-chk-north")).toBeAttached();

        expect(errors.filter((e) => !/favicon|chrome-extension/.test(e))).toHaveLength(0);
    });

    test("format A4→A3 switch and checkbox toggles drive the panel without errors", async ({
        page,
    }) => {
        // ⚠️ Budget SPECIFIC to this test, like the PDF journey's below. This
        // test does ONE A4→A3 switch, i.e. the COLD one: 109,280 ms on its own
        // under `taskset -c 0,1` (measurement at `withRenderSettled`'s
        // docblock), plus boot, extent and panel. The global 60 s of
        // `playwright.config.js` cannot contain that, and the other 38 specs
        // need not pay this ceiling.
        //
        // ⚠️ RAISED from 300 s on 2026-09-09, and it is a MISE EN SÉRIE, not a
        // margin bought to make a red go green: `waitPreviewReady` may itself
        // spend 240 s (strictly above the plugin's 180 s `IDLE_TIMEOUT_MS`, see
        // its docblock), and boot, extent, panel and the 30 s `actionTimeout` of
        // the `uncheck` all come ON TOP. 300 s could no longer contain the sum.
        test.setTimeout(360000);

        const errors = await boot(page);
        await openPrint(page);
        await drawArea(page);

        // ⚠️ The recomposition the format change triggers must be AWAITED: it
        // saturates the main thread, and the next interaction would expire
        // without the element having moved. See `withRenderSettled` for the
        // measurement.
        await withRenderSettled(page, () =>
            page.locator(".gl-print-format-select").selectOption("A3")
        );
        await expect(page.locator(".gl-print-format-select")).toHaveValue("A3");
        // Toggle the north-arrow checkbox (recompose, no throw).
        const north = page.locator("#gl-print-chk-north");
        await north.uncheck();
        await expect(north).not.toBeChecked();
        await page.locator("#gl-print-title").fill("Zone d’étude — secteur Nord");

        expect(errors.filter((e) => !/favicon|chrome-extension/.test(e))).toHaveLength(0);
    });
});

// ---------------------------------------------------------------------------

test.describe("[print] jsPDF lazy chunk & export", () => {
    test("jsPDF is NOT loaded at plugin load and IS loaded on the first PDF export", async ({
        page,
    }) => {
        const errors = await boot(page);
        await armPrint(page);
        // Plugin loaded, but jsPDF must still be absent (dynamic import not yet run).
        expect(await resourceLoaded(page, JSPDF_CHUNK)).toBe(false);
        // The annotations' code and the legend's come ahead of any sheet: the network may be
        // gone by then.
        await expect.poll(() => resourceLoaded(page, OVERLAYS_CHUNK)).toBe(true);
        await expect.poll(() => resourceLoaded(page, LEGEND_CHUNK)).toBe(true);

        // First PDF export → pdfExporterFn runs `await import("jspdf")`.
        const ok = await page.evaluate(async () => {
            const c = document.createElement("canvas");
            c.width = 32;
            c.height = 32;
            const exporter = (window as Win<PrintApi>).GeoLeaf.Print._getExporter("pdf");
            const blob = await exporter(c, {
                format: "pdf",
                orientation: "portrait",
                widthMm: 210,
                heightMm: 297,
                quality: 0.9,
            });
            return blob instanceof Blob;
        });
        expect(ok).toBe(true);
        expect(await resourceLoaded(page, JSPDF_CHUNK)).toBe(true);
        // The optional html2canvas/dompurify deps are only used by jsPDF.html() —
        // never pulled by addImage(), so they stay out of the export path.
        expect(await resourceLoaded(page, HTML2CANVAS_CHUNK)).toBe(false);

        expect(errors.filter((e) => !/favicon|chrome-extension/.test(e))).toHaveLength(0);
    });

    test("the pdf and jpg exporters produce valid typed Blobs (synthetic canvas)", async ({
        page,
    }) => {
        await boot(page);
        await armPrint(page);
        const out = await page.evaluate(async () => {
            const mk = () => {
                const c = document.createElement("canvas");
                c.width = 48;
                c.height = 32;
                const ctx = c.getContext("2d");
                if (ctx) {
                    ctx.fillStyle = "#3388ff";
                    ctx.fillRect(0, 0, 48, 32);
                }
                return c;
            };
            const P = (window as Win<PrintApi>).GeoLeaf.Print;
            const pdf = await P._getExporter("pdf")(mk(), {
                format: "pdf",
                orientation: "portrait",
                widthMm: 210,
                heightMm: 297,
                quality: 0.9,
            });
            const jpg = await P._getExporter("jpg")(mk(), {
                format: "jpg",
                orientation: "portrait",
                widthMm: 210,
                heightMm: 297,
                quality: 0.9,
            });
            return {
                pdfType: pdf.type,
                pdfSize: pdf.size,
                jpgType: jpg.type,
                jpgSize: jpg.size,
            };
        });
        expect(out.pdfType).toBe("application/pdf");
        expect(out.pdfSize).toBeGreaterThan(0);
        expect(out.jpgType).toBe("image/jpeg");
        expect(out.jpgSize).toBeGreaterThan(0);
    });

    test("the real PDF button (full parcours) produces a .pdf download + loads jsPDF", async ({
        page,
    }) => {
        // ⚠️ This one failed on NO action: it overran the test's TOTAL budget
        // (60 s, `playwright.config.js`). It chains an off-screen render in
        // software WebGL, an A4@300dpi composition and a dynamic jsPDF
        // import — its own comment already says "heavy in software
        // rendering". On the runner (~5× slower than this host) 60 s do not
        // suffice. Budget carried by the test, not globally: the other 38
        // have no reason to pay for this one.
        //
        // ⚠️ RAISED from 180 s on 2026-09-09, and 180 was STRUCTURALLY WRONG: it
        // was EQUAL to the plugin's `IDLE_TIMEOUT_MS`, the very trap this file
        // already documents for the 90/90 pair — a budget equal to the one it
        // waits behind makes the signal unobservable and returns an opaque wait
        // instead of the error that says what happened. The sum here is
        // `waitPreviewReady` (up to 240 s, twice: the view, then the area) + the
        // 90 s download wait + boot, extent and panel.
        test.setTimeout(660000);
        const errors = await boot(page);
        // Not at startup: opening the tool brings it, so that a PDF can leave without a network.
        expect(await resourceLoaded(page, JSPDF_CHUNK)).toBe(false);

        // Wait for the off-screen render to populate the preview (export needs the
        // cached map canvas). A data: preview src also proves the canvas is NOT
        // CORS-tainted → the export's toDataURL will succeed too.
        //
        // 🛑 A SIGNAL, NOT A POLL. This was `expect.poll(..., { timeout: 45000 })`,
        // and 45 s is BELOW the product's own documented floor: `offscreen-render.ts`
        // measures 109,280 ms for a cold composition on 2 cores and carries a 180 s
        // backstop. It was a budget calibrated on a warm machine — exactly the fault
        // `withRenderSettled`'s docblock describes and then forbids. It cost three
        // nightly crons, and the symptom (`Expected: true / Received: false`) named
        // nothing. Armed BEFORE the panel opens: `_bootSession` paints the first
        // preview by itself.
        await withRenderSettled(page, () => openPrint(page));
        await withRenderSettled(page, () => drawArea(page));
        expect(
            await page.evaluate(() => {
                const img = document.querySelector<HTMLImageElement>(".gl-print-preview-img");
                return !!img && typeof img.src === "string" && img.src.startsWith("data:");
            })
        ).toBe(true);

        // Click PDF → compose the A4@300dpi plate (heavy in software rendering),
        // then pdfExporterFn → import('jspdf') → downloadBlob fires a real download.
        const [download] = await Promise.all([
            page.waitForEvent("download", { timeout: 90000 }),
            page.locator(".gl-print-btn--pdf").click(),
        ]);
        expect(download.suggestedFilename()).toMatch(/\.pdf$/);
        expect(await resourceLoaded(page, JSPDF_CHUNK)).toBe(true);

        // The tainted-canvas branch surfaces as a caught console.error/warn, never an
        // uncaught error — the page must stay clean throughout.
        //
        // ⚠️ This sentence was FALSE until 2026-09-09 and nothing could tell: neither
        // `_recompose` nor `_bootSession` had a `catch`, and both were called as
        // `void …`, so a SecurityError was swallowed whole — empty preview, spinner
        // hidden all the same (`render:end` fires from a `finally`), not one word
        // logged. It is true now because the plugin reports it.
        expect(errors.filter((e) => !/favicon|chrome-extension/.test(e))).toHaveLength(0);
    });
});

// ---------------------------------------------------------------------------

test.describe("[print] a11y", () => {
    test("the open print panel passes a WCAG 2.2 AA axe scan", async ({ page }) => {
        const errors = await boot(page);
        await openPrint(page);
        const results = await scanComponent(page, ".gl-print-panel");
        // `.gl-print-btn--pdf` sits on an --gl-color-accent background and reads
        // --gl-color-accent-contrast (dark on the light-theme peach accent). This scan
        // judges the PANEL only — the pairing is held for every sheet by
        // `scripts/verify-css-accent-contrast.cjs`, not by this test.
        expect(results.violations).toEqual([]);
        expect(errors.filter((e) => !/favicon|chrome-extension/.test(e))).toHaveLength(0);
    });
});
