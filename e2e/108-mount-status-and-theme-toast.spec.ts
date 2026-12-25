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
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { MAP_ID, bootPage, installSignals } from "./helpers/mount.js";
import type { Win } from "./helpers/page-api.js";
import { rewriteBundle } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** The detail of `geoleaf:theme:applied`, as far as this spec reads it. */
interface ThemeApplied {
    themeName: unknown;
    layerCount: unknown;
}

/** What a rejected `ready` carries. */
interface MountFailure {
    name: string;
    reason: string;
    status: number;
    message: string;
}

/** How the race on `ready` ended. */
interface Outcome extends Partial<MountFailure> {
    settled: "ready" | "rejected" | "never";
}

/** What this spec calls on the page. */
interface Api {
    I18n: { getLabel(key: string, ...values: string[]): string };
    Notifications: { error(message: string): unknown };
    mount(id: string): { ready: Promise<unknown> };
}

/** `window`, with what the init script of this spec records on it. */
type RecordingWin = Win<Api> & { __toasts: string[]; __themesApplied: (ThemeApplied | null)[] };

/**
 * Boots with the profile's bundle rewritten by `retouch`, and records the text of every toast.
 *
 * @param retouch Mutates the bundle's `modules` in place.
 */
async function bootRecordingToasts(
    page: Page,
    context: BrowserContext,
    retouch: (modules: Record<string, Record<string, unknown>>) => void
): Promise<{ routed: () => number }> {
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.modules = bundle.modules ?? {};
        retouch(bundle.modules);
    });
    await page.addInitScript(() => {
        const w = window as RecordingWin;
        w.__toasts = [];
        w.__themesApplied = [];
        document.addEventListener("geoleaf:theme:applied", (e) => {
            w.__themesApplied.push((e as CustomEvent<ThemeApplied | undefined>).detail ?? null);
        });
        const seen = new Set<Element>();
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
                    () => (window as RecordingWin).__themesApplied.filter((d) => d !== null).length
                ),
            { timeout: 30_000, message: "le thème n'a jamais été annoncé appliqué" }
        )
        .toBeGreaterThan(0);
    return { routed: () => witness.served };
}

/** The label of the notice, as the running application words it for the theme it applied. */
function themeNotice(page: Page): Promise<string> {
    return page.evaluate(() => {
        const w = window as RecordingWin;
        const d = w.__themesApplied.find((x) => x !== null);
        return w.GeoLeaf.I18n.getLabel(
            "toast.theme.applied",
            String(d?.themeName),
            String(d?.layerCount)
        );
    });
}

/** Every toast seen so far whose text carries `text`. */
function toastsWith(page: Page, text: string): Promise<string[]> {
    return page.evaluate(
        (t) => (window as RecordingWin).__toasts.filter((s) => s.includes(t)),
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
        (window as Win<Api>).GeoLeaf.Notifications.error("Sonde d'erreur 108")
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
    const outcome = await page.evaluate(async (id): Promise<Outcome> => {
        const handle = (window as Win<Api>).GeoLeaf.mount(id);
        const settled = await Promise.race([
            handle.ready.then(
                (): Outcome => ({ settled: "ready" }),
                (e: MountFailure): Outcome => ({
                    settled: "rejected",
                    name: e.name,
                    reason: e.reason,
                    status: e.status,
                    message: e.message,
                })
            ),
            new Promise<Outcome>((resolve) =>
                setTimeout(() => resolve({ settled: "never" }), 30_000)
            ),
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
