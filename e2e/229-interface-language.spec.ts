// The interface in the user's language, the data in the profile's: two languages that never mix.
//
// The static checks prove that each key exists in the six languages. They do not see a text written
// in the code, a name read too early (French is what answers then) or a key nobody declared. Here
// each surface is OPENED in English over a French profile, and every text of the page is read: one
// that the French dictionary holds and the English one does not is an interface text left behind.
// What the profile itself says is left out: it is in its own language, whatever the interface.

import { createRequire } from "node:module";
import path from "node:path";

import type { Page } from "@playwright/test";

import packages from "../scripts/lib/packages.cjs";
import { baseURL } from "./helpers/base-url.js";
import { REFERENCE_PROFILE, rewriteBundle, surfaceBench } from "./helpers/reference-profile.js";
import { openPane, openSettings, setting } from "./helpers/shell.js";
import { HERE, SURFACES, boot } from "./helpers/surfaces.js";
import { test, expect } from "./helpers/test.js";

interface LangFiles {
    langTable(langDir: string, code: string): Record<string, string>;
}
const { langTable } = createRequire(import.meta.url)("../scripts/lib/lang-files.cjs") as LangFiles;

const KEY = /^[a-z][\w-]*(\.[\w-]+)+$/;
const OTHERS = ["de", "es", "it", "pt"];

/** Every text of the interface in one language, core and plugins. */
const textsIn = (code: string): string[] =>
    (packages.all() as { absDir: string }[]).flatMap((pkg) =>
        Object.values(langTable(path.join(pkg.absDir, "src", "lang"), code))
    );

/** What tells that a text is one of these: the text itself, or its form around the values it takes. */
function recognizer(texts: readonly string[]): (text: string) => boolean {
    const plain = new Set(texts.filter((text) => !text.includes("{")));
    const forms = texts
        // Around its values, a form needs words of its own to be told from any other text.
        .filter((text) => /[\p{L} ]{6,}/u.test(text.replace(/\{\w+\}/g, "")))
        .filter((text) => text.includes("{"))
        .map((text) =>
            text.split(/\{\w+\}/).map((part) => part.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&"))
        )
        .map((parts) => new RegExp(`^${parts.join(".+")}$`, "u"));
    return (text) => plain.has(text) || forms.some((form) => form.test(text));
}

/** Every text the page holds, drawn or named, once each. */
const pageTexts = (page: Page): Promise<string[]> =>
    page.evaluate(() => {
        const found = new Set<string>();
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const { parentElement, textContent } = walker.currentNode;
            if (!parentElement?.closest("script, style, noscript, template"))
                found.add((textContent ?? "").trim());
        }
        for (const el of document.querySelectorAll("[aria-label], [title], [placeholder]"))
            for (const name of ["aria-label", "title", "placeholder"])
                found.add((el.getAttribute(name) ?? "").trim());
        found.delete("");
        return [...found];
    });

/** The texts of the active profile, in the language it was written in. */
async function profileTexts(page: Page): Promise<Set<string>> {
    const texts = new Set<string>();
    const collect = (value: unknown): void => {
        if (typeof value === "string") texts.add(value.trim());
        else if (value !== null && typeof value === "object") Object.values(value).forEach(collect);
    };
    collect(
        await page.evaluate(() => {
            const { GeoLeaf } = window as unknown as {
                GeoLeaf: { Config: { getActiveProfile(): unknown } };
            };
            return JSON.parse(JSON.stringify(GeoLeaf.Config.getActiveProfile())) as unknown;
        })
    );
    return texts;
}

/** The texts of the page that belong to `wrong` and not to `right`, and the raw keys. */
async function leftBehind(page: Page, wrong: string, right: string): Promise<string[]> {
    const isWrong = recognizer(textsIn(wrong));
    const isRight = recognizer(textsIn(right));
    const [texts, data] = [await pageTexts(page), await profileTexts(page)];
    expect(texts.length, "the page was read").toBeGreaterThan(20);
    return texts.filter(
        (text) => KEY.test(text) || (isWrong(text) && !isRight(text) && !data.has(text))
    );
}

async function chooseLanguage(page: Page, code: string): Promise<void> {
    await page.addInitScript((lang) => localStorage.setItem("gl-lang", lang), code);
}

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    permissions: ["geolocation"],
    geolocation: HERE,
    viewport: { width: 1440, height: 900 },
});

test.describe("interface anglaise, profil français", () => {
    const bench = surfaceBench();
    // The button is named by the interface, the layer by the profile.
    const layerName = String(bench.popupLayerButton).replace("Afficher la couche ", "");

    for (const surface of SURFACES.filter((s) => s.only !== "phone")) {
        test(`${surface.name} : aucun texte français de l'interface, aucune clé`, async ({
            page,
        }) => {
            await chooseLanguage(page, "en");
            await boot(page, bench);
            await surface.open(page, { ...bench, popupLayerButton: `Show layer ${layerName}` });
            await expect(page.locator("html")).toHaveAttribute("lang", "en");
            expect(await leftBehind(page, "fr", "en")).toEqual([]);
        });
    }
});

for (const lang of OTHERS) {
    test(`interface en « ${lang} », profil français : réglages, couches, filtre`, async ({
        page,
    }) => {
        await chooseLanguage(page, lang);
        await boot(page, surfaceBench());
        await openPane(page, "core.layers", "layers");
        await openPane(page, "filter.panel", "filters");
        await openSettings(page);
        expect(await leftBehind(page, "fr", lang)).toEqual([]);
    });
}

test("profil anglais : l'interface le suit, puis le choix de l'utilisateur l'emporte sans toucher aux données", async ({
    page,
}) => {
    const witness = await rewriteBundle(page, (bundle) => {
        (bundle.ui as { ui: Record<string, unknown> }).ui["language"] = "en";
    });
    await page.route("**/profiles/*/profile.json*", async (route) => {
        const profile = (await (await route.fetch()).json()) as object;
        await route.fulfill({ json: { ...profile, displayLabel: "Paris of the East" } });
    });
    // The header names it from the list of the profiles, which the build gathered.
    await page.route("**/profiles/geoleaf.config.json*", async (route) => {
        const config = (await (await route.fetch()).json()) as {
            data: { availableProfiles: { id: string; displayLabel: string }[] };
        };
        // The bench is in no list the build gathers: the entry is added, not renamed.
        config.data.availableProfiles.push({
            id: REFERENCE_PROFILE,
            displayLabel: "Paris of the East",
        });
        await route.fulfill({ json: config });
    });
    await boot(page, surfaceBench());
    expect(witness.served).toBeGreaterThan(0);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".gl-shell__title")).toContainText("Paris of the East");
    expect(await leftBehind(page, "fr", "en")).toEqual([]);

    const row = await setting(page, "language-switcher.choice");
    const reloaded = page.waitForEvent("load");
    await row.locator("select").selectOption("fr");
    await reloaded;
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.locator(".gl-shell__title")).toContainText("Paris of the East");
    await expect(page.locator('[data-gl-function="shell.settings"]')).toHaveAccessibleName(
        "Réglages"
    );
    expect(await leftBehind(page, "en", "fr")).toEqual([]);
});
