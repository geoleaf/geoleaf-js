/**
 * One malformed property does not keep the sheet of its feature from opening.
 *
 * ## The defect
 *
 * A layer served by a third party owes the application nothing. A property declared as a table,
 * as reviews or as opening hours may hold `null` where an object was expected. The widget read a
 * key of that `null`, the exception climbed from the widget to the builder of the surface, and
 * the popup of that feature never opened — the click did nothing, with no message.
 *
 * ## What the spec demands
 *
 * On the shipped bundle of both deliverables, with three such fields declared on a layer the
 * profile shows at boot: a click on a feature whose three values are malformed opens the popup, the
 * title is there, and so is what the values still hold that is well formed.
 *
 * Unit tests cover each widget; this spec shows the surface opening in a browser, on the minified
 * bundle, through the seam a real click goes through.
 *
 * Run after the deploy is rebuilt (`npm run build:deploy`).
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import { positionInExtent } from "./helpers/reference-profile.js";

/** The title the clicked feature carries: a name no feature of a profile has. */
const NAME = "Repère mal formé";
/** Where the click is said to land: the middle of the reference profile's extent. */
const CLICKED_AT = positionInExtent(0.5, 0.5);

/** The three fields added to the layer: a widget each, on the popup and the panel. */
const ADDED_FIELDS = [
    {
        field: "properties.specs",
        label: "Specs",
        primitive: "object[]",
        widget: "table",
        options: {
            columns: [
                { key: "k", label: "Key" },
                { key: "v", label: "Value" },
            ],
        },
    },
    { field: "properties.reviews", label: "Reviews", primitive: "object[]", widget: "reviews" },
    { field: "properties.hours", label: "Hours", primitive: "object", widget: "hours" },
].map((f) => ({ ...f, display: { surfaces: ["popup", "sidepanel"] } }));

/** What a third-party layer may really carry in those three properties. */
const MALFORMED = {
    specs: ["Height: 12 m", null, 42],
    reviews: [null, { authorName: "Ana", rating: 4 }],
    hours: { mon: [null, { open: "09:00", close: "12:00" }], tue: [null] },
};

/** The part of the profile bundle this spec reads and rewrites. */
interface Bundle {
    themes?: { defaultTheme?: string; themes?: ThemeEntry[] };
    layerConfigs?: Record<string, { attributes?: { titleField?: string; fields?: unknown[] } }>;
}

/** One theme of a profile, as far as this spec reads it. */
interface ThemeEntry {
    id?: string;
    layers?: Array<{ id?: string; visible?: boolean }>;
}

/** The layer the spec clicks on, found in the profile the page loaded. */
interface Target {
    layerId: string;
    /** Property that holds the title, without its `properties.` prefix. */
    titleProperty: string;
}

/**
 * Finds a layer the default theme shows at boot and that declares a title among its properties.
 *
 * The layer is read from the bundle, never named here: the spec follows whichever profile the
 * harness pins, and a declared layer that is not mounted would render nothing.
 */
function pickTarget(bundle: Bundle): Target | null {
    const themes = bundle.themes?.themes ?? [];
    const theme = themes.find((t) => t.id === bundle.themes?.defaultTheme) ?? themes[0];
    for (const entry of theme?.layers ?? []) {
        const title = entry.id
            ? bundle.layerConfigs?.[entry.id]?.attributes?.titleField
            : undefined;
        if (entry.id && entry.visible !== false && title?.startsWith("properties.")) {
            return { layerId: entry.id, titleProperty: title.slice("properties.".length) };
        }
    }
    return null;
}

/**
 * Serves every profile bundle with the three fields added to the layer {@link pickTarget} finds.
 *
 * @returns The layer rewritten in the last bundle served — `null` means the spec looked at an
 *   untouched page.
 */
async function declareFields(context: BrowserContext): Promise<{ target: Target | null }> {
    const witness: { target: Target | null } = { target: null };
    await context.route("**/profiles/*/profile-bundle.json**", async (route) => {
        const bundle = (await (await route.fetch()).json()) as Bundle;
        const target = pickTarget(bundle);
        const attributes = target ? bundle.layerConfigs?.[target.layerId]?.attributes : undefined;
        if (target && attributes) {
            attributes.fields = [...(attributes.fields ?? []), ...ADDED_FIELDS];
            witness.target = target;
        }
        await route.fulfill({ json: bundle });
    });
    return witness;
}

/**
 * Sends the click through the kernel seam until the popup is in the page.
 *
 * The listeners of the seam are attached after `geoleaf:app:ready`, so a single dispatch can be
 * dropped; a bounded poll is the pattern of `22-feature-info.spec.ts`. A popup that never comes
 * fails the wait.
 */
async function clickFeature(page: Page, target: Target): Promise<void> {
    await page.waitForFunction(
        (detail) => {
            document.dispatchEvent(new CustomEvent("geoleaf:feature:click", { detail }));
            return document.querySelector(".gl-fi-popup-ml .gl-poi-popup") !== null;
        },
        {
            layerId: target.layerId,
            featureId: "malformed-1",
            properties: { ...MALFORMED, [target.titleProperty]: NAME },
            geometry: null,
            lngLat: CLICKED_AT,
            point: { x: 300, y: 300 },
        },
        { timeout: 15_000, polling: 250 }
    );
}

for (const variant of ["core", "full"] as const) {
    test.describe(`deploy-${variant}`, () => {
        test.use({ baseURL: baseURL(variant), serviceWorkers: "block" });

        test("une propriété mal formée n'empêche pas le popup de s'ouvrir", async ({
            page,
            context,
        }) => {
            const witness = await declareFields(context);
            await installSignals(page);
            await bootPage(page);
            const target = witness.target;
            if (!target) throw new Error("la retouche du profil n'a pas mordu");

            await clickFeature(page, target);

            const popup = page.locator(".gl-fi-popup-ml .gl-poi-popup");
            await expect(popup).toBeVisible();
            await expect(popup).toContainText(NAME);
            // What the values hold that is well formed is rendered: the split row of the
            // table, the one real review, the one real slot.
            await expect(popup).toContainText("Height");
            await expect(popup).toContainText("Ana");
            await expect(popup).toContainText("09:00–12:00");
        });
    });
}
