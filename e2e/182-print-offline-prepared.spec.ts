/**
 * e2e/182 — a sheet printed without a network, from end to end, under the real service worker.
 *
 * The device prepares its zone with the offline window, loses the network, and opens the
 * application AGAIN: the print plugin was never opened before the cut. Its entry, the legend, the
 * overlays and the PDF writer are files of their own, and each has to come from the cache.
 *
 * A persistent context, and `no-store` taken off the responses: the two reasons are written in
 * `147-circuit-offline-journey.spec.ts`. The basemap of the reference profile may not be prepared
 * for offline use: the sheet has the profile's layers on a blank ground.
 *
 * Target: deploy-full (port 8768).
 */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";

import { test as base, expect, pinBenchProfile, turnReliefOff } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { openPane, toolOptions } from "./helpers/shell.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

const ORIGIN = baseURL("full");
/** The files a sheet with its legend needs, whatever their hash. */
const FILES = ["plugin", "entry", "legend-inline", "map-overlays", "jspdf"];

/** A device: its own disk, and a network that can be cut. */
interface Device {
    page: Page;
    cutNetwork: () => Promise<void>;
}

const test = base.extend<{ device: Device }>({
    device: async ({ playwright }, use, info) => {
        const disk = await mkdtemp(path.join(tmpdir(), "gl-e2e-182-"));
        const context = await playwright.chromium.launchPersistentContext(disk, {
            ...info.project.use.launchOptions,
            viewport: { width: 1440, height: 900 },
            locale: "fr-FR",
            ignoreHTTPSErrors: true,
            acceptDownloads: true,
        });
        let isCut = false;
        await turnReliefOff(context);
        await pinBenchProfile(context, REFERENCE_PROFILE);
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        await context.route(
            (url) => url.href.startsWith(ORIGIN),
            async (route) => {
                const response = await route.fetch();
                const headers = { ...response.headers(), "cache-control": "no-cache" };
                await route.fulfill({ response, headers });
            }
        );
        // Last laid, first asked: a route answers even a browser set offline.
        await context.route(
            () => isCut,
            (route) => route.abort("internetdisconnected")
        );
        await use({
            page: context.pages()[0] ?? (await context.newPage()),
            cutNetwork: async () => {
                isCut = true;
                await context.setOffline(true);
            },
        });
        await context.close();
        await rm(disk, { recursive: true, force: true });
    },
});

/** Opens the application and waits for its header, the boot veil gone. */
async function open(page: Page): Promise<void> {
    await page.goto(`${ORIGIN}/`);
    await expect(page.locator(".gl-shell__header")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 30_000 });
}

/** The print files the caches hold, by their short names. */
function keptFiles(page: Page): Promise<string[]> {
    return page.evaluate(async () => {
        const kept = new Set<string>();
        for (const name of await caches.keys()) {
            for (const { url } of await (await caches.open(name)).keys()) {
                const file = /geoleaf-print\.([a-z-]+?)(?:-[\w-]{8})?\.js/.exec(url)?.[1];
                if (file) kept.add(file);
            }
        }
        return [...kept];
    });
}

test("[print] réseau coupé après préparation, l'application rouverte imprime son PDF avec sa légende", async ({
    device,
}, info) => {
    test.setTimeout(300_000);
    const { page, cutNetwork } = device;
    await open(page);
    await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, {
        timeout: 45_000,
    });
    await page.reload();
    await open(page);
    await openPane(page, "offline-ui.cache");
    const download = page.locator("#gl-cache-download");
    await expect(download).toBeEnabled({ timeout: 30_000 });
    await download.click();
    await expect
        .poll(() => keptFiles(page), { timeout: 120_000 })
        .toEqual(expect.arrayContaining(FILES));

    await cutNetwork();
    await open(page);
    const answer = await page.evaluate(() =>
        fetch(`absent-${Date.now()}.txt`, { cache: "no-store" }).then(
            (r) => r.status,
            () => "no network"
        )
    );
    expect(answer, "le réseau est bien coupé").not.toBe(200);

    await openPane(page, "print.panel");
    await page.locator(".gl-print-area").click();
    await expect(page.locator(".gl-emprise-overlay")).toBeVisible({ timeout: 20_000 });
    await page.mouse.move(520, 300);
    await page.mouse.down();
    await page.mouse.move(1000, 620, { steps: 6 });
    await page.mouse.up();
    await toolOptions(page).getByRole("button", { name: "Terminer" }).click();
    const legend = page.locator("#gl-print-chk-legend");
    await expect(legend).toBeVisible({ timeout: 60_000 });
    await legend.check({ force: true });
    // The export buttons wait for the map of the page: enabled, a click gives a file.
    const pdf = page.locator(".gl-print-panel").getByRole("button", { name: "PDF", exact: true });
    await expect(pdf).toBeEnabled({ timeout: 90_000 });
    const [file] = await Promise.all([
        page.waitForEvent("download", { timeout: 90_000 }),
        pdf.click(),
    ]);
    const saved = info.outputPath("offline.pdf");
    await file.saveAs(saved);
    const bytes = await readFile(saved);
    expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    // A sheet with nothing on it weighs a tenth of that.
    expect(bytes.length).toBeGreaterThan(100_000);
});
