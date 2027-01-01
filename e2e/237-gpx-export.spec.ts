/**
 * 237 — A TRACK LEAVES THE MAP: the GPX file of an itinerary and of a circuit
 *
 * What is read is the file the browser saves: the button, the lazy chunk that
 * writes it, the altitudes and the credits are the shipped application's own. Every vertex of the
 * line must be in it, and none besides.
 *
 * The altitudes come from tiles answered here, so that the file never depends on a public server:
 * the same hill everywhere, or nothing at all for the case without a network.
 *
 * Target: deploy-coverage (port 8769).
 */
import fs from "node:fs";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";

import packages from "../scripts/lib/packages.cjs";
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import {
    clickCircuit,
    isElevationTile,
    serveElevationLocally,
    showCircuit,
} from "./helpers/circuit.js";
import { REFERENCE_PROFILE, referenceCircuit } from "./helpers/reference-profile.js";
import { openPane } from "./helpers/shell.js";

test.use({
    baseURL: baseURL("coverage"),
    serviceWorkers: "block",
    viewport: { width: 1280, height: 800 },
});

const CIRCUIT = referenceCircuit();

/** An answer of the engine, captured from the public server and versioned with the plugin. */
const ROUTE: unknown = JSON.parse(
    fs.readFileSync(
        path.join(
            (packages.requireByDirName("routing") as { absDir: string }).absDir,
            "fixtures",
            "valhalla-reunion-3-waypoints.json"
        ),
        "utf8"
    )
);

/** A saved file, read back. */
interface Saved {
    readonly fileName: string;
    readonly order: string[];
    readonly stops: string[];
    readonly vertices: [number, number][];
    readonly altitudes: number;
    readonly credits: string;
}

/** Presses a button and reads the file the browser saves. */
async function savedBy(page: Page, button: Locator): Promise<Saved> {
    const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 20_000 }),
        button.click(),
    ]);
    const text = fs.readFileSync(await download.path(), "utf8");
    const all = (pattern: RegExp): RegExpMatchArray[] => [...text.matchAll(pattern)];
    const points = all(/<trkpt lat="([^"]+)" lon="([^"]+)">(<ele>[-\d.]+<\/ele>)?<\/trkpt>/g);
    return {
        fileName: download.suggestedFilename(),
        order: all(/^ {2}<(metadata|wpt|trk|rte)\b/gm).map((m) => m[1] ?? ""),
        stops: all(/<wpt [^>]*>\s*<name>([^<]*)<\/name>/g).map((m) => m[1] ?? ""),
        vertices: points.map((m): [number, number] => [Number(m[2]), Number(m[1])]),
        altitudes: points.filter((m) => m[3] !== undefined).length,
        credits: /<metadata>.*<desc>(.*)<\/desc><\/metadata>/.exec(text)?.[1] ?? "",
    };
}

/** The application, its engine answered by the captured answer. */
async function boot(page: Page): Promise<void> {
    await serveBasemapTilesLocally(page.context(), REFERENCE_PROFILE);
    await page.route(
        (url) => url.pathname.endsWith("/route"),
        (route) =>
            route.fulfill({
                json: ROUTE,
                headers: {
                    "access-control-allow-origin": "*",
                    "access-control-allow-headers": "*",
                },
            })
    );
    await armAppReadyWitness(page);
    await page.goto("/?lang=fr");
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 10_000 });
}

/** The card of the circuit, in the side panel, and its button. */
async function circuitButton(page: Page): Promise<Locator> {
    await clickCircuit(page, CIRCUIT);
    await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
    const button = page.locator('.gl-poi-sidepanel [data-gl-action-id="routing.gpx"]');
    await expect(button).toBeVisible({ timeout: 10_000 });
    return button;
}

test("un circuit s'enregistre depuis sa fiche, avec l'altitude de chaque sommet", async ({
    page,
}) => {
    await serveElevationLocally(page.context());
    await boot(page);
    const line = await showCircuit(page, CIRCUIT);
    const button = await circuitButton(page);
    await expect(button).toHaveText("GPX");
    const saved = await savedBy(page, button);

    expect(saved.fileName).toMatch(/\.gpx$/);
    expect(saved.fileName).toContain(CIRCUIT.title);
    expect(saved.vertices).toEqual(line.map(([lon, lat]) => [lon, lat]));
    expect(saved.altitudes).toBe(line.length);
    expect(saved.credits).not.toBe("");
    expect(saved.credits).not.toContain("<");
    // Nothing else on the page tells that the file left.
    await expect(
        page.locator(".gl-toast", { hasText: `Téléchargement lancé : ${saved.fileName}` })
    ).toBeVisible();
    // The card is still there: the export does not take the visitor elsewhere.
    await expect(button).toBeVisible();
});

test("sans altitude, le fichier part quand même et le message le dit", async ({ page }) => {
    await page.context().route(
        (url) => isElevationTile(url.href),
        (route) => route.abort()
    );
    await boot(page);
    const line = await showCircuit(page, CIRCUIT);
    const saved = await savedBy(page, await circuitButton(page));
    expect(saved.vertices).toHaveLength(line.length);
    expect(saved.altitudes).toBe(0);
    await expect(page.locator(".gl-toast", { hasText: "sans toutes ses altitudes" })).toBeVisible();
});

test("un itinéraire s'enregistre depuis son panneau, avec ses étapes nommées", async ({ page }) => {
    await serveElevationLocally(page.context());
    await boot(page);
    await openPane(page, "routing.panel", "routing");
    const button = page.locator(".gl-routing-panel__export");
    for (const stop of ["-20.8823, 55.4504", "-21.3393, 55.4781"]) {
        await page.locator(".gl-routing-add__field").fill(stop);
        await page.locator(".gl-routing-add__submit").click();
    }
    await expect(page.locator(".gl-routing-steps__item")).toHaveCount(2);
    await expect(button, "rien à exporter avant le calcul").toBeHidden();
    await page.locator(".gl-routing-panel__compute").click();
    await expect(button).toBeVisible({ timeout: 20_000 });
    const saved = await savedBy(page, button);

    expect(saved.order).toEqual(["metadata", "wpt", "wpt", "trk"]);
    // Typed as coordinates, they have no name of their own: the file says what each one is.
    expect(saved.stops).toEqual(["Départ", "Arrivée"]);
    expect(saved.vertices.length).toBeGreaterThan(100);
    expect(saved.altitudes).toBe(saved.vertices.length);
    expect(saved.credits).toContain("OpenStreetMap");
});
