/**
 * The keyboard never loses its place around a pane — on the delivered bundle, in a real browser.
 *
 * ## The defects
 *
 * 1. **The card.** The focus trap it had as a drawer over the map matched `[href]`, which takes
 *    the `<use href>` of the SVG glyph that `taxonomy` writes into its title: the glyph became
 *    the LAST focusable, and Tab from the real last control was never wrapped. The card now
 *    stands in a pane BESIDE the map, where a trap would shut the keyboard in: Tab goes on
 *    through the page, never onto the glyph, and closing gives the focus back.
 * 2. **The share panel.** Activating « Show the QR code » with the keyboard disabled then hid
 *    the focused button: the focus fell to `<body>`, and the next tabs started again from the
 *    top of the page.
 *
 * ## What the spec demands
 *
 * The focus is somewhere the user can see after each gesture. The card is opened through the
 * public façade and given a glyph like the one `taxonomy` draws — the subject is the bundle a
 * browser runs, not a demo feature.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { Win } from "./helpers/page-api.js";
import { positionInExtent } from "./helpers/reference-profile.js";
import { openPane } from "./helpers/shell.js";

/** What this spec calls on the page. */
interface Api {
    FeatureInfo: {
        openSidePanel(
            hit: {
                layerId: string;
                featureId: string;
                properties: Record<string, unknown>;
                geometry: { type: string };
                lngLat: { lat: number; lng: number };
                point: { x: number; y: number };
            },
            config: { layerId: string; fields: { field: string; type: string; label: string }[] }
        ): void;
    };
}

/** Where the panel's entity stands: somewhere inside the profile's extent. */
const SPOT = positionInExtent(0.5, 0.5);

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** Where the focus is: its box is drawn, or the user has lost it. */
const focus = (page: Page): Promise<{ inside: string; tag: string; isSeen: boolean }> =>
    page.evaluate(() => {
        const active = document.activeElement;
        const tag = active?.tagName.toLowerCase() ?? "none";
        const pane = active?.closest(".gl-shell__pane");
        const box = active?.getBoundingClientRect();
        const isSeen =
            tag !== "body" &&
            active?.closest("[inert]") === null &&
            (box?.width ?? 0) > 0 &&
            (box?.height ?? 0) > 0;
        return { inside: pane?.className ?? "", tag, isSeen };
    });

test.describe("clavier et volets — le focus n'est jamais perdu", () => {
    test.beforeEach(async ({ page }) => {
        await installSignals(page);
        await bootPage(page);
        await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
    });

    test("fiche au titre porteur d'un glyphe SVG : la tabulation en sort et y revient, la fermeture rend le focus", async ({
        page,
    }) => {
        // The control the card is opened from.
        const opener = page.locator('[data-gl-function="shell.settings"]');
        await opener.focus();
        await page.evaluate((lngLat) => {
            (window as Win<Api>).GeoLeaf.FeatureInfo.openSidePanel(
                {
                    layerId: "focus-e2e",
                    featureId: "focus-1",
                    properties: { title: "Panneau clavier" },
                    geometry: { type: "Point" },
                    lngLat,
                    point: { x: 0, y: 0 },
                },
                { layerId: "focus-e2e", fields: [{ field: "title", type: "text", label: "Titre" }] }
            );
        }, SPOT);
        const card = page.locator(".gl-poi-sidepanel");
        await expect(card).toHaveClass(/(^|\s)open(\s|$)/, { timeout: 10_000 });
        const pane = page.locator(".gl-shell__pane--right", { has: card });
        await expect(pane).toBeVisible();
        const close = pane.locator(".gl-shell__pane-head button");
        await expect(close).toBeFocused();

        // The glyph `taxonomy` writes into the title: an SVG `<use href>`, AFTER every control.
        await page.evaluate(() => {
            const host = document.querySelector(".gl-poi-sidepanel");
            if (!host) throw new Error("la fiche n'est plus `.gl-poi-sidepanel`");
            const ns = "http://www.w3.org/2000/svg";
            const svg = document.createElementNS(ns, "svg");
            const use = document.createElementNS(ns, "use");
            use.setAttribute("href", "#gl-e2e-glyph");
            svg.appendChild(use);
            host.appendChild(svg);
        });

        // Tab leaves the pane for the rest of the page, and Shift+Tab comes back.
        let steps = 0;
        do {
            await page.keyboard.press("Tab");
            steps++;
            const at = await focus(page);
            expect(at.isSeen, `perdu après ${steps} Tab (${at.tag})`).toBe(true);
            expect(["svg", "use"], "le glyphe a pris le focus").not.toContain(at.tag);
        } while ((await focus(page)).inside !== "" && steps < 8);
        expect((await focus(page)).inside, "le clavier est enfermé dans le volet").toBe("");
        for (let i = 0; i < steps; i++) await page.keyboard.press("Shift+Tab");
        await expect(close).toBeFocused();

        // Closed by the keyboard, the pane hands the focus on: it does not leave with it.
        await page.keyboard.press("Escape");
        await expect(pane).toBeHidden();
        const after = await focus(page);
        expect(after.isSeen, `focus perdu à la fermeture (${after.tag})`).toBe(true);
    });

    test("partage après « afficher le QR code » au clavier : le focus reste dans le volet", async ({
        page,
    }) => {
        await openPane(page, "permalink.share", "share");
        const panel = page.locator(".gl-share");
        await expect(panel).toBeVisible({ timeout: 10_000 });

        const qrButton = panel.locator(".gl-share__qr-btn");
        await qrButton.focus();
        await page.keyboard.press("Enter");
        await expect(panel.locator(".gl-share__qr-container svg")).toBeVisible({
            timeout: 10_000,
        });
        await expect(qrButton).toBeHidden();
        await expect(panel.locator(".gl-share__copy")).toBeFocused();
        // And the next stop starts from there, not from the top of the page.
        await page.keyboard.press("Shift+Tab");
        await expect(panel.locator(".gl-share__link")).toBeFocused();
    });
});
