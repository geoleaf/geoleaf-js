// Arming the editor — the gesture three specs need, written once.
//
// 🛑 IT WAS COPIED TWICE BEFORE BEING EXTRACTED, and the second copy already carried a
// comment pointing at the first ("see spec 38"). A third would have made it the shape this
// repository has paid for elsewhere: several inline copies of one gesture, drifting apart
// until a fix lands in one of them.

import type { BrowserContext, Page } from "@playwright/test";
import type { EarlyCoreMapApi, EarlyWin, PluginsApi, Win } from "./page-api.js";
import type { LayerConfig } from "./reference-profile.js";

/** What this helper reads of the editor plugin, once loaded. */
interface EditorApi extends PluginsApi {
    Editor: { toggleMenu(): void };
}

/** The namespace before the editor is there: every member may be missing. */
interface EarlyEditorApi extends EarlyCoreMapApi {
    Editor?: unknown;
}

/**
 * Waits for the engine map. The editor wires itself on it: loaded earlier, its namespace is
 * there but `toggleMenu()` has no map to open on and the sync handler is not registered yet.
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

/**
 * Loads the lazy editor plugin and arms the select tool THROUGH THE MENU.
 *
 * 🛑 THROUGH THE MENU, not `Editor.setActiveTool`. That API sets the pill's active tool and
 * nothing else: the Terra Draw adapter is loaded by the menu's `onToolSelect`, so calling the
 * API directly leaves it unloaded and every later gesture lands on nothing.
 *
 * ⚠️ `td-point` in the style is the proof that `start()` has run — the adapter arms
 * asynchronously, and a spec that clicks before it does selects nothing, silently.
 */
async function armEditor(page: Page): Promise<void> {
    await waitEditorMap(page);
    await page.evaluate(() => (window as Win<EditorApi>).GeoLeaf.plugins.load("editor"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<EarlyEditorApi>).GeoLeaf?.Editor === "object",
        null,
        { timeout: 15000 }
    );
    await page.evaluate(() => (window as Win<EditorApi>).GeoLeaf.Editor.toggleMenu());
    await page.locator('button.gl-editor-tool-btn[data-tool="select"]').click();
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

export { armEditor, acceptEveryGeometry, waitEditorMap };
