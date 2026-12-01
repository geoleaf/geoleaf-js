// @ts-check
/**
 * A pull source served in pages, and the download that walks it — shared by the specs of
 * « Stop » (`55-stop-stops-the-pull`, `109-stop-stays-for-next-download`).
 *
 * They are TWO FILES because each downloads: a spec that fills its context's storage stalls the
 * next `newContext()` of the same browser, and `ownBrowser` gives a browser to a FILE, never to
 * a test (see `helpers/test.js`).
 */

import { expect } from "./test.js";
import { readRecord, GEOLEAF_DB } from "./idb.js";

/** Where the injected pull source lives. Fulfilled here, so every request is readable. */
export const OGC = "https://backend.test/ogc";
/** Small pages, so the pull is still walking when the stop is pressed. */
export const PAGE_SIZE = 2;

/** An entity as an OGC API Features server returns it, inside the declared extent. */
export function row(id) {
    return {
        type: "Feature",
        id,
        geometry: { type: "Point", coordinates: [-60.64 + id / 100, -32.94] },
        properties: {
            id,
            local_id: null,
            title: `Site 55-${id}`,
            updated_at: "2026-09-01T08:00:00+00:00",
        },
    };
}

/**
 * Gives `sites_rosario` its pull source, in the served bundle.
 *
 * ⚠️ Only a `200` to a `GET` is rewritten: the window asks for the bundle again with `HEAD` while
 * it downloads, and a conditional request may answer `304` — neither carries a body to parse.
 *
 * @param {import("@playwright/test").Page} page
 */
export async function armPullSource(page) {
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
            source: { url: OGC },
        };
        await route.fulfill({ response, json: bundle });
    });
}

/**
 * Serves the collection page by page, `offset` by `offset`, and can HOLD one page.
 *
 * @param {import("@playwright/test").BrowserContext} context
 * @param {ReturnType<typeof row>[]} initial
 */
export async function servePagedCollection(context, initial) {
    const rows = new Map(initial.map((f) => [f.id, f]));
    /** @type {{ at: number, offset: number }[]} */
    const asked = [];
    /** @type {null | { offset: number, reached: () => void, gate: Promise<void> }} */
    let held = null;
    await context.route(`${OGC}/**`, async (route) => {
        const url = new URL(route.request().url());
        const offset = Number(url.searchParams.get("offset") ?? 0);
        asked.push({ at: Date.now(), offset });
        if (held && held.offset === offset) {
            const waiting = held;
            held = null;
            waiting.reached();
            await waiting.gate;
        }
        const all = [...rows.values()];
        const slice = all.slice(offset, offset + PAGE_SIZE);
        const next = new URL(url);
        next.searchParams.set("offset", String(offset + PAGE_SIZE));
        // The stopped run leaves a request the page no longer awaits: fulfilling it then throws,
        // and that throw is not this spec's subject.
        await route
            .fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    type: "FeatureCollection",
                    numberMatched: all.length,
                    numberReturned: slice.length,
                    features: slice,
                    links:
                        offset + PAGE_SIZE < all.length
                            ? [{ rel: "next", href: next.toString() }]
                            : [],
                }),
            })
            .catch(() => {});
    });
    return {
        rows,
        asked,
        /** Holds the page at `offset` until the returned `release` is called. */
        hold(offset) {
            let reached = () => {};
            const reachedAt = new Promise(
                (resolve) => (reached = /** @type {() => void} */ (resolve))
            );
            let release = () => {};
            const gate = new Promise((resolve) => (release = /** @type {() => void} */ (resolve)));
            held = { offset, reached, gate: /** @type {Promise<void>} */ (gate) };
            return { reachedAt, release };
        },
    };
}

/**
 * Opens the download window, sets the zone with its "profile area" button, and downloads.
 *
 * @param {import("@playwright/test").Page} page
 */
export async function downloadWithProfileZone(page) {
    const modal = page.locator("#gl-cache-modal");
    if ((await modal.count()) === 0 || !(await modal.isVisible())) {
        await page.locator('[data-gl-toolbar-action="offline-ui"]').first().click();
        await expect(modal).toHaveCount(1, { timeout: 5000 });
    }
    await page.locator(".gl-cache-zone__buttons .gl-btn").nth(1).click();
    // The witness that the zone EXISTS before the download reads it: the button persists it
    // asynchronously, and a download started on the next tick loads a selection without it.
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
}
