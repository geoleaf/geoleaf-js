// E2E [touch]: the drag-based measure tools (circle, rect) must work with a finger.
// deploy-core (8766).
//
// 🛑 TWO LOCKS, CUMULATIVE — and neither is visible to a synthetic mouse.
//
// `createDragTool` (packages/plugins/measure/src/tools/tool-shared.ts) drives both tools
// from `map.on("mousedown")` → `map.on("mousemove")` → a one-shot `mouseup` on document.
// A finger drag emits NO compatibility mouse events at all, and even if one arrived, the
// `e.originalEvent?.button !== 0` guard rejects it — `undefined !== 0` is true. The type
// says as much: `MeasureMapMouseEvent.originalEvent` was declared `MouseEvent`.
//
// The second half of the report is a separate defect: nothing marks WHERE the finger
// landed. `gl-measure-vertices` exists and is styled, but `createDragTool` never called
// `updateVertices` — so the anchor was missing under the mouse too. Below 1 m of radius
// (circle) or 2 points (rect) the preview draws nothing either, so the user had no
// feedback whatsoever until the gesture was already large.
//
// ⚠️ The anchor is asserted MID-GESTURE, in its own test. On release the tool clears its
// preview, so a completed drag cannot observe it — and it is a capability the fix ADDS,
// not a regression it restores. Mixing it with the commit assertion would mix two reds of
// different natures.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { startTool } from "./helpers/shell.js";
import type { EarlyCoreMapApi, EarlyWin, Win } from "./helpers/page-api.js";
import { touchDrag, touchDragInspect } from "./helpers/touch.js";

/** The name of each kind's button among the options, in the languages the page may boot in. */
const KINDS = {
    circle: /^(Cercle|Circle)$/,
    rect: /^Rectangle$/,
} as const;

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** What this spec calls on the page once the measure plugin is loaded. */
interface Api {
    Measure: {
        getCollection(): { features: { properties?: Record<string, unknown> | null }[] };
    };
}

/** The namespace before the plugin is there: every member may be missing. */
interface EarlyApi extends EarlyCoreMapApi {
    Measure?: unknown;
}

/** A measure source of the map, read through its public face. */
interface MeasureSource {
    getData?: () => Promise<{ features?: unknown[] } | null>;
}

/** The bounding box of the map canvas, in viewport pixels. */
interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** Navigates and waits until the native map is loaded (drag relies on project/unproject). */
async function boot(page: Page): Promise<void> {
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
    await page.waitForFunction(
        () => {
            const m = (window as EarlyWin<EarlyApi>).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            return !!m && typeof m.loaded === "function" && m.loaded();
        },
        null,
        { timeout: 15000 }
    );
    await page
        .locator("#gl-loader")
        .waitFor({ state: "hidden", timeout: 10000 })
        .catch(() => {});
}

/** Starts the tool from the menu and arms a kind with a finger, returning once it is armed. */
async function activateTool(page: Page, kind: keyof typeof KINDS): Promise<void> {
    // The first press loads the plugin; the start arms the first kind, distance.
    const options = await startTool(page, "measure.tool");
    const btn = options.getByRole("button", { name: KINDS[kind] });
    await expect(btn).toBeVisible({ timeout: 5000 });
    if ((await btn.getAttribute("aria-pressed")) !== "true") await btn.tap();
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

/** True once the collection holds at least one feature of that measure type. */
function hasMeasure(page: Page, type: string): Promise<boolean> {
    return page.evaluate(
        (t) =>
            (window as Win<Api>).GeoLeaf.Measure.getCollection().features.some(
                (f) => f.properties?.["measureType"] === t
            ),
        type
    );
}

/** Feature count of a measure source. -1 = not measurable, which is not the same as empty. */
function srcCount(page: Page, id: string): Promise<number> {
    return page.evaluate(async (sid) => {
        const native = (window as EarlyWin<EarlyApi>).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
        let src: MeasureSource | undefined;
        try {
            src = native?.getSource?.(sid) as MeasureSource | undefined;
        } catch {
            return -1;
        }
        if (!src || typeof src.getData !== "function") return -1;
        const fc = await src.getData();
        return (fc?.features ?? []).length;
    }, id);
}

test.beforeEach(async ({ page }) => {
    await boot(page);
});

// Both tools share `createDragTool`, but their validity thresholds differ — metres for the
// circle, screen pixels for the rect — so a touch path that mis-feeds one can still satisfy
// the other. Covering only one would leave half the fix unguarded.
for (const tool of ["circle", "rect"] as const) {
    test(`[touch][measure] ${tool} — a one-finger drag commits a measure`, async ({ page }) => {
        await activateTool(page, tool);
        const box = await canvasBox(page);

        // WITNESS: nothing of this type exists yet, so the assertion below cannot pass on
        // a leftover from another tool or from the profile.
        expect(await hasMeasure(page, tool)).toBe(false);

        await touchDrag(page, at(box, 0.35, 0.35), at(box, 0.65, 0.6));

        await expect.poll(() => hasMeasure(page, tool), { timeout: 8000 }).toBe(true);
    });
}

test("[touch][measure] the anchor is visible while the gesture is still in progress", async ({
    page,
}) => {
    await activateTool(page, "circle");
    const box = await canvasBox(page);

    expect(await srcCount(page, "gl-measure-vertices")).toBe(0);

    let midGesture = -1;
    await touchDragInspect(page, at(box, 0.35, 0.35), at(box, 0.65, 0.6), async () => {
        midGesture = await srcCount(page, "gl-measure-vertices");
    });

    // The whole point of the report: the user could not tell where they had
    // tapped. The anchor must be painted from the press, before the gesture
    // is large enough to draw anything else.
    expect(midGesture).toBeGreaterThan(0);

    // ...and it must not linger once the gesture is over.
    await expect.poll(() => srcCount(page, "gl-measure-vertices"), { timeout: 5000 }).toBe(0);
});
