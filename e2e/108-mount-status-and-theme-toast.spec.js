// @ts-check
/**
 * 108 — A REFUSED CONFIGURATION SAYS ITS STATUS, AND THE THEME NOTICE CAN BE SWITCHED OFF
 *
 * ## The defects
 *
 * 1. A configuration answered `403` rejected `mount().ready` with a message — in French — and
 *    nothing a host could branch on: « access denied » and « server down » read the same.
 * 2. The « theme applied » notice was shown at every boot and at every theme change, and no
 *    setting kept it quiet: switching the renderer off loses the errors with it.
 *
 * ## What the spec demands
 *
 * `ready` rejects with `reason: "config"` and `status: 403`, its message in English. With
 * `modules.toast-renderer.showThemeApplied: false` in the served profile (rewrites counted), no
 * theme notice reaches the page — while an error still does. The control arm, without the
 * setting, sees the notice: without it, a page that shows no toast at all would pass.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { MAP_ID, bootPage, installSignals } from "./helpers/mount.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/**
 * Boots with the profile's bundle rewritten by `retouch`, and records the text of every toast.
 *
 * @param {import("@playwright/test").Page} page
 * @param {import("@playwright/test").BrowserContext} context
 * @param {(modules: Record<string, any>) => void} retouch
 * @returns {Promise<{ routed: () => number }>}
 */
async function bootRecordingToasts(page, context, retouch) {
    let routed = 0;
    await context.route("**/profiles/tourism/profile-bundle.json**", async (route) => {
        const bundle = await (await route.fetch()).json();
        bundle.modules = bundle.modules ?? {};
        retouch(bundle.modules);
        routed++;
        await route.fulfill({ json: bundle });
    });
    await page.addInitScript(() => {
        const w = /** @type {any} */ (window);
        w.__toasts = [];
        w.__themesApplied = [];
        document.addEventListener("geoleaf:theme:applied", (e) => {
            w.__themesApplied.push(/** @type {CustomEvent} */ (e).detail ?? null);
        });
        const seen = new Set();
        new MutationObserver(() => {
            for (const el of document.querySelectorAll(".gl-toast")) {
                if (seen.has(el)) continue;
                seen.add(el);
                w.__toasts.push(el.textContent ?? "");
            }
        }).observe(document, { childList: true, subtree: true });
    });
    await installSignals(page);
    await bootPage(page);
    // The subject is what FOLLOWS the event: it must have been emitted, with its detail, before
    // an absence means anything.
    await expect
        .poll(
            () =>
                page.evaluate(
                    () =>
                        /** @type {any} */ (window).__themesApplied.filter(
                            (/** @type {unknown} */ d) => d !== null
                        ).length
                ),
            { timeout: 30_000, message: "le thème n'a jamais été annoncé appliqué" }
        )
        .toBeGreaterThan(0);
    return { routed: () => routed };
}

/** The label of the notice, as the running application words it for the theme it applied. */
function themeNotice(page) {
    return page.evaluate(() => {
        const w = /** @type {any} */ (window);
        const d = w.__themesApplied.find((/** @type {any} */ x) => x !== null);
        return w.GeoLeaf.I18n.getLabel(
            "toast.theme.applied",
            String(d.themeName),
            String(d.layerCount)
        );
    });
}

/** Every toast seen so far whose text carries `text`. */
function toastsWith(page, text) {
    return page.evaluate(
        (t) =>
            /** @type {any} */ (window).__toasts.filter((/** @type {string} */ s) => s.includes(t)),
        text
    );
}

test("témoin : sans le réglage, la notification de thème s'affiche", async ({ page, context }) => {
    const { routed } = await bootRecordingToasts(page, context, () => {});
    expect(routed()).toBeGreaterThan(0);
    const notice = await themeNotice(page);
    await expect.poll(() => toastsWith(page, notice), { timeout: 10_000 }).not.toEqual([]);
});

test("showThemeApplied: false — aucune notification de thème, une erreur s'affiche encore", async ({
    page,
    context,
}) => {
    const { routed } = await bootRecordingToasts(page, context, (modules) => {
        modules["toast-renderer"] = { ...modules["toast-renderer"], showThemeApplied: false };
    });
    expect(routed(), "la retouche du profil n'a pas mordu").toBeGreaterThan(0);
    const notice = await themeNotice(page);
    // The error is the witness that the renderer is alive, and it comes AFTER the notice would
    // have: an empty list read before it would prove nothing.
    await page.evaluate(() =>
        /** @type {any} */ (window).GeoLeaf.Notifications.error("Sonde d'erreur 108")
    );
    await expect
        .poll(() => toastsWith(page, "Sonde d'erreur 108"), { timeout: 10_000 })
        .not.toEqual([]);
    expect(await toastsWith(page, notice)).toEqual([]);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
});

test("une configuration en 403 : ready rejette avec reason config et status 403, en anglais", async ({
    page,
}) => {
    await installSignals(page);
    await bootPage(page);
    let refused = 0;
    await page.route("**/profiles/geoleaf.config.json**", (route) => {
        refused++;
        return route.fulfill({ status: 403, contentType: "application/json", body: "{}" });
    });
    const outcome = await page.evaluate(async (id) => {
        const handle = /** @type {any} */ (window).GeoLeaf.mount(id);
        const settled = await Promise.race([
            handle.ready.then(
                () => ({ settled: "ready" }),
                (/** @type {any} */ e) => ({
                    settled: "rejected",
                    name: e.name,
                    reason: e.reason,
                    status: e.status,
                    message: e.message,
                })
            ),
            new Promise((resolve) => setTimeout(() => resolve({ settled: "never" }), 30_000)),
        ]);
        return settled;
    }, MAP_ID);
    expect(refused, "la configuration n'a pas été redemandée").toBeGreaterThan(0);
    expect(outcome).toMatchObject({
        settled: "rejected",
        name: "GeoLeafMountError",
        reason: "config",
        status: 403,
    });
    expect(outcome.message).toContain("HTTP 403 for ");
});
