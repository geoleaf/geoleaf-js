// The profile's menu file, against the shipped bundle in a real Chromium: a right menu says
// nothing, a wrong one is named in the console, and the map starts by itself either way.
//
// « By itself » is the point. A declared resource that is missing holds the reveal on a screen
// and waits for « Continue »: right for a layer, wrong for the menu, which has a default.
//
// The menu is not drawn yet: what this spec reads is the console and the revealed map.

import type { Page } from "@playwright/test";

import { captureConsole, armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { baseURL } from "./helpers/base-url.js";
import { profilePath, rewriteBundle } from "./helpers/reference-profile.js";
import { test, expect } from "./helpers/test.js";

// The worker would answer for the bundle in place of the route.
test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const LAYERS = { function: "core.layers" };

/** What the console says of an active function the menu leaves out: right, and not at stake here. */
const LEFT_OUT = /is active and the menu gives it no place|more fault\(s\)/;

/**
 * Starts the profile as if it declared a menu file holding `menu` — `undefined` for a file the
 * bundle does not carry. Gives what the console says of it.
 */
async function start(page: Page, menu: unknown): Promise<string[]> {
    const { all, errors } = captureConsole(page);
    const witness = await rewriteBundle(page, (bundle) => {
        if (menu === undefined) delete bundle["menu"];
        else bundle["menu"] = menu;
    });
    await page.route(`**${profilePath()}/profile.json**`, async (route) => {
        const profile = (await (await route.fetch()).json()) as { Files: Record<string, unknown> };
        profile.Files["menuFile"] = "config/core/menu.json";
        await route.fulfill({ json: profile });
    });
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 10_000 });
    await expect(page.locator(".maplibregl-canvas")).toBeVisible();
    // The instrument: the page did receive the rewritten bundle.
    expect(witness.served).toBeGreaterThan(0);
    expect(errors.filter((line) => !/Failed to load resource/.test(line))).toEqual([]);
    return all.filter((line) => /\[Menu\]|Files\.menuFile/.test(line));
}

test.describe("fichier de menu", () => {
    test("un menu juste ne laisse dire que les fonctions sans place", async ({ page }) => {
        const tab = { id: "carte", label: "Carte", icon: "map", items: [LAYERS] };
        const said = await start(page, { defaultTab: "carte", tabs: [tab] });
        expect(said.filter((line) => !LEFT_OUT.test(line))).toEqual([]);
        // On by default in the core and in no tab here; `core.layers` has its place.
        expect(said.join("\n")).toContain('"legend.panel" is active');
        expect(said.join("\n")).not.toContain('"core.layers"');
    });

    test("un menu faux est nommé, onglet et fonction, et la carte démarre", async ({ page }) => {
        const said = await start(page, {
            tabs: [
                { id: "carte", items: [LAYERS, LAYERS] },
                { id: "suite", label: "<img src=x onerror=alert(1)>", icon: "<svg/>" },
            ],
        });
        expect(said.filter((line) => !LEFT_OUT.test(line))).toHaveLength(3);
        expect(said[0]).toContain('Tab "carte": it has no name');
        expect(said[1]).toMatch(/Tab "carte".*"core\.layers"/);
        expect(said[2]).toMatch(/Tab "suite".*icon/);
    });

    test("un menu hostile ne noie pas la console et ne retient pas la carte", async ({ page }) => {
        const items = Array.from({ length: 50_000 }, () => LAYERS);
        const said = await start(page, { tabs: [{ id: "a", label: "A", items }], bottom: "x" });
        expect(said).toHaveLength(21);
        expect(said.at(-1)).toMatch(/49\d{3} more|50\d{3} more/);
    });

    test("un menu déclaré mais absent ne retient pas la carte", async ({ page }) => {
        const said = await start(page, undefined);
        expect(said).toHaveLength(1);
        expect(said[0]).toContain("Files.menuFile");
    });
});

test("les fonctions déclarées par l'application complète passent sans une remarque, celle d'un module faux est nommée", async ({
    page,
}) => {
    const { all } = captureConsole(page);
    await armAppReadyWitness(page);
    // A host module registered before the boot, as an integrator's own script does.
    await page.route("**/init.js*", async (route) => {
        const response = await route.fetch();
        const wrong = '{ id: "acme", ui: { functions: [{ id: "Wrong" }] } }';
        const body = (await response.text()).replace(
            /^.*registerLazy\("table"/m,
            (line) => `gl.registry.register(${wrong});\n${line}`
        );
        await route.fulfill({ response, body });
    });
    await page.goto(`${baseURL("full")}/`);
    await waitAppReadyWitness(page);
    // The profile also names the studio and the account, which this application does not deliver.
    const said = all
        .filter((line) => line.includes("[Menu]"))
        .filter((line) => !/"(studio\.panel|connector\.account)"/.test(line));
    expect(said).toEqual([expect.stringContaining('Module "acme": "Wrong" is not a function')]);
});

test("les fonctions des greffons différés sont connues, et aucun greffon n'est chargé pour elles", async ({
    page,
}) => {
    const { all } = captureConsole(page);
    const asked: string[] = [];
    page.on("request", (request) => asked.push(new URL(request.url()).pathname));
    await armAppReadyWitness(page);
    const items = [LAYERS, { function: "print.panel" }, { function: "ghost.panel" }];
    const witness = await rewriteBundle(page, (bundle) => {
        bundle["menu"] = { tabs: [{ id: "a", label: "A", items }] };
    });
    await page.route(`**${profilePath()}/profile.json**`, async (route) => {
        const profile = (await (await route.fetch()).json()) as { Files: Record<string, unknown> };
        profile.Files["menuFile"] = "config/core/menu.json";
        await route.fulfill({ json: profile });
    });
    await page.goto(`${baseURL("full")}/`);
    await waitAppReadyWitness(page);
    expect(witness.served).toBeGreaterThan(0);
    const said = all.filter((line) => line.includes("[Menu]")).join("\n");
    // Known although not loaded: `print` has its place, `measure` is named for having none.
    expect(said).toContain('offers the function "ghost.panel"');
    expect(said).not.toContain("print.panel");
    expect(said).toContain('"measure.tool" is active');
    expect(asked.filter((path) => /geoleaf-(print|measure)\.plugin/.test(path))).toEqual([]);
});
