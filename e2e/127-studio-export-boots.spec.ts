/**
 * 127 — A PROFILE EXPORTED BY THE STUDIO BOOTS THE APPLICATION AS IT IS
 *
 * The studio's promise for its archive: dropped under `profiles/`, the application starts on it
 * with no edit. What only the delivered bundles in a real engine establish:
 * - the archive the « Download the zip » button gives is a profile the core loads;
 * - the core loads it through the compiled bundle the archive names — ONE request — and never
 *   falls back to the cascade of source files (`config/core/*`, layer configurations, styles);
 * - the map comes up with the profile's layers;
 * - opening the profile, whose sprite carries a `style` attribute, makes the page's CSP report
 *   nothing: the core's SVG sanitizer never hands a `style` attribute to the parser.
 *
 * The profile exported is the one the application serves (the reference profile), opened through
 * « Open… ».
 * Its files are then served from the extracted archive in place of the deployed ones; a file the
 * archive lacks answers 404, so a missing piece shows instead of being masked by the deployment.
 *
 * ⚠️ WORKSTATION VARIANT ONLY. The studio is shipped by `deploy-local` alone, which CI never
 * builds (`npm run build:deploy:local`). The variant is served here FROM DISK, under a host no
 * request leaves, so no server and no vhost is involved; without the variant the spec skips and
 * says so.
 */

import fs from "node:fs";

import { unzipSync } from "fflate";

import { test, expect } from "./helpers/test.js";
import type { BrowserContext, Page } from "@playwright/test";
import {
    NO_STUDIO,
    hasStudio,
    openStudio,
    serveWorkstation,
    typeOf,
    waitForMap,
    watchCsp,
} from "./helpers/studio-workstation.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { otherDeliverableProfile } from "./helpers/reference-profile.js";

/** What `serveExport` hands back: the archive to serve once set, and what was asked of it. */
interface Served {
    archive: Map<string, Uint8Array> | null;
    asked: string[];
}

const ORIGIN = "https://studio-export.geoleaf.test";
/** A profile the variant lists: the studio offers those, and the bench is not one. */
const PROFILE = otherDeliverableProfile();
const PROFILE_PATH = `/profiles/${PROFILE}/`;

test.skip(!hasStudio, NO_STUDIO);
test.use({ serviceWorkers: "block", locale: "fr-FR" });

/** Serves `deploy-local` from disk — and, once set, the profile's folder from the archive. */
async function serveExport(context: BrowserContext): Promise<Served> {
    const state: Served = { archive: null, asked: [] };
    await serveWorkstation(context, ORIGIN, (pathname) => {
        if (!state.archive || !pathname.startsWith(PROFILE_PATH)) return null;
        const rel = pathname.slice(PROFILE_PATH.length);
        state.asked.push(rel);
        const bytes = state.archive.get(rel);
        if (!bytes) return { status: 404, body: "" };
        return { body: Buffer.from(bytes), contentType: typeOf(rel) };
    });
    return state;
}

/** The engine layers the application draws for the profile's layers. */
function profileLayers(page: Page): Promise<number> {
    return page.evaluate(() => {
        const native = (globalThis as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap();
        return native.getStyle().layers.filter((l) => l.id.startsWith("gl-")).length;
    });
}

test("the archive the studio exports boots the application through its bundle", async ({
    page,
    context,
}) => {
    test.setTimeout(240_000);
    const state = await serveExport(context);
    const violations = await watchCsp(page);
    const failures: string[] = [];
    page.on("console", (m) => {
        if (/init failed|profile.*(?:failed|error)/i.test(m.text())) failures.push(m.text());
    });

    await page.goto(`${ORIGIN}/index.html`);
    await page.evaluate((id) => localStorage.setItem("gl-profile", id), PROFILE);
    await page.reload();
    await waitForMap(page);
    const deployedLayers = await profileLayers(page);
    expect(deployedLayers).toBeGreaterThan(0);

    // Open the served profile in the studio, then export it with the button an author uses.
    await openStudio(page);
    await page.getByRole("button", { name: "Ouvrir…" }).click();
    await page.getByRole("button", { name: `Profil servi : ${PROFILE}` }).click();
    await expect(page.locator(".gl-studio-statusline")).toContainText(PROFILE, {
        timeout: 60_000,
    });
    await page.locator('.gl-studio-tabbar [role="tab"]').filter({ hasText: "Export" }).click();
    const download = page.waitForEvent("download", { timeout: 120_000 });
    await page.getByRole("button", { name: "Télécharger le zip" }).click();
    const zipPath = await (await download).path();
    expect(zipPath).toBeTruthy();
    // Read before the reload below: the record starts again with each page.
    expect(await violations()).toEqual([]);

    const entries = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
    const prefix = `${PROFILE}/`;
    state.archive = new Map(
        Object.entries(entries)
            .filter(([name]) => name.startsWith(prefix))
            .map(([name, bytes]) => [name.slice(prefix.length), bytes])
    );
    const exported = JSON.parse(new TextDecoder().decode(state.archive.get("profile.json"))) as {
        bundleFile: string;
    };
    expect(exported.bundleFile).toMatch(/^profile-bundle\.[0-9a-f]{16}\.json$/);
    expect(state.archive.has(exported.bundleFile)).toBe(true);

    // The application, reloaded on the archive.
    await page.reload();
    await waitForMap(page);
    await expect.poll(() => profileLayers(page), { timeout: 30_000 }).toBe(deployedLayers);

    expect(failures).toEqual([]);
    expect(state.asked.filter((rel) => rel === exported.bundleFile)).toHaveLength(1);
    const cascade = state.asked.filter(
        (rel) => rel.startsWith("config/core/") || /_config\.json$|\/styles\//.test(rel)
    );
    expect(cascade).toEqual([]);
    // Nothing the application asked for under the profile was missing from the archive.
    expect(state.asked.filter((rel) => !state.archive?.has(rel.split("?")[0] ?? ""))).toEqual([]);
});
