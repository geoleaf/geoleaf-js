/**
 * e2e/220 — a sheet exported to PDF without a network, when nothing was prepared for it.
 *
 * `182-print-offline-prepared.spec.ts` prepares a zone, which brings every file of the plugin. Here
 * nobody did: the application was opened online, the print panel too, and no PDF was ever written.
 * The PDF writer is a file of its own, asked for at the first PDF: it has to be there already.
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

/** A device: its own disk, and a network that can be cut. */
interface Device {
    page: Page;
    /** The files of the PDF writer asked for so far. */
    asked: () => number;
    cutNetwork: () => Promise<void>;
}

const test = base.extend<{ device: Device }>({
    device: async ({ playwright }, use, info) => {
        const disk = await mkdtemp(path.join(tmpdir(), "gl-e2e-220-"));
        const context = await playwright.chromium.launchPersistentContext(disk, {
            ...info.project.use.launchOptions,
            viewport: { width: 1440, height: 900 },
            locale: "fr-FR",
            ignoreHTTPSErrors: true,
            acceptDownloads: true,
        });
        let isCut = false;
        let asked = 0;
        await turnReliefOff(context);
        await pinBenchProfile(context, REFERENCE_PROFILE);
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        context.on("request", (request) => {
            if (request.url().includes("geoleaf-print.jspdf")) asked++;
        });
        await context.route(
            () => isCut,
            (route) => route.abort("internetdisconnected")
        );
        await use({
            page: context.pages()[0] ?? (await context.newPage()),
            asked: () => asked,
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

/** Draws an area from the open print panel, exports it, and gives the file back. */
async function exportAs(page: Page, name: "PDF" | "JPG", saved: string): Promise<Buffer> {
    await page.locator(".gl-print-area").click();
    await expect(page.locator(".gl-emprise-overlay")).toBeVisible({ timeout: 20_000 });
    await page.mouse.move(520, 300);
    await page.mouse.down();
    await page.mouse.move(1000, 620, { steps: 6 });
    await page.mouse.up();
    await toolOptions(page).getByRole("button", { name: "Terminer" }).click();
    // The export buttons wait for the map of the page: enabled, a click gives a file.
    const button = page.locator(".gl-print-panel").getByRole("button", { name, exact: true });
    await expect(button).toBeEnabled({ timeout: 90_000 });
    const [file] = await Promise.all([
        page.waitForEvent("download", { timeout: 60_000 }),
        button.click(),
    ]);
    await file.saveAs(saved);
    return readFile(saved);
}

async function openPrint(page: Page): Promise<void> {
    await openPane(page, "print.panel");
    await expect(page.locator(".gl-print-panel")).toBeVisible({ timeout: 20_000 });
}

test("[print] réseau coupé sans rien avoir préparé : le PDF sort, et le JPG", async ({
    device,
}, info) => {
    test.setTimeout(300_000);
    const { page, asked, cutNetwork } = device;
    await open(page);
    await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, {
        timeout: 45_000,
    });
    await page.reload();
    await open(page);
    await page.waitForTimeout(3_000);
    expect(asked(), "le démarrage ne charge pas de quoi écrire un PDF").toBe(0);

    await openPrint(page);
    await page.waitForTimeout(3_000);
    await cutNetwork();
    const pdf = await exportAs(page, "PDF", info.outputPath("offline.pdf"));
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(20_000);

    await openPrint(page);
    const jpg = await exportAs(page, "JPG", info.outputPath("offline.jpg"));
    expect(jpg.subarray(0, 3).toString("hex")).toBe("ffd8ff");
    expect(jpg.length).toBeGreaterThan(20_000);
});
