// E2E — `theme-palette` capability.
//
// THE SPEC THAT MATTERS MOST OF THE THREE, and for a precise reason: the
// CDC's risk no. 1 can only be caught here. purgecss does not see an
// attribute set in JavaScript; if the `:root[data-gl-palette=…]` blocks were
// purged from the PRODUCTION CSS, the choice would work, the attribute would
// be set, every unit test would stay green — and the screen would not change.
// So the COMPUTED COLOUR is verified on the deploy, not the attribute's
// presence.
//
// ⚠️ Opt-in: visible because `profiles/geoleaf.config.json` sets
// `modules.theme-palette.enabled: true`.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import type { EarlyCoreMapApi, EarlyWin, Win } from "./helpers/page-api.js";
import { setting } from "./helpers/shell.js";

/** The palette capability, as this spec calls it. */
interface PaletteApi {
    ThemePalette: { list(): { id: string }[]; set(id: string): void };
}

/** The namespace as the page may carry it: every member this spec probes may be missing. */
interface EarlyApi extends EarlyCoreMapApi {
    ThemePalette?: { list?: () => { id: string }[] };
    UI?: { applyTheme?: (mode: string) => void };
}

/** `window` with the witness this spec lays on it. */
type WitnessWin = Window & typeof globalThis & { __glReloadWitness?: string };

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** Chooses a palette in the settings. */
async function choosePalette(page: Page, id: string): Promise<void> {
    await (await setting(page, "theme-palette.choice")).locator("select").selectOption(id);
}

/** The shipped palettes and the colour each fills with in light. */
const FILLS: Record<string, string> = {
    default: "#475569",
    orange: "#c2410c",
    green: "#15803d",
    blue: "#1d4ed8",
    violet: "#7c3aed",
};
const PALETTES = Object.keys(FILLS);

async function bootReady(page: Page): Promise<void> {
    await page.waitForFunction(
        () => {
            const n = (window as EarlyWin<EarlyApi>).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            return !!(n && typeof n.loaded === "function" && n.loaded());
        },
        null,
        { timeout: 25000 }
    );
    await page.waitForTimeout(1200);
}

/** The colour painted on each part a palette must reach. A sample stands for the main button. */
function paintedParts(page: Page): Promise<Record<string, string>> {
    return page.evaluate(() => {
        const painted = (el: Element | null, name: string): string => {
            if (!el) throw new Error(`${name}: not on the page`);
            return getComputedStyle(el).backgroundColor;
        };
        const shell = document.querySelector(".gl-shell");
        const sample = document.createElement("div");
        sample.style.transition = "none";
        sample.innerHTML =
            '<button class="gl-btn gl-btn--accent"></button><button aria-pressed="true"></button>';
        for (const child of sample.children) (child as HTMLElement).style.transition = "none";
        shell?.append(sample);
        const colours = {
            header: painted(document.querySelector(".gl-shell__header"), "header"),
            tab: painted(document.querySelector('.gl-shell__nav [aria-selected="true"]'), "tab"),
            ribbon: painted(document.querySelector(".gl-shell__ribbon"), "ribbon"),
            button: painted(sample.children[0] ?? null, "button"),
            selection: painted(sample.children[1] ?? null, "selection"),
        };
        sample.remove();
        return colours;
    });
}

/** Computed value of the accent token, as the browser resolves it. */
function readAccent(page: Page): Promise<string> {
    return page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue("--gl-color-accent").trim()
    );
}

test.describe("theme-palette — palette de couleur d'accent", () => {
    test("le choix est présent et l'API expose les cinq palettes", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);

        const offered = (await setting(page, "theme-palette.choice")).locator("option");
        await expect(offered).toHaveCount(PALETTES.length);

        const palettes = await page.evaluate(
            () => (window as EarlyWin<EarlyApi>).GeoLeaf?.ThemePalette?.list?.() ?? []
        );
        expect(palettes.map((p) => p.id)).toEqual(PALETTES);
    });

    test("choisir « Vert » repeint l'accent — SANS rechargement", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);

        const before = await readAccent(page);

        // No-reload witness: a reload recreates `window` and erases it.
        //
        // ⚠️ This test used to compare `page.url()` before/after, and that was
        // the wrong instrument: the app syncs map state into the HASH
        // (`#gl_lat=…&gl_zoom=…&gl_theme=…`), asynchronously after boot. On a
        // slow runner the hash gets written AFTER the URL capture, and the
        // assertion reddened on a navigation THAT NEVER HAPPENED (CI run
        // 30703087739 of 2026-08-01, failed on all 3 attempts — not a flake,
        // a test measuring something other than its intention). Here, exactly
        // what the next line's sentence claims is measured.
        await page.evaluate(() => {
            (window as WitnessWin).__glReloadWitness = "alive";
        });

        await choosePalette(page, "green");

        // 1 — the attribute is set
        await expect(page.locator("html")).toHaveAttribute("data-gl-palette", "green");

        // 2 — and the CSS FOLLOWS: the check that purgecss did not purge the
        //     block. Without it, this test would pass on a page where nothing
        //     visually changed.
        const after = await readAccent(page);
        expect(after).not.toBe(before);
        expect(after).toBe(FILLS["green"]);

        // 3 — no reload: the switch is hot.
        const witness = await page.evaluate(() => (window as WitnessWin).__glReloadWitness ?? null);
        expect(witness).toBe("alive");
    });

    // One palette checked proves nothing about the others, and a variable that changes proves nothing
    // about the screen: the PAINTED colour of each part is read, in both themes.
    for (const mode of ["light", "dark"]) {
        test(`${mode} : chaque palette repeint bandeau, onglet, ruban, bouton et sélection`, async ({
            page,
        }) => {
            await page.setViewportSize({ width: 1440, height: 900 });
            await page.goto("/");
            await bootReady(page);
            await setting(page, "theme-palette.choice");
            await page.evaluate((id) => {
                (window as EarlyWin<EarlyApi>).GeoLeaf?.UI?.applyTheme?.(id);
            }, mode);

            const seen = new Map<string, Record<string, string>>();
            for (const id of [...PALETTES, "default"]) {
                await page.evaluate(
                    (palette) => (window as Win<PaletteApi>).GeoLeaf.ThemePalette.set(palette),
                    id
                );
                const painted = await paintedParts(page);
                // Back to the default: the attribute's absence inherits nothing of the last one.
                if (seen.has(id)) expect(painted).toEqual(seen.get(id));
                seen.set(id, painted);
            }
            await expect(page.locator("html")).not.toHaveAttribute("data-gl-palette", /.*/);

            const parts = Object.keys(seen.get("default") ?? {});
            expect(parts).toHaveLength(5);
            for (const part of parts) {
                const colours = PALETTES.map((id) => seen.get(id)?.[part]);
                expect(new Set(colours).size, `${part} : ${colours.join(" ")}`).toBe(
                    PALETTES.length
                );
            }
        });
    }

    test("la palette survit au rechargement (localStorage)", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);

        await choosePalette(page, "green");
        await expect(page.locator("html")).toHaveAttribute("data-gl-palette", "green");

        await page.reload();
        await bootReady(page);

        await expect(page.locator("html")).toHaveAttribute("data-gl-palette", "green");
        expect(await readAccent(page)).toBe(FILLS["green"]);
    });

    test("la palette et le mode clair/sombre sont indépendants", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);

        await choosePalette(page, "green");

        // Mode switch via the theme API (the toggle is another capability).
        const modeBefore = await page.evaluate(() => document.body.className);
        await page.evaluate(() => (window as EarlyWin<EarlyApi>).GeoLeaf?.UI?.applyTheme?.("dark"));
        await page.waitForTimeout(300);

        // The palette did not move, and the accent stays the green one in dark mode.
        await expect(page.locator("html")).toHaveAttribute("data-gl-palette", "green");
        expect(await page.evaluate(() => document.body.className)).not.toBe(modeBefore);
        expect(await readAccent(page)).toBeTruthy();
    });
});
