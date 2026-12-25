/**
 * 129 — EVERY SCREEN OF THE STUDIO, SCANNED BY AXE, LIGHT AND DARK, ON A DESKTOP AND AT 320 PX
 *
 * The suite's surface scans (`112-a11y-surfaces`) run on the delivered variants, which do not
 * carry the studio. Here every top-level tab of the studio window is opened, then the three tabs
 * of a layer that has data (its configuration, its data with the inspector, its styles), then the
 * « Open… » dialog, and each is scanned under the WCAG 2.0, 2.1 and 2.2 A and AA rules
 * (`helpers/axe-config.js`), in the light and the dark theme, on a desktop and at 320 px — the
 * width at which the tab bars give way to a list (the studio's own reflow requirement).
 *
 * No freeze: the studio is held at zero violations. axe sees roughly a third of the criteria;
 * the keyboard, the focus order and what a screen reader says are checked by hand.
 *
 * ⚠️ WORKSTATION VARIANT ONLY — see `helpers/studio-workstation.js`.
 */

import { test, expect } from "./helpers/test.js";
import type { Page } from "@playwright/test";
import { scanComponent, waitAnimationsSettled } from "./helpers/axe-config.js";
import {
    NO_STUDIO,
    hasStudio,
    openStudio,
    serveWorkstation,
    waitForMap,
} from "./helpers/studio-workstation.js";
import type { Win } from "./helpers/page-api.js";

/** The one member the theme switch calls. */
interface ThemeApi {
    setTheme(mode: string): unknown;
}

const ORIGIN = "https://studio-a11y.geoleaf.test";
const WINDOW = ".gl-studio-dialog";
// Made-up names, of no profile: the layer is created in the studio, the column read back there.
const LAYER = "reperes";
const COLUMN = "habitants";

const COLLECTION = {
    type: "FeatureCollection",
    features: Array.from({ length: 6 }, (_, i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [5 + i * 0.2, 44] },
        properties: { type: ["école", "mairie"][i % 2], [COLUMN]: 100 * i },
    })),
};

const VIEWPORTS: Record<"desktop" | "phone", Parameters<typeof test.use>[0]> = {
    desktop: { viewport: { width: 1440, height: 900 } },
    phone: { viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true },
};

test.skip(!hasStudio, NO_STUDIO);
test.use({ serviceWorkers: "block", locale: "fr-FR" });

/**
 * Goes to a tab through the list that stands for a tab bar — present at every width, shown on a
 * phone in place of the tabs.
 */
async function visit(page: Page, depth: number, id: string): Promise<void> {
    await page.evaluate(
        ({ d, v }) => {
            const select = document.querySelector(`#gl-studio-tabselect-${d}`) as HTMLSelectElement;
            select.value = String(v);
            select.dispatchEvent(new Event("change"));
        },
        { d: depth, v: id }
    );
}

/** The tabs offered at a depth, by id. */
function tabsAt(page: Page, depth: number): Promise<string[]> {
    return page.evaluate(
        (d) =>
            [...document.querySelectorAll(`#gl-studio-tabselect-${d} option`)].map(
                (o) => (o as HTMLOptionElement).value
            ),
        depth
    );
}

/** Adds a layer with data, so that its data tab shows the inspector. */
async function addLayerWithData(page: Page): Promise<void> {
    await visit(page, 0, "layers");
    await page
        .locator('[role="tab"][aria-label="Ajouter une couche"]')
        .first()
        .dispatchEvent("click");
    await page.fill("#gl-studio-new-layer", LAYER);
    await page.locator("#gl-studio-new-layer").press("Enter");
    const data = (await tabsAt(page, 2)).find((id) => /data/i.test(id));
    await visit(page, 2, data as string);
    await page
        .locator('.gl-studio input[type="file"]')
        .first()
        .setInputFiles({
            name: `${LAYER}.geojson`,
            mimeType: "application/geo+json",
            buffer: Buffer.from(JSON.stringify(COLLECTION)),
        });
    await expect(page.locator(".gl-studio")).toContainText(COLUMN);
}

/** Scans a surface in both themes; returns the violations, by theme, as `rule: target`. */
async function scanBothThemes(page: Page, root: string): Promise<string[]> {
    const found: string[] = [];
    for (const theme of ["light", "dark"]) {
        await page.evaluate((t) => (globalThis as Win<ThemeApi>).GeoLeaf.setTheme(t), theme);
        await waitAnimationsSettled(page);
        const results = await scanComponent(page, root);
        // An open surface always passes some rule: zero passes means axe judged nothing.
        expect(results.passes.length, `${root} ${theme}: axe judged nothing`).toBeGreaterThan(0);
        for (const v of results.violations) {
            for (const node of v.nodes) found.push(`${theme} ${v.id}: ${node.target.join(" ")}`);
        }
    }
    return found;
}

for (const [name, options] of Object.entries(VIEWPORTS)) {
    test.describe(`[a11y][studio] ${name}`, () => {
        test.use(options);

        test("every tab of the window, a layer's tabs and the Open dialog: no violation", async ({
            page,
            context,
        }) => {
            test.setTimeout(240_000);
            await serveWorkstation(context, ORIGIN);
            await page.goto(`${ORIGIN}/index.html`);
            await waitForMap(page);
            await openStudio(page);
            const report: Record<string, string[]> = {};

            await addLayerWithData(page);
            for (const id of await tabsAt(page, 2)) {
                await visit(page, 2, id);
                report[`layers/${LAYER}/${id}`] = await scanBothThemes(page, WINDOW);
            }
            for (const id of await tabsAt(page, 0)) {
                await visit(page, 0, id);
                report[id] = await scanBothThemes(page, WINDOW);
            }

            await page.getByRole("button", { name: "Ouvrir…" }).click();
            const dialog = ".gl-studio-open-dialog";
            await page.locator(dialog).waitFor({ state: "visible" });
            report["Ouvrir…"] = await scanBothThemes(page, dialog);

            const dirty = Object.fromEntries(Object.entries(report).filter(([, v]) => v.length));
            expect(dirty).toEqual({});
            expect(Object.keys(report).length).toBeGreaterThan(5);
        });
    });
}
