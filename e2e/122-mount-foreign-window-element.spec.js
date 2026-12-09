// @ts-check
// E2E: GeoLeaf.mount(el) — a container created by ANOTHER window.
//
// A page editor prepares the blocks it drops in its own document (often an iframe), then
// inserts them in the page. Such an element keeps the prototype of the window that created it:
// `el instanceof HTMLElement` is false in the page's window, even once the element is inserted
// and adopted. `mount()` used to refuse it ("`el` must be the map container"), while MapLibre
// accepts it (`nodeType === 1`). The host had to give the container an id and mount by id.
//
// Here the container of the deployed application is swapped for a `div` created by the document
// of a same-origin iframe, then mounted AS AN ELEMENT. Non-vacuity: the spec asserts that the
// element fails `instanceof HTMLElement` in the page — otherwise it proves nothing.
//
// The element left INSIDE the iframe is refused, in clear: the application's shell looks its
// panels up, listens to the keyboard and goes fullscreen through the page's document.

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { BOOT_TIMEOUT, MAP_ID, bootPage, installSignals, mountAndWait } from "./helpers/mount.js";

test.use({ baseURL: baseURL("core") });

test.describe("122-mount-foreign-window-element — a container from another window", () => {
    test("an element created by an iframe's document, inserted in the page, is mounted", async ({
        page,
    }) => {
        test.setTimeout(BOOT_TIMEOUT * 3);
        const pageErrors = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await bootPage(page);
        // Takes the booted application over, so that the next `unmount()` releases it whole.
        await mountAndWait(page);
        await page.evaluate(() => /** @type {any} */ (window).__glHandle.unmount());

        const outcome = await page.evaluate(
            async ({ id, timeoutMs }) => {
                const G = /** @type {any} */ (window).GeoLeaf;
                const frame = document.createElement("iframe");
                document.body.appendChild(frame);
                const frameDoc = /** @type {Document} */ (frame.contentDocument);
                const old = /** @type {HTMLElement} */ (document.getElementById(id));
                const div = frameDoc.createElement("div");
                div.id = id;
                div.className = old.className;
                old.replaceWith(div);

                const foreign = !(div instanceof HTMLElement);
                const sameDocument = div.ownerDocument === document;
                let mounted;
                try {
                    const handle = G.mount(div);
                    const timeout = new Promise((resolve) =>
                        setTimeout(() => resolve("never settled"), timeoutMs)
                    );
                    mounted = await Promise.race([
                        handle.ready.then(
                            () => "ready",
                            (/** @type {any} */ e) => `rejected: ${e.name} ${e.reason}`
                        ),
                        timeout,
                    ]);
                    const native = G.Core.getMap()?.getNativeMap?.();
                    const drawnInside = div.querySelectorAll(".maplibregl-canvas").length;
                    // Read until it settles, not at the instant `ready` resolves: seen `false`
                    // there once, with the map already drawn in the element.
                    const loaded = await new Promise((resolve) => {
                        const t0 = Date.now();
                        const tick = () => {
                            if (native?.isStyleLoaded?.()) resolve(true);
                            else if (Date.now() - t0 > 15_000) resolve(false);
                            else setTimeout(tick, 100);
                        };
                        tick();
                    });
                    const engineContainer = native?.getContainer?.() === div;
                    await handle.unmount();
                    return {
                        foreign,
                        sameDocument,
                        mounted,
                        drawnInside,
                        loaded,
                        engineContainer,
                        canvasesAfter: div.querySelectorAll(".maplibregl-canvas").length,
                        mapsAfter: G.Core.listMaps(),
                    };
                } catch (e) {
                    return { foreign, sameDocument, mounted: `threw: ${String(e)}` };
                }
            },
            { id: MAP_ID, timeoutMs: BOOT_TIMEOUT - 15_000 }
        );

        expect(outcome.foreign, "the element must fail instanceof here, or nothing is proven").toBe(
            true
        );
        expect(outcome.sameDocument, "inserted, the element is adopted by the page").toBe(true);
        expect(outcome.mounted).toBe("ready");
        expect(outcome.engineContainer, "the engine draws in THAT element").toBe(true);
        expect(outcome.drawnInside).toBeGreaterThan(0);
        expect(outcome.loaded).toBe(true);
        expect(outcome.canvasesAfter, "unmount() leaves the element empty").toBe(0);
        expect(outcome.mapsAfter).toEqual([]);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("an element left in the iframe is refused, and the error says why", async ({ page }) => {
        await installSignals(page);
        await bootPage(page);

        const message = await page.evaluate(() => {
            const frame = document.createElement("iframe");
            document.body.appendChild(frame);
            const frameDoc = /** @type {Document} */ (frame.contentDocument);
            const div = frameDoc.createElement("div");
            frameDoc.body.appendChild(div);
            try {
                /** @type {any} */ (window).GeoLeaf.mount(div);
                return "accepted";
            } catch (e) {
                return String(/** @type {Error} */ (e).message);
            }
        });

        expect(message).toMatch(/another document/);
    });
});
