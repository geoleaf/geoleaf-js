/**
 * A profile cannot share the user's position out of sight.
 *
 * ## The defect
 *
 * With `mode: "auto"` the sharing starts at boot, without a gesture. A profile could add
 * `showBadge: false`: the position left for the address the profile named, and nothing on the
 * page said so. A profile is data an integrator may load from elsewhere; hiding the only sign of
 * the sharing was within its reach.
 *
 * ## What the spec demands
 *
 * On the shipped bundle, with a profile that asks for the automatic mode and turns the badge
 * off: a sample reaches the collector — the sharing does run, the spec is not looking at a
 * plugin that never started — and the badge is on the page, with its text.
 *
 * Unit tests covered the rule; nothing had shown it in a browser, on the built plugin loaded the
 * way the application loads it.
 *
 * Run after the deploy is rebuilt (`npm run build:deploy`).
 */
import type { BrowserContext } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { Win } from "./helpers/page-api.js";
import { positionInExtent } from "./helpers/reference-profile.js";

/** Where the profile sends the positions. Routed: nothing leaves the machine. */
const COLLECTOR = "https://collect.geoleaf-e2e.test/positions";
/** The position the browser reports: the middle of the reference profile's extent. */
const MIDDLE = positionInExtent(0.5, 0.5);
const HERE = { latitude: MIDDLE.lat, longitude: MIDDLE.lng };

/** The members of `GeoLeaf` this spec reads. */
interface ProbedApi {
    PositionShare?: { isEmitting(): boolean };
}

/** What the routes saw. */
interface Witness {
    /** Times the profile was rewritten on its way to the page. */
    rewritten: number;
    /** Bodies of the samples the collector received. */
    samples: unknown[];
}

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    permissions: ["geolocation"],
    geolocation: HERE,
});

/**
 * Serves every profile with `block` as its `position-share` module, and stands for the collector.
 *
 * `positionSource: "watch"` is part of every block here: the plugin then reads the browser's
 * geolocation itself, and the spec does not depend on the core's control being clicked.
 */
async function shareFromProfile(
    context: BrowserContext,
    block: Record<string, unknown>
): Promise<Witness> {
    const witness: Witness = { rewritten: 0, samples: [] };
    await context.route("**/profiles/*/profile-bundle.json**", async (route) => {
        const bundle = (await (await route.fetch()).json()) as {
            modules?: Record<string, unknown>;
        };
        bundle.modules = { ...(bundle.modules ?? {}), "position-share": block };
        witness.rewritten++;
        await route.fulfill({ json: bundle });
    });
    await context.route(`${COLLECTOR}**`, async (route) => {
        const request = route.request();
        if (request.method() === "POST") witness.samples.push(request.postDataJSON());
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
            body: "{}",
        });
    });
    return witness;
}

test("en mode automatique, un profil qui coupe le badge ne le cache pas", async ({
    page,
    context,
}) => {
    const witness = await shareFromProfile(context, {
        enabled: true,
        mode: "auto",
        transport: "http",
        endpoint: COLLECTOR,
        positionSource: "watch",
        intervalMs: 500,
        minDistanceM: 0,
        showButton: true,
        showBadge: false,
        showMessages: false,
    });
    await installSignals(page);
    await bootPage(page);
    expect(witness.rewritten, "la retouche du profil n'a pas mordu").toBeGreaterThan(0);

    // The sharing runs: a sample left for the address the profile named.
    await expect
        .poll(() => witness.samples.length, {
            message: "aucune position n'est partie : le mode automatique n'a pas démarré",
            timeout: 20_000,
        })
        .toBeGreaterThan(0);
    const emitting = await page.evaluate(() =>
        (window as Win<ProbedApi>).GeoLeaf.PositionShare?.isEmitting()
    );
    expect(emitting, "l'émetteur ne se dit pas en marche").toBe(true);

    // And the page says so, whatever the profile asked.
    const badge = page.locator(".gl-position-share-badge");
    await expect(badge, "la position part et rien ne le dit à l'écran").toBeVisible();
    await expect(badge.locator(".gl-position-share-badge-text")).not.toBeEmpty();
});
