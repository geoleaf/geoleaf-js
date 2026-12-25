// Every interface surface, OPENED, scanned by axe — at desktop and phone width, light and dark.
//
// WHY. The axe scans of the suite ran on the initial state, plus a handful of dialogs. Surfaces
// that only exist once opened — the routing panel, the geocoding results, the isochrone window,
// the navigation banner, the position-share badge, the attribute form of the editor, the filter
// panel, the share dialog, the feature side panel, the language and palette popovers — had never
// been scanned once open. This spec opens each one, the way an existing spec already proved, and
// scans it under the WCAG 2.0, 2.1 and 2.2 A and AA rules (`helpers/axe-config.js`).
//
// VERDICT. Not `toEqual([])`: some surfaces carry violations on the day this was written. Each
// scanned state is held to a shrinking freeze (`helpers/a11y-freeze.js`, file
// `scripts/.baselines/a11y-violations.json`) — a new violation fails, a fixed one fails until it
// leaves the freeze.
//
// THEME. The theme follows the profile, not `prefers-color-scheme`: `colorScheme: "dark"` leaves
// the page light. Dark is set the way `02-storage.spec.ts` proved it: the body classes, once
// `geoleaf:app:ready` has fired — before it, `applyTheme()` wipes them during the boot.
//
// ⚠️ axe sees roughly a third of the criteria. A surface frozen at zero here is not accessible
// for that: keyboard operation, focus order and announcements are judged by behavioural specs.

import { test, expect } from "./helpers/test.js";
import type { Page } from "@playwright/test";
import { baseURL } from "./helpers/base-url.js";
import { scanComponent, waitAnimationsSettled } from "./helpers/axe-config.js";
import { expectFrozen } from "./helpers/a11y-freeze.js";
import { HERE, SURFACES, boot } from "./helpers/surfaces.js";
import type { Win } from "./helpers/page-api.js";
import { surfaceBench } from "./helpers/reference-profile.js";

/** The one member the theme switch calls. */
interface ThemeApi {
    setTheme(mode: "dark" | "light"): unknown;
}

/** What the shared surfaces read of the bench profile: its layers, and a place inside it. */
const BENCH = surfaceBench();

test.use({
    baseURL: baseURL("full"),
    // The geocoding answer is a patched `window.fetch`; a service worker would fetch around it.
    serviceWorkers: "block",
    permissions: ["geolocation"],
    geolocation: HERE,
});

const VIEWPORTS: Record<"desktop" | "phone", Parameters<typeof test.use>[0]> = {
    desktop: { viewport: { width: 1440, height: 900 } },
    phone: { viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true },
};

/**
 * Switches the theme the way the app's own toggle does, and returns the surface colour token the
 * scanned surface now reads. A class laid on the body alone is not a switch: the map container
 * keeps its own theme class, the surfaces inside it keep the light tokens, and every « dark »
 * state would be judged on a light rendering.
 * @param root the scanned surface's selector
 */
async function setTheme(page: Page, dark: boolean, root: string): Promise<string> {
    return page.evaluate(
        ({ d, r }) => {
            (window as Win<ThemeApi>).GeoLeaf.setTheme(d ? "dark" : "light");
            const at = document.querySelector(r) ?? document.body;
            return getComputedStyle(at).getPropertyValue("--gl-color-bg-surface").trim();
        },
        { d: dark, r: root }
    );
}

for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    test.describe(`[a11y][surfaces] ${vpName}`, () => {
        test.use(vp);
        for (const surface of SURFACES) {
            if (surface.only && surface.only !== vpName) continue;
            test(`${surface.name} — opened, light and dark, holds to its freeze`, async ({
                page,
            }, testInfo) => {
                test.setTimeout(90_000);
                await boot(page, BENCH);
                await surface.open(page, BENCH);
                const tokens: Record<string, string> = {};
                for (const theme of ["light", "dark"]) {
                    tokens[theme] = await setTheme(page, theme === "dark", surface.root);
                    if (theme === "dark") {
                        // The switch took: the surface token is no longer the light theme's.
                        expect(tokens["dark"], `${surface.name}: dark theme not applied`).not.toBe(
                            tokens["light"]
                        );
                    }
                    // The surface may sit in a sheet that is still sliding in: an ANCESTOR's fade is
                    // not seen by the scoped wait of scanComponent, and axe would read interpolated
                    // colours (measured: a contrast violation on the routing panel 2 runs out of 3).
                    await waitAnimationsSettled(page);
                    const results = await scanComponent(page, surface.root);
                    // An open surface always passes some rule: zero passes means axe judged nothing.
                    expect(
                        results.passes.length,
                        `${surface.name}: axe judged nothing`
                    ).toBeGreaterThan(0);
                    expectFrozen(results, `${surface.name}|${vpName}|${theme}`, testInfo);
                }
            });
        }
    });
}
