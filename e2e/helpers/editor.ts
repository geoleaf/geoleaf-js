// Entering the editor and arming one of its shapes — the gestures of every editor spec, written
// once: several inline copies drift apart until a fix lands in one of them.

import type { BrowserContext, Locator, Page } from "@playwright/test";
import { expect } from "./test.js";
import { startTool, toolOptions } from "./shell.js";
import type {
    CoreMapApi,
    EarlyCoreMapApi,
    EarlyWin,
    LayersApi,
    PluginsApi,
    Win,
} from "./page-api.js";
import type { LayerConfig } from "./reference-profile.js";

/** The namespace before the editor is there: every member may be missing. */
interface EarlyEditorApi extends EarlyCoreMapApi {
    Editor?: unknown;
}

/**
 * Waits for the engine map. The editor wires itself on it: loaded earlier, its namespace is
 * there but the drawing tool has no map to draw on and the sync handler is not registered yet.
 *
 * 🛑 `#geoleaf-map` VISIBLE IS NOT THIS: the container is in the page's markup, so it is
 * visible while the profile bundle is still in flight. A spec that loaded the editor on that
 * signal passed or failed with the machine's speed.
 */
async function waitEditorMap(page: Page): Promise<void> {
    await page.waitForFunction(
        () => !!(window as EarlyWin<EarlyCoreMapApi>).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.(),
        null,
        { timeout: 25000 }
    );
}

/** An option of the drawing tool: a shape, the selection, or the deletion. */
type DrawOption = "point" | "line" | "polyline" | "polygon" | "select" | "delete" | "undo" | "redo";

/** The names of the options, in the two languages the specs boot the application in. */
const OPTION_NAMES: Record<DrawOption, RegExp> = {
    point: /^Point$/,
    line: /^(Ligne|Line)$/,
    polyline: /^(Polyligne|Polyline)$/,
    polygon: /^(Polygone|Polygon)$/,
    select: /^(Sélection|Select)$/,
    delete: /^(Supprimer|Delete)$/,
    // Named by what they would undo, once there is something: only the start is sure.
    undo: /^(Annuler|Undo)/,
    redo: /^(Rétablir|Redo)/,
};

/** The button of an option of the drawing tool. Nothing matches while the tool does not run. */
const drawOption = (page: Page, option: DrawOption): Locator =>
    toolOptions(page).getByRole("button", { name: OPTION_NAMES[option] });

/**
 * Loads the lazy editor plugin, once the map and the interface are there, without entering the
 * tool. The interface comes after the map: a tool started before it has nobody to run it.
 */
async function loadEditor(page: Page): Promise<void> {
    await waitEditorMap(page);
    await expect(page.locator(".gl-shell")).toBeVisible({ timeout: 20000 });
    await page.evaluate(() => (window as Win<PluginsApi>).GeoLeaf.plugins.load("editor"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<EarlyEditorApi>).GeoLeaf?.Editor === "object",
        null,
        { timeout: 15000 }
    );
}

/** Enters the drawing tool, unless it runs. */
async function enterDrawTool(page: Page): Promise<void> {
    await startTool(page, "editor.draw");
}

/**
 * Enters the drawing tool by its button, and arms a shape (or the selection).
 *
 * 🛑 BY THE BUTTONS, not `Editor.setActiveTool`. That API shows the shape as armed and nothing
 * else: the Terra Draw adapter is loaded by the press of the option, so calling the API directly
 * leaves it unloaded and every later gesture lands on nothing.
 *
 * ⚠️ `td-point` in the style is the proof that `start()` has run — the adapter arms
 * asynchronously, and a spec that clicks before it does draws nothing, silently. What is left is
 * the pending `setMode()`, one microtask away: hence the short settle.
 *
 * @returns The button of the shape, pressed.
 */
async function armShape(page: Page, shape: Exclude<DrawOption, "delete">): Promise<Locator> {
    await enterDrawTool(page);
    const button = drawOption(page, shape);
    if ((await button.getAttribute("aria-pressed")) !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true", { timeout: 8000 });
    await page.waitForFunction(
        () => {
            const native = (
                window as EarlyWin<EarlyCoreMapApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            try {
                return !!native?.getLayer("td-point");
            } catch {
                return false;
            }
        },
        null,
        { timeout: 20000 }
    );
    await page.waitForTimeout(300);
    return button;
}

/** Loads the editor and arms the selection. */
async function armEditor(page: Page): Promise<void> {
    await loadEditor(page);
    await armShape(page, "select");
}

/**
 * Makes the profile's editable layers accept points, lines AND polygons, for a spec whose
 * subject is the drawing engine rather than the profile.
 *
 * 🛑 A creation tool that no editable layer accepts is offered DISABLED (editor 1.6.5): drawn
 * anyway, it opened a form with no layer to file the shape in. The demo profile's only
 * editable layer takes points, so the line and polygon tools are greyed there — rightly — and
 * a spec tracing a line must first give the line somewhere to go.
 *
 * ⚠️ On `profile-bundle.json`, not on the layer's own config: the deploy inlines every layer
 * config into the bundle (see spec 38). Laid on the CONTEXT, before the page loads.
 *
 * @returns Live count of layers widened — the witness the route bit; a spec reads it after
 *   the page has loaded.
 */
async function acceptEveryGeometry(context: BrowserContext): Promise<{ widened: number }> {
    const witness = { widened: 0 };
    await context.route("**/profile-bundle.json**", async (route) => {
        let bundle: { layerConfigs?: Record<string, LayerConfig | null> };
        try {
            bundle = (await (await route.fetch()).json()) as typeof bundle;
        } catch {
            // The test ended while the bundle was in flight (a spec that never waits for the
            // profile): the context is closing, and there is no page left to serve.
            return;
        }
        for (const c of Object.values(bundle.layerConfigs ?? {})) {
            if (c?.edition?.create === true || c?.edition?.update === true) {
                c.editableGeometryTypes = ["Point", "LineString", "Polygon"];
                witness.widened += 1;
            }
        }
        if (witness.widened === 0) throw new Error("le bundle ne porte aucune couche éditable");
        await route.fulfill({ json: bundle });
    });
    return witness;
}

/**
 * Page coordinates of the MIDDLE vertex of the layer's first line, once the line is RENDERED
 * UNDER THAT POINT.
 *
 * Read from the source rather than written here: a hard-coded coordinate would tie the test
 * to where the profile happens to look, which no part of the code under test decides.
 *
 * 🛑 THE MAP IS ZOOMED IN FIRST: a line layer may carry a `minzoom` above the zoom the profile
 * opens at, and is then NOT RENDERED at boot — the picker has nothing to pick, which is invisible
 * to a test that stops at "the layer has features". AND THE JUMP IS REPLAYED: the application
 * applies its own initial view asynchronously, after the layers have loaded, and takes an early
 * jump back.
 *
 * 🛑 UNDER THE POINT, NOT SOMEWHERE ON SCREEN. The wait asked for the line anywhere in the
 * viewport, and three specs carried it. After the jump the tiles come one by one: a neighbour's
 * piece of the line satisfied it while the tile under the point was still on its way. Measured
 * on four cores: click at 6638 ms, last tile at 6713 ms. The click then picked nothing, and the
 * failure was declared ten seconds later on `td-linestring`. The projection is taken in the SAME
 * evaluation that saw the line.
 *
 * ⚠️ `project()` returns CONTAINER coordinates, the mouse expects PAGE ones: the container's
 * offset is read, never assumed (41 px once, when the sync banner arrived).
 *
 * @param page
 * @param layerId - The line layer, its first feature loaded.
 */
async function projectMidVertex(page: Page, layerId: string): Promise<{ x: number; y: number }> {
    let at: { x: number; y: number } | null = null;
    await expect
        .poll(
            async () => {
                at = await page.evaluate((id) => {
                    const G = (window as Win<CoreMapApi & LayersApi>).GeoLeaf;
                    const map = G.Core.getMap().getNativeMap();
                    // A projection taken mid-animation is stale by the time the mouse acts on
                    // it — see `helpers/camera.js`.
                    if (map.isMoving()) return null;
                    const coords = G.Layers.getFeatures(id)[0]?.geometry.coordinates as
                        [number, number][] | undefined;
                    const middle = coords?.[Math.floor(coords.length / 2)];
                    if (!middle) return null;
                    if (map.getZoom() < 8) {
                        map.jumpTo({ center: middle, zoom: 9 });
                        return null;
                    }
                    const p = map.project(middle);
                    const drawn = map
                        .queryRenderedFeatures([p.x, p.y])
                        .some((f) => f.layer.id.startsWith(`gl-${id}-`));
                    if (!drawn) return null;
                    const rect = map.getContainer().getBoundingClientRect();
                    return { x: p.x + rect.left, y: p.y + rect.top };
                }, layerId);
                return at !== null;
            },
            {
                timeout: 30000,
                intervals: [500],
                message: "la ligne n'est jamais rendue sous le point visé",
            }
        )
        .toBe(true);
    if (!at) throw new Error(`no line under the point aimed at in ${layerId}`);
    return at;
}

export {
    acceptEveryGeometry,
    armEditor,
    armShape,
    drawOption,
    enterDrawTool,
    loadEditor,
    projectMidVertex,
    waitEditorMap,
};
