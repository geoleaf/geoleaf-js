/**
 * A pull source served in pages, and the download that walks it — shared by the specs of
 * « Stop » (`55-stop-stops-the-pull`, `109-stop-stays-for-next-download`).
 *
 * They are TWO FILES because each downloads: a spec that fills its context's storage stalls the
 * next `newContext()` of the same browser, and `ownBrowser` gives a browser to a FILE, never to
 * a test (see `helpers/test.js`).
 */

import type { BrowserContext, Page } from "@playwright/test";
import { expect } from "./test.js";
import { openPane } from "./shell.js";
import { readRecord, GEOLEAF_DB } from "./idb.js";
import type { LayerConfig } from "./reference-profile.js";

/** An entity of the injected pull source. */
export interface PulledRow {
    type: "Feature";
    id: number;
    geometry: { type: "Point"; coordinates: [number, number] };
    properties: { id: number; local_id: null; title: string; updated_at: string };
}

/** Where the pull source is laid: the bundle of the profile under test, and one of its layers. */
export interface PullTarget {
    /** Route pattern of the profile's bundle, with its trailing `**`. */
    bundleRoute: string;
    /** The layer that receives the pull source. */
    layerId: string;
}

/** The page being held by {@link servePagedCollection}, when there is one. */
interface HeldPage {
    offset: number;
    reached: () => void;
    gate: Promise<void>;
}

/** Where the injected pull source lives. Fulfilled here, so every request is readable. */
export const OGC = "https://backend.test/ogc";
/** Small pages, so the pull is still walking when the stop is pressed. */
export const PAGE_SIZE = 2;

/**
 * An entity as an OGC API Features server returns it, inside the declared extent.
 *
 * @param id - The entity's id; it also spreads the entities eastwards, a hundredth of a degree each.
 * @param origin - `[longitude, latitude]` the entities start from, inside the profile's extent.
 */
export function row(id: number, origin: [number, number]): PulledRow {
    return {
        type: "Feature",
        id,
        geometry: { type: "Point", coordinates: [origin[0] + id / 100, origin[1]] },
        properties: {
            id,
            local_id: null,
            title: `Site 55-${id}`,
            updated_at: "2026-09-01T08:00:00+00:00",
        },
    };
}

/**
 * Gives a layer its pull source, in the served bundle.
 *
 * ⚠️ Only a `200` to a `GET` is rewritten: the window asks for the bundle again with `HEAD` while
 * it downloads, and a conditional request may answer `304` — neither carries a body to parse.
 *
 * @param target - The bundle to rewrite and the layer to arm: the spec names them, not this helper.
 * @returns A live witness: `declared` rises each time the source's origin is written into a
 *   bundle that declares its data origins.
 */
export async function armPullSource(page: Page, target: PullTarget): Promise<{ declared: number }> {
    const witness = { declared: 0 };
    // On the CONTEXT: the service worker fetches the bundle too, and a page route never sees
    // what it fetches — measured by the witness of `helpers/test.js` (27/09/2026).
    await page.context().route(target.bundleRoute, async (route) => {
        const response = await route.fetch();
        if (route.request().method() !== "GET" || response.status() !== 200) {
            await route.fulfill({ response });
            return;
        }
        const bundle = (await response.json()) as {
            layerConfigs?: Record<string, LayerConfig>;
            modules?: Record<string, Record<string, unknown> | undefined>;
        };
        const cfg = bundle.layerConfigs?.[target.layerId];
        if (!cfg) throw new Error(`le bundle ne porte plus la couche \`${target.layerId}\``);
        cfg.offline = {
            ...(cfg.offline ?? {}),
            enabled: true,
            maxFeatures: 5000,
            source: { url: OGC },
        };
        // A profile that declares its data origins refuses a pull from any other one before
        // the first request: the source's origin is declared with it.
        const origins = bundle.modules?.["offline"]?.["dataOrigins"];
        if (Array.isArray(origins)) {
            origins.push({ origin: new URL(OGC).origin, roles: ["layerData"], cacheable: false });
            witness.declared += 1;
        }
        await route.fulfill({ response, json: bundle });
    });
    return witness;
}

/**
 * Serves the collection page by page, `offset` by `offset`, and can HOLD one page.
 */
export async function servePagedCollection(
    context: BrowserContext,
    initial: PulledRow[]
): Promise<{
    rows: Map<number, PulledRow>;
    asked: { at: number; offset: number }[];
    hold(offset: number): { reachedAt: Promise<void>; release: () => void };
}> {
    const rows = new Map(initial.map((f) => [f.id, f]));
    const asked: { at: number; offset: number }[] = [];
    let held: HeldPage | null = null;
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
            let reached = (): void => {};
            const reachedAt = new Promise<void>((resolve) => (reached = resolve));
            let release = (): void => {};
            const gate = new Promise<void>((resolve) => (release = resolve));
            held = { offset, reached, gate };
            return { reachedAt, release };
        },
    };
}

/**
 * Opens the download window, sets the zone with its "profile area" button, and downloads.
 *
 * @param profileId - The profile the page runs: its download selection is stored under its name.
 */
export async function downloadWithProfileZone(page: Page, profileId: string): Promise<void> {
    const modal = page.locator("#gl-cache-panel");
    if ((await modal.count()) === 0 || !(await modal.isVisible())) {
        await openPane(page, "offline-ui.cache");
        await expect(modal).toHaveCount(1, { timeout: 5000 });
    }
    await page.locator(".gl-cache-zone__buttons .gl-btn").nth(1).click();
    // The witness that the zone EXISTS before the download reads it: the button persists it
    // asynchronously, and a download started on the next tick loads a selection without it.
    await expect
        .poll(
            async () => {
                const saved = (await readRecord(page, {
                    db: GEOLEAF_DB,
                    store: "preferences",
                    key: `cache_layer_selection_${profileId}`,
                })) as { value?: { vectorZone?: { source?: string } } } | null;
                return saved?.value?.vectorZone?.source ?? null;
            },
            { timeout: 10000, message: "la zone n'est pas enregistrée avant le téléchargement" }
        )
        .toBe("profile");
    const download = page.locator("#gl-cache-download");
    await expect(download).toBeEnabled({ timeout: 30000 });
    await download.click();
}
