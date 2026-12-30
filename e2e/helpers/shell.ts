// The gestures of the interface: a function is found by its identifier (`data-gl-function`), in
// whichever tab, list or menu the profile placed it, and pressed as a user presses it.

import { expect, type Locator, type Page } from "@playwright/test";

/** The page's menu API, as far as these gestures read it. */
interface MenuPage {
    GeoLeaf: { UI: { getOpenPanel(): string | null; getOpenMapTool(): string | null } };
}

const byId = (id: string): string => `[data-gl-function="${id}"]`;

/** Presses the button of a function in the row that shows it, or in the « More » list of that row. */
async function pressInRow(page: Page, id: string): Promise<boolean> {
    const shown = page.locator(`button${byId(id)}:visible`).first();
    if ((await shown.count()) > 0) {
        await shown.click();
        return true;
    }
    // The row on screen first: on a phone, a function of the bottom pane is also in the hidden one.
    const strips = page.locator(".gl-shell__strip", { has: page.locator(byId(id)) });
    const onScreen = strips.locator("visible=true");
    const strip = (await onScreen.count()) > 0 ? onScreen.first() : strips.first();
    if ((await strip.count()) === 0) return false;
    // The functions of the bottom pane are on its band: folded with it, they come back with it.
    if (!(await strip.isVisible())) {
        const bottom = page.locator(byId("shell.bottom"));
        // On a phone there is no band: its functions are in the row of the first tab.
        if (!(await bottom.isVisible())) return false;
        await bottom.click();
        const isOn = '[aria-pressed="true"], [aria-selected="true"]';
        await expect(strip.locator(isOn).first()).toBeVisible({ timeout: 20_000 });
        if ((await strip.locator(byId(id)).and(strip.locator(isOn)).count()) > 0) return true;
        if (await shown.isVisible()) {
            await shown.click();
            return true;
        }
    }
    await strip.locator(byId("shell.more")).click();
    await page.locator(`.gl-shell__list ${byId(id)}`).click();
    return true;
}

/** Opens the settings, unless they are open. */
export async function openSettings(page: Page): Promise<Locator> {
    const button = page.locator(byId("shell.settings"));
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
    const list = page.locator(".gl-shell__header .gl-shell__list");
    await expect(list).toBeVisible();
    return list;
}

/** The row of a setting, the settings being open. */
export async function setting(page: Page, id: string): Promise<Locator> {
    const row = (await openSettings(page)).locator(byId(id));
    await expect(row, `the setting "${id}"`).toBeVisible();
    return row;
}

/** Shows a tab of the menu by its identifier, in the row or in its « More » list. */
export async function pickTab(page: Page, id: string): Promise<void> {
    const tab = page.locator(`[data-gl-tab="${id}"]`).first();
    if ((await tab.getAttribute("aria-selected")) === "true") return;
    if (await tab.isVisible()) return tab.click();
    const strip = page.locator(".gl-shell__strip", { has: tab });
    await strip.locator(byId("shell.more")).click();
    await strip.locator(`.gl-shell__list ${byId(id)}`).click();
}

/** The identifiers of the tabs, those of « More » included. */
const tabIds = (page: Page): Promise<string[]> =>
    page
        .locator("[data-gl-tab]")
        .evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset["glTab"] ?? ""));

/** Shows the tab that holds a function, without pressing it. */
export async function showTabOf(page: Page, id: string): Promise<void> {
    const button = page.locator(`.gl-shell__ribbon ${byId(id)}`);
    if ((await button.count()) > 0) return;
    for (const tab of await tabIds(page)) {
        await pickTab(page, tab);
        if ((await button.count()) > 0) return;
    }
    throw new Error(`the function "${id}" is in no tab`);
}

/**
 * Presses a function of the menu: in the open tab, then in each other one, then in the settings.
 *
 * @param id - Its identifier in the menu file, `core.layers` for instance.
 * @param isOn - Whether it already runs: a tab whose first function is a tool starts it when it
 *   opens, and a press would then stop it.
 */
export async function pressFunction(
    page: Page,
    id: string,
    isOn: () => Promise<boolean> = () => Promise.resolve(false)
): Promise<void> {
    await expect(page.locator(".gl-shell")).toBeVisible({ timeout: 20_000 });
    if (await pressInRow(page, id)) return;
    for (const tab of await tabIds(page)) {
        await pickTab(page, tab);
        if (await isOn()) return;
        if (await pressInRow(page, id)) return;
    }
    const inSettings = (await openSettings(page)).locator(byId(id));
    expect(await inSettings.count(), `the function "${id}" is in no tab nor setting`).toBe(1);
    await inSettings.click();
}

/** Opens the panel of a function, unless it is open. */
export async function openPane(page: Page, id: string, paneId = id): Promise<void> {
    const open = (): Promise<string | null> =>
        page.evaluate(() => (window as unknown as MenuPage).GeoLeaf.UI.getOpenPanel());
    if ((await open()) !== paneId) await pressFunction(page, id);
    await expect.poll(open, { timeout: 20_000 }).toBe(paneId);
}

/** Starts a tool of the map, unless it runs. */
export async function startTool(page: Page, id: string): Promise<Locator> {
    const running = (): Promise<string | null> =>
        page.evaluate(() => (window as unknown as MenuPage).GeoLeaf.UI.getOpenMapTool());
    const isOn = async (): Promise<boolean> => (await running()) === id;
    if (!(await isOn())) await pressFunction(page, id, isOn);
    await expect.poll(running, { timeout: 20_000 }).toBe(id);
    return toolOptions(page);
}

/** The options of the running tool. */
export const toolOptions = (page: Page): Locator => page.locator(".gl-shell__options");

/** Shows a map of the profile, chosen under the title. */
export async function pickTheme(page: Page, themeId: string): Promise<void> {
    await page.locator(byId("shell.title")).click();
    await page.locator(`[data-gl-theme="${themeId}"]`).click();
}

/** Closes the pane that is open, with its own button. */
export async function closePane(page: Page): Promise<void> {
    await page
        .locator(`${byId("shell.close")}:visible`)
        .first()
        .click();
}
