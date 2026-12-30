/**
 * 41 — THE SYNC BANNER EXISTS, AND IT BELONGS TO THE CORE
 *
 * 🛑 RUN ON THE `core` VARIANT, FOR THE SAME REASON AS SPEC 40. A live queue counter existed
 * before this lot — in the editor plugin's floating menu — so it left with the plugin.
 * `deploy-core` does not ship that plugin: what is measured here is therefore the CORE's own
 * chrome, and there is no other way to prove it.
 *
 * ⚠️ The audit said "no permanent indicator of the write queue"; the claim was too broad and
 * is requalified in the module itself. What was true: nothing permanent in the CORE's chrome.
 * That is what this file checks, on the shipped bundle.
 *
 * 🛑 **REWRITTEN 06/09/2026: MOUNTING IS NOT SHOWING, and this file asserted the two as one.**
 * The strip used to be rendered unconditionally, so `waitForSelector(".gl-sync-banner")` —
 * whose default state is *visible* — served as the mounting proof. Since `96519fa3e` the strip
 * is still mounted and subscribed at all times but **displayed only when it carries
 * information**: on a consultation profile it repeated "everything is sent" for a whole
 * session, on top of the map, and on a deliverable that is the ONLY reachable state
 * (`build-deploy` strips the write targets). The module says it in its own words — "Mounting is
 * not showing: the strip stays hidden while it has nothing to say".
 *
 * That commit changed `sync-banner.ts` and its unit suite and **did not touch this file**,
 * which no run executes routinely. The three cases below reddened for a day without anyone
 * seeing it: a product change whose browser proof was never replayed — the same class, and on
 * the same day, as the drain race the sync cycle spec (`30`) carries the account of. Every wait is now on `state: "attached"`, and the visibility became a
 * SUBJECT instead of a precondition.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { wipeOnOrigin } from "./helpers/db-seed.js";
import { armDrainWitness, waitEngineArmed } from "./helpers/boot.js";

import type { EarlyWin, Win } from "./helpers/page-api.js";
import {
    layerWith,
    positionInExtent,
    titleProperty,
    type LayerConfig,
} from "./helpers/reference-profile.js";

const ORIGIN = baseURL("core");
/** The layer the capture is made on: the profile's editable point layer. */
const LAYER = layerWith(
    { geometry: "point", editable: true, titled: true },
    "une couche de points modifiable et titrée"
);
/** The one property the capture carries: the layer's title. */
const TITLE = titleProperty(LAYER);
/** Where the capture is made: inside the profile's extent, on no feature of it. */
const HEART = positionInExtent(0.5, 0.5);

/** What this spec calls on the page. */
interface Api {
    Storage: {
        applyEdit(input: {
            layerId: string;
            kind: string;
            feature: {
                type: "Feature";
                geometry: { type: "Point"; coordinates: [number, number] };
                properties: Record<string, unknown>;
            };
        }): Promise<unknown>;
    };
}

/** The namespace on a page that may not have booted: every member may be missing. */
interface EarlyApi {
    Config?: { getActiveProfile?: () => { layers?: LayerConfig[] } | null };
    Editor?: unknown;
}

async function boot(page: Page): Promise<void> {
    await armDrainWitness(page);
    await page.goto(`${ORIGIN}/`, { waitUntil: "domcontentloaded" });
    // Armed, not merely wired: a capture made before the arming pass is over is that pass's
    // to send. See `waitEngineArmed`.
    await waitEngineArmed(page);
    // ⚠️ `attached`, NOT the default `visible`. The strip is mounted from boot and hidden
    // while idle; waiting on visibility here would wait for a state the core deliberately
    // does not enter with an empty queue — and would report it as a mounting failure.
    await page.waitForSelector(".gl-sync-banner", { state: "attached", timeout: 15000 });
}

async function ensureWriteTarget(page: Page): Promise<void> {
    const posed = await page.evaluate(
        ({ layer, title }) => {
            const gl = (window as EarlyWin<EarlyApi>).GeoLeaf;
            const cfg = gl?.Config?.getActiveProfile?.()?.layers?.find((l) => l.id === layer);
            if (!cfg) return false;
            cfg.write = {
                enabled: true,
                endpoint: `https://e2e-banner.invalid/${layer}`,
                dialect: "collection",
                geometryProperty: "geom",
                properties: [title],
            };
            return true;
        },
        { layer: LAYER.id, title: TITLE }
    );
    expect(posed).toBe(true);
}

test.describe("41 — le bandeau de synchronisation", () => {
    test.beforeEach(async ({ page }) => {
        await wipeOnOrigin(page, ORIGIN);
        await boot(page);
    });

    test("🛑 il est monté en tête de la coquille, sans aucun plugin d'édition", async ({
        page,
    }) => {
        const editor = await page.evaluate(
            () => typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.Editor
        );
        expect(editor).toBe("undefined");

        const banner = page.locator(".gl-sync-banner");
        await expect(banner).toBeAttached();
        // Created at runtime: nothing was added to `apps/geoleaf-app/index.html`, which
        // `build-deploy.cjs` patches with regexes and APP-04/05/08 guard.
        const first = await page.evaluate(
            () => document.querySelector(".gl-main")?.firstElementChild?.className
        );
        expect(first).toContain("gl-sync-banner");

        // 🛑 AND IT IS HIDDEN, which is the other half of the same fact. `deploy-core` ships
        // no write target, so the queue can only ever be empty here: a strip that showed
        // itself would be repeating "everything is sent" over the map for the whole
        // session. Asserting the motive (`data-idle`) and not merely the effect is what tells
        // "it had nothing to say" from "someone closed it" — the two attributes the module
        // spells out separately for exactly this question.
        await expect(banner).toHaveAttribute("data-idle", "true");
        await expect(banner).toBeHidden();
    });

    test("il SAIT l'état du réseau tout le temps, et il le MONTRE quand ça compte", async ({
        page,
    }) => {
        // ⚠️ The title used to read "et il le dit tout le temps". Measured false since
        // `96519fa3e`, and the distinction it lost is the whole point of that lot: the strip
        // KNOWS at every instant — it stays subscribed — and it SPEAKS when the fact is worth
        // a line of chrome. Losing the network is such a fact; being online with an empty
        // queue is not.
        const banner = page.locator(".gl-sync-banner");
        await expect(banner).toHaveAttribute("data-network", "online");
        await expect(banner).toBeHidden();
        // The counter is populated even while hidden: the strip is not rebuilt when it
        // appears, it is revealed. A strip that filled itself on show would flash its
        // previous session's numbers.
        await expect(page.locator(".gl-sync-banner__pending")).not.toBeEmpty();

        await page.evaluate(() => {
            Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
            window.dispatchEvent(new Event("offline"));
        });

        await expect(banner).toHaveAttribute("data-network", "offline");
        // 🛑 Losing coverage is exactly the situation the strip exists for, so here it must
        // SHOW. This is the assertion that would have caught a lot silencing it too broadly.
        await expect(banner).toHaveAttribute("data-idle", "false");
        await expect(banner).toBeVisible();
    });

    test("🛑 à 375 px, le champ d'adresse passe SOUS le bandeau affiché", async ({ page }) => {
        // The strip publishes its height in `--gl-map-top-inset`; every surface anchored at
        // the top of the map adds it to its own `top`. On a phone the address search stands
        // there: without the token, it would paint over the counters. Rectangles are compared,
        // not a `top` value — the strip's height doubles under `(pointer: coarse)` and no
        // constant survives that.
        await page.setViewportSize({ width: 375, height: 700 });
        const field = page.locator(".gl-shell__map-fields .gl-geocoding-field");
        await expect(field).toBeVisible();
        const before = await field.boundingBox();
        await page.evaluate(() => {
            Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
            window.dispatchEvent(new Event("offline"));
        });
        const banner = page.locator(".gl-sync-banner");
        await expect(banner).toBeVisible();
        // Witness: where it stood, the strip would be over it.
        const shown = await banner.boundingBox();
        expect(before?.y ?? NaN).toBeLessThan((shown?.y ?? NaN) + (shown?.height ?? NaN));

        await expect
            .poll(async () => {
                const strip = await banner.boundingBox();
                const box = await field.boundingBox();
                if (!strip || !box) return null;
                return box.y >= strip.y + strip.height;
            })
            .toBe(true);
    });

    test("🛑 une écriture fait monter le compteur, un drain le fait redescendre", async ({
        page,
    }) => {
        await ensureWriteTarget(page);
        await page.route("**/e2e-banner.invalid/**", (route) =>
            route.fulfill({ status: 201, contentType: "application/json", body: '[{"id":7}]' })
        );

        // NO plugin tells the banner anything: it listens to the core's two events,
        // `geoleaf:offline:outbox-queued` and `…:outbox-drained`. Before this lot, the only
        // signal that a queue had moved was emitted by the editor plugin.
        await page.evaluate(
            async ({ layer, title, at }) => {
                const gl = (window as Win<Api>).GeoLeaf;
                await gl.Storage.applyEdit({
                    layerId: layer,
                    kind: "create",
                    feature: {
                        type: "Feature",
                        geometry: { type: "Point", coordinates: [at.lng, at.lat] },
                        properties: { [title]: "bandeau" },
                    },
                });
            },
            { layer: LAYER.id, title: TITLE, at: HEART }
        );

        await expect(page.locator(".gl-sync-banner__pending")).toContainText("1", {
            timeout: 8000,
        });
        // One owed write is information: the strip comes out of hiding on its own, with no
        // one asking it to.
        await expect(page.locator(".gl-sync-banner")).toBeVisible();

        await page.evaluate(() => window.dispatchEvent(new Event("online")));

        await expect
            .poll(async () => page.locator(".gl-sync-banner__pending").textContent(), {
                timeout: 12000,
            })
            .not.toContain("1");
        // ⚠️ And it goes quiet again by itself. `textContent()` above reads through
        // `display: none` — which is why the counter assertion still holds — but the
        // disappearance is a separate fact and deserves its own line.
        await expect(page.locator(".gl-sync-banner")).toBeHidden();
    });
});
