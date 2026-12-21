// @ts-check
/**
 * 149 — A MAP OPENED IN A BACKGROUND TAB BOOTS WHOLE ONCE IT IS SHOWN
 *
 * MapLibre loads a style given as JSON inside an animation frame (`Style.loadJSON` →
 * `browser.frameAsync`), and a hidden tab gets none: its style cannot load, however long it waits.
 * The core's wait on the style gave up after a fixed delay all the same, the layers' `addSource`
 * then threw « Style is not done loading », and nothing tried again — the map showed when the tab
 * did, without its layers. Seen first in the MCP preview, opened in a tab behind the AI client.
 *
 * The page is made hidden from its first script: `document.hidden` and `visibilityState` say so,
 * and every animation frame asked is held. Past the old delay, the tab is shown: the held frames
 * run and `visibilitychange` fires, as a browser does.
 *
 * Seen RED on the deployed build that preceded the fix: four « Style is not done loading »
 * failures, one per layer the start theme draws.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { installSignals } from "./helpers/mount.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** Longer than the 10 s the core used to wait before going on without the style. */
const HIDDEN_MS = 13_000;

test("[boot] une carte ouverte dans un onglet masqué démarre entière quand on l'affiche", async ({
    page,
}) => {
    test.setTimeout(120_000);
    const refused = [];
    page.on("console", (msg) => {
        if (/Style is not done loading|style is still loading/i.test(msg.text())) {
            refused.push(msg.text().slice(0, 200));
        }
    });
    await page.addInitScript(() => {
        localStorage.setItem("gl-profile", "tourism");
        let hidden = true;
        /** @type {(FrameRequestCallback | null)[]} */
        const held = [];
        Object.defineProperty(Document.prototype, "hidden", {
            configurable: true,
            get: () => hidden,
        });
        Object.defineProperty(Document.prototype, "visibilityState", {
            configurable: true,
            get: () => (hidden ? "hidden" : "visible"),
        });
        const raf = window.requestAnimationFrame.bind(window);
        const caf = window.cancelAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => {
            if (!hidden) return raf(cb);
            held.push(cb);
            return -held.length;
        };
        window.cancelAnimationFrame = (id) => {
            if (id < 0) held[-id - 1] = null;
            else caf(id);
        };
        Object.assign(window, {
            __glShow: () => {
                hidden = false;
                document.dispatchEvent(new Event("visibilitychange"));
                for (const cb of held.splice(0)) if (cb) raf(cb);
            },
        });
    });
    await installSignals(page);

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(HIDDEN_MS);
    await page.evaluate(() => /** @type {any} */ (window).__glShow());
    await page.waitForFunction(() => /** @type {any} */ (window).__glReady >= 1, null, {
        timeout: 60_000,
    });

    // Every layer that holds features is on the map, and so is the basemap.
    await expect
        .poll(
            () =>
                page.evaluate(() => {
                    const gl = /** @type {any} */ (window).GeoLeaf;
                    const map = gl.Core.getMap().getNativeMap();
                    const sources = Object.keys(map.getStyle().sources);
                    const missing = gl.Layers.listLayerIds().filter(
                        (/** @type {string} */ id) =>
                            gl.Layers.getFeatureCount(id) > 0 && !sources.includes(`gl-src-${id}`)
                    );
                    return { basemap: gl.Baselayers.getActiveKey() !== null, missing };
                }),
            { timeout: 20_000 }
        )
        .toEqual({ basemap: true, missing: [] });
    expect(refused, "aucune couche refusée faute de style").toEqual([]);
});
