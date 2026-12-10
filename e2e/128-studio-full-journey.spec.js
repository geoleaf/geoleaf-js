// @ts-check
/**
 * 128 — A PROFILE MADE IN THE STUDIO FROM NOTHING BOOTS THE APPLICATION, FROM ITS ZIP AND FROM
 * THE SERVER IT WAS PUBLISHED TO
 *
 * The author's whole journey, by the buttons an author uses: a new profile, a layer, its data
 * imported from a file, a style written by an assistant; then the archive downloaded, and the
 * profile published on the application's server. What only the delivered bundles in a real
 * engine establish:
 * - the archive boots the application through the compiled bundle it names — ONE request, never
 *   the cascade of source files — and the map draws the layer the author made;
 * - the files the studio published boot it the same way;
 * - no step of the journey breaks the page's Content-Security-Policy.
 *
 * The application's server is played by the route: what the studio writes with `PUT` is kept in
 * memory and served back, by `GET` and `HEAD`, from the folder the application reads its
 * profiles from; the variant's own files come from disk. The profile is chosen by
 * `localStorage['gl-profile']`, the profile switcher's store.
 *
 * ⚠️ WORKSTATION VARIANT ONLY — see `helpers/studio-workstation.js`.
 */

import fs from "node:fs";

import { unzipSync } from "fflate";

import { test, expect } from "./helpers/test.js";
import {
    NO_STUDIO,
    hasStudio,
    openStudio,
    serveWorkstation,
    typeOf,
    waitForMap,
    watchCsp,
} from "./helpers/studio-workstation.js";

const ORIGIN = "https://studio-journey.geoleaf.test";
/** The identifier the studio gives a new profile. */
const PROFILE = "profil";
const FOLDER = `/profiles/${PROFILE}/`;
const LAYER = "sites";

/** Synthetic points over the default view: a category per feature. */
const COLLECTION = {
    type: "FeatureCollection",
    features: Array.from({ length: 24 }, (_, i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [5 + (i % 6) * 0.4, 44 + Math.floor(i / 6) * 0.4] },
        properties: { type: ["école", "mairie", "gare"][i % 3] },
    })),
};

test.skip(!hasStudio, NO_STUDIO);
test.use({ serviceWorkers: "block", locale: "fr-FR" });

/**
 * The profile folder as the server holds it: the archive once set, else what was published.
 *
 * @typedef {{
 *   archive: Map<string, Uint8Array> | null,
 *   published: Map<string, Buffer>,
 *   asked: string[],
 * }} ServerState
 */

/**
 * Serves the variant, the profile folder from the archive or from what was published, and keeps
 * what the studio writes.
 *
 * @param {import("@playwright/test").BrowserContext} context
 * @returns {Promise<ServerState>}
 */
async function serveJourney(context) {
    /** @type {ServerState} */
    const state = { archive: null, published: new Map(), asked: [] };
    await serveWorkstation(context, ORIGIN, (pathname, request) => {
        if (!pathname.startsWith(FOLDER)) return null;
        const rel = pathname.slice(FOLDER.length);
        const method = request.method();
        if (method === "PUT") {
            state.published.set(rel, request.postDataBuffer() ?? Buffer.alloc(0));
            return { status: 201, body: "" };
        }
        if (method === "DELETE") {
            state.published.delete(rel);
            return { status: 204, body: "" };
        }
        state.asked.push(rel);
        const bytes = state.archive ? state.archive.get(rel) : state.published.get(rel);
        if (!bytes) return { status: 404, body: "" };
        return { body: Buffer.from(bytes), contentType: typeOf(rel) };
    });
    return state;
}

/**
 * Makes the profile in the studio: a layer, its data, a style written by the categorized
 * assistant.
 *
 * @param {import("@playwright/test").Page} page
 */
async function makeProfile(page) {
    const bars = page.locator(".gl-studio-tabbar");
    const tab = (/** @type {number} */ depth, /** @type {string} */ label) =>
        bars.nth(depth).locator('[role="tab"]').filter({ hasText: label }).first().click();
    await tab(0, "layers");
    await bars.nth(1).locator('[role="tab"][aria-label="Ajouter une couche"]').click();
    await page.fill("#gl-studio-new-layer", LAYER);
    await page.locator("#gl-studio-new-layer").press("Enter");
    await tab(2, "Données");
    await page
        .locator('.gl-studio input[type="file"]')
        .first()
        .setInputFiles({
            name: `${LAYER}.geojson`,
            mimeType: "application/geo+json",
            buffer: Buffer.from(JSON.stringify(COLLECTION)),
        });
    await expect(page.locator(".gl-studio")).toContainText("mairie");
    await tab(2, "Styles");
    await tab(3, "default.json");
    await page
        .locator(".gl-studio-assist button", { hasText: "Écrire une règle par valeur" })
        .click();
}

/**
 * Downloads the archive from the export tab, the profile folder's files by relative path.
 *
 * @param {import("@playwright/test").Page} page
 * @returns {Promise<Map<string, Uint8Array>>}
 */
async function downloadArchive(page) {
    await page.locator('.gl-studio-tabbar [role="tab"]').filter({ hasText: "Export" }).click();
    const download = page.waitForEvent("download", { timeout: 120_000 });
    await page.getByRole("button", { name: "Télécharger le zip" }).click();
    const zipPath = /** @type {string} */ (await (await download).path());
    const entries = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
    const prefix = `${PROFILE}/`;
    return new Map(
        Object.entries(entries)
            .filter(([name]) => name.startsWith(prefix))
            .map(([name, bytes]) => [name.slice(prefix.length), bytes])
    );
}

/**
 * The bundle a profile folder names.
 *
 * @param {(rel: string) => Uint8Array | undefined} read
 * @returns {string}
 */
function bundleOf(read) {
    const profile = JSON.parse(
        new TextDecoder().decode(/** @type {Uint8Array} */ (read("profile.json")))
    );
    return profile.bundleFile;
}

/**
 * Reloads the application on the profile and checks how it booted: one request of its bundle,
 * no source file of the cascade, the layer drawn.
 *
 * @param {import("@playwright/test").Page} page
 * @param {ServerState} state
 * @param {string} bundleFile
 */
async function expectBootFromBundle(page, state, bundleFile) {
    state.asked.length = 0;
    await page.reload();
    await waitForMap(page);
    await expect
        .poll(
            () =>
                page.evaluate((prefix) => {
                    const map = /** @type {any} */ (globalThis).GeoLeaf.Core.getMap();
                    return map
                        .getNativeMap()
                        .getStyle()
                        .layers.filter((/** @type {any} */ l) => l.id.startsWith(prefix)).length;
                }, `gl-${LAYER}-`),
            { timeout: 30_000 }
        )
        .toBeGreaterThan(0);
    expect(state.asked.filter((rel) => rel.split("?")[0] === bundleFile)).toHaveLength(1);
    const cascade = state.asked.filter(
        (rel) => rel.startsWith("config/core/") || /_config\.json|\/styles\//.test(rel)
    );
    expect(cascade).toEqual([]);
}

test("a profile made in the studio boots the application from its zip and from its server", async ({
    page,
    context,
}) => {
    test.setTimeout(300_000);
    const state = await serveJourney(context);
    const violations = await watchCsp(page);
    // The record starts again with each page: read before each reload.
    /** @type {string[]} */
    const blocked = [];
    const keep = async () => blocked.push(...(await violations()));
    /** @type {string[]} */
    const failures = [];
    page.on("console", (m) => {
        if (/init failed|profile.*(?:failed|error)/i.test(m.text())) failures.push(m.text());
    });

    await page.goto(`${ORIGIN}/index.html`);
    await waitForMap(page);
    await openStudio(page);
    await makeProfile(page);
    const archive = await downloadArchive(page);
    const archived = bundleOf((rel) => archive.get(rel));
    expect(archived).toMatch(/^profile-bundle\.[0-9a-f]{16}\.json$/);
    expect(archive.has(archived)).toBe(true);

    // The same profile, published on the application's server by its button.
    await page.getByRole("button", { name: "Publier sur le serveur" }).click();
    await expect(page.locator(".gl-studio-statusline")).toContainText("Profil publié", {
        timeout: 60_000,
    });
    const published = bundleOf((rel) => state.published.get(rel));
    expect(state.published.has(published)).toBe(true);

    // The application, reloaded on the archive.
    await keep();
    await page.evaluate((id) => localStorage.setItem("gl-profile", id), PROFILE);
    state.archive = archive;
    await expectBootFromBundle(page, state, archived);
    expect(state.asked.filter((rel) => !archive.has(rel.split("?")[0] ?? ""))).toEqual([]);

    // The application, reloaded on what the studio published.
    await keep();
    state.archive = null;
    await expectBootFromBundle(page, state, published);

    await keep();
    expect(failures).toEqual([]);
    expect(blocked).toEqual([]);
});
