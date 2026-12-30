/**
 * The map controls GeoLeaf adds itself answer the pointer.
 *
 * ## The defect
 *
 * MapLibre turns `pointer-events` off on its four control corners and back on for children
 * wearing `.maplibregl-ctrl`. GeoLeaf hands the adapter bare elements, which do not wear that
 * class: in a corner, a `.geoleaf-ctrl` inherited `pointer-events: none`, and a click or a tap
 * fell through to the map. The keyboard still worked, which is why no unit test saw it. The
 * credit line refused the pointer the same way, its own links included.
 *
 * ## What the spec demands
 *
 * 1. A hit test at the centre of every GeoLeaf control on the map, and of the credit line, lands
 *    INSIDE it — not on the canvas underneath.
 * 2. A real mouse click on a zoom button zooms the map; one on the switch of the light and dark
 *    themes switches the theme.
 *
 * No delivered profile switches `theme-toggle` on: the spec turns it on by rewriting the served
 * profile bundle, and counts the rewrites — a route that stopped biting would test the default
 * profile while believing otherwise.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { rewriteBundle } from "./helpers/reference-profile.js";
import { setting } from "./helpers/shell.js";
import type { Locator, Page } from "@playwright/test";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** A real mouse click at the centre — what hit testing decides, not a dispatch. */
async function mouseClick(page: Page, target: Locator): Promise<void> {
    const box = await target.boundingBox();
    if (!box) throw new Error("le contrôle n'a pas de boîte");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test.describe("contrôles de carte — ils répondent au pointeur", () => {
    test("chaque contrôle GeoLeaf reçoit le pointeur, le zoom et la bascule de thème répondent à la souris", async ({
        page,
    }) => {
        const witness = await rewriteBundle(page, (bundle) => {
            bundle.modules = bundle.modules ?? {};
            bundle.modules["theme-toggle"] = { ...bundle.modules["theme-toggle"], enabled: true };
        });
        await installSignals(page);
        await bootPage(page);
        expect(witness.served, "la retouche du profil n'a pas mordu").toBeGreaterThan(0);

        const zoomIn = page.locator('[data-gl-function="shell.zoom-in"]');
        await expect(zoomIn).toBeVisible({ timeout: 15_000 });
        // The boot veil fades out after `app:ready`: until it is gone, every hit lands on it,
        // and the test would measure the veil instead of the controls (seen on the first run).
        await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });

        // The map credit fills in as the layers of the starting theme land, each with its data
        // credit: probed before the last one, the corner is not the one a user sees. Wait until
        // two readings a second apart give the same text and the same height.
        const readCredit = () =>
            page.evaluate(() => {
                const credit = document.querySelector(".maplibregl-ctrl-attrib");
                return credit
                    ? `${credit.getBoundingClientRect().height}|${credit.textContent ?? ""}`
                    : "";
            });
        await expect
            .poll(
                async () => {
                    const first = await readCredit();
                    await page.waitForTimeout(1_000);
                    return first !== "" && first === (await readCredit());
                },
                { message: "le crédit de la carte ne se stabilise pas", timeout: 20_000 }
            )
            .toBe(true);

        const hits = await page.evaluate(() =>
            [
                ...document.querySelectorAll(
                    ".geoleaf-ctrl, .gl-branding, .gl-shell__map-buttons button"
                ),
            ]
                .map((el) => ({ el, r: el.getBoundingClientRect() }))
                .filter(({ r }) => r.width > 0 && r.height > 0)
                .map(({ el, r }) => {
                    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
                    return {
                        control: (el as HTMLElement).dataset["glFunction"] ?? String(el.className),
                        hit: hit ? `${hit.tagName}.${String(hit.className)}` : null,
                        inside: !!hit && el.contains(hit),
                    };
                })
        );
        expect(hits.map((h) => h.control)).toEqual(
            expect.arrayContaining([
                "shell.position",
                "shell.zoom-in",
                "shell.zoom-out",
                expect.stringContaining("gl-branding"),
            ])
        );
        expect(hits.filter((h) => !h.inside)).toEqual([]);

        const zoom = () =>
            page.evaluate(() =>
                (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap().getZoom()
            );
        const start = await zoom();
        await mouseClick(page, zoomIn);
        await expect.poll(zoom, { timeout: 5_000 }).toBeGreaterThan(start + 0.9);

        const isDark = () => page.evaluate(() => document.body.classList.contains("gl-theme-dark"));
        const before = await isDark();
        const toggle = (await setting(page, "theme-toggle.switch")).getByRole("switch");
        await expect(toggle).toHaveAttribute("aria-checked", String(before));
        await mouseClick(page, toggle);
        await expect.poll(isDark, { timeout: 5_000 }).toBe(!before);
        await expect(toggle).toHaveAttribute("aria-checked", String(!before));
    });
});
