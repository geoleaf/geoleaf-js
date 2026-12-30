// E2E — `profile-switcher` capability.
//
// What this spec brings, and that no unit test can give:
//
//   • The selector is really drawn in the REAL header, built by the real
//     boot — not in a hand-rebuilt test DOM. The only place where the menu of
//     the profile, the function the capability declares and the interface meet.
//   • `data.availableProfiles` is really HARVESTED by `build-deploy.cjs` and
//     read at runtime. A unit test stubs that list; here it comes from the
//     deploy, so a harvest defect shows.
//   • The switch really reloads onto the right profile (sessionStorage +
//     reload + SW purge), a chain happy-dom cannot execute.
//
// ⚠️ The capability is opt-in: it is only visible because
// `profiles/geoleaf.config.json` sets `modules.profile-switcher.enabled: true`.
// If this spec turns red after a config change, check that flag first — not
// the code.
//
// ═══ MEASURED PRECONDITION — 2026-08-10 ═══
//
// 🛑 This file was 4/4 RED on 2026-08-10, and it was describing the CONFORMING
// PRODUCT. The client profile left the repo (`f218691e`): the harvest went from
// 2 profiles to 1, and PS-04 says that with a single profile the selector
// **does not render** — a one-option list announces a choice that does not
// exist. The four assertions below all assume a choice exists.
//
// ⚠️ NONE of these assertions was relaxed, and that is the point. Turning
// `>= 2` into `>= 1` would have made this spec unable to see what it exists
// for. It thus keeps its full requirement, and it is its PRECONDITION that
// became explicit: it is **measured on the variant actually served**, at every
// run, and the file **re-arms itself** the day a second profile ships. Nothing
// to uncomment, nothing to remember.
//
// 🛑 And this spec is NO LONGER the harvest's only oracle: it never was on a
// default path (`ci-local.cjs` reserves E2E for `--e2e`, `ci.yml` reserves it
// for `workflow_dispatch`), which is the harvest guard's real subject. The eye
// that stays LIT permanently is a unit one —
// `packages/core/__tests__/capabilities/profile-switcher/
// profile-harvest.guard.test.ts` (PH-01…PH-04) — and it reddens on any SILENT
// degradation of the harvest. Neutralising this file without it would have
// closed the red AND the eye.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import type { EarlyCoreMapApi, EarlyWin } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    otherDeliverableProfile,
    rewriteBundle,
} from "./helpers/reference-profile.js";
import { deliverableProfiles } from "./helpers/profiles.js";
import { setting } from "./helpers/shell.js";

// The selector lists the profiles the build harvested. The bench the suite boots is NOT one: it
// is compiled beside the variants. The test that judges the active entry boots a listed profile.
test.use({
    baseURL: baseURL("core"),
    serviceWorkers: "block",
    viewport: { width: 1600, height: 900 },
});

const SWITCHER = '[data-gl-function="profile-switcher.choice"]';
const THEMES = '[data-gl-function="shell.title"]';

/** The button of the header, and the list it opens. */
const switcher = (page: Page) => page.locator(`.gl-shell__header button${SWITCHER}`);
const profileRows = (page: Page) => page.locator(".gl-shell__title [data-gl-value]");

/** Opens the list of the profiles from the header. */
async function openProfileList(page: Page): Promise<void> {
    await switcher(page).click();
    await expect(profileRows(page).first()).toBeVisible();
}

/** The profile the switch goes to: a deliverable one that is not the profile booted. */
const OTHER_PROFILE = otherDeliverableProfile();

/** An entry of the harvested list, as the capability hands it out. */
interface ListedProfile {
    id: string;
    displayLabel: string;
}

/** What this spec reads on the page — every member optional: it is read around the boot. */
type Api = EarlyCoreMapApi & {
    ProfileSwitcher?: { list?: () => ListedProfile[] };
    Config?: { getActiveProfileId?: () => string | null };
};

/** Waits for full boot (native map loaded) then the deferred capabilities. */
async function bootReady(page: Page): Promise<void> {
    await page.waitForFunction(
        () => {
            const n = (window as EarlyWin<Api>).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            return !!(n && typeof n.loaded === "function" && n.loaded());
        },
        null,
        { timeout: 25000 }
    );
    await page.waitForTimeout(1200);
}

// ─────────────────────────────────────────────────────────────────────────────
// Precondition — measured on the SERVED VARIANT, never deduced from sources.
//
// The pattern of `30-sync-cycle.spec.ts`: a `beforeAll` that measures, a named
// motive, a WITNESS outside the `describe` so a fully-skipped file does not
// read as a fully-green one. Here the measurement bears on the root config's
// `data.availableProfiles` as SERVED — the only thing the page has,
// `build-deploy.cjs` being the only one able to enumerate `profiles/` (a
// browser does not list a server directory).
// ─────────────────────────────────────────────────────────────────────────────

/** Number of profiles harvested in the served variant, or `null` if the measurement failed. */
let harvested: number | null = null;
/** Skip motive, named and dated. `null` ⇒ the file plays. */
let skipReason: string | null = null;

test.beforeAll(async ({ request }) => {
    try {
        const r = await request.get(`${baseURL("core")}/profiles/geoleaf.config.json`, {
            timeout: 8000,
        });
        if (!r.ok()) {
            skipReason = `config racine de la variante servie : HTTP ${r.status()} — déployé absent ou vhost non servi`;
            return;
        }
        const config = (await r.json()) as { data?: { availableProfiles?: unknown } } | null;
        const list = config?.data?.availableProfiles;
        harvested = Array.isArray(list) ? list.length : null;
    } catch (e) {
        skipReason = `config racine de la variante servie illisible (${String(e).slice(0, 80)})`;
        return;
    }

    if (harvested === null) {
        skipReason =
            "`data.availableProfiles` absente ou non-tableau dans la variante servie — le " +
            "déployé n'est pas passé par `build-deploy.cjs`, ou sa récolte a été écrasée";
        return;
    }
    if (harvested < 2) {
        // ⚠️ MOTIVATED AND DATED SKIP.
        // WHY: the served variant harvests only one profile, and PS-04 (sheet
        // `docs/specs/capacites/profile-switcher.md`) prescribes that below two
        // profiles the selector does NOT render. The 4 tests would then
        // describe a conforming product as a defect. WHEN it re-arms: by
        // itself, at the first run where the served variant harvests ≥ 2
        // profiles — the condition is re-measured at every execution, there is
        // no flag to reset. Shipping that second profile is a product decision
        // that belongs to Mattieu, not to this file.
        skipReason =
            `la variante servie ne récolte que ${harvested} profil : PS-04 prescrit qu'en ` +
            "dessous de 2 le sélecteur ne se rende pas, donc ces 4 tests décriraient le produit " +
            "conforme comme un défaut. Réarmé AUTOMATIQUEMENT dès qu'un second profil est livré " +
            "(condition re-mesurée à chaque run). La dégradation SILENCIEUSE de la récolte reste " +
            "vue, elle, par `profile-harvest.guard.test.ts` — chemin par défaut, PH-01…PH-04";
    }
});

test("TÉMOIN — si ce fichier se saute, le motif est NOMMÉ et la récolte n'est pas à zéro", async () => {
    // ⚠️ OUTSIDE the `describe`, hence out of reach of its `beforeEach`: the
    // only test that must run even when the precondition does not hold. Without
    // it, this file would pass for green in a quickly-read report while having
    // played nothing — exactly what the annotation requirement blames silence
    // for.
    if (skipReason) {
        test.info().annotations.push({ type: "skip-reason", description: skipReason });
        expect(skipReason.length, "un saut doit porter un motif lisible").toBeGreaterThan(20);
    }
    // An EMPTY harvest is never an acceptable state, skipped or not:
    // `build-deploy.cjs` already exits via `log.err` on it. The skip covers
    // "1 profile", not "none".
    expect(
        harvested,
        "la variante servie ne récolte AUCUN profil — ce n'est pas la dégradation prévue par " +
            "PS-04, c'est une récolte cassée (voir `profile-harvest.guard.test.ts`)"
    ).not.toBe(0);
});

test.describe("profile-switcher — sélecteur de profil", () => {
    test.beforeEach(() => {
        test.skip(skipReason !== null, skipReason ?? "");
    });

    test("la liste des profils est récoltée au build et lisible au runtime", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);

        const profiles = await page.evaluate(
            () => (window as EarlyWin<Api>).GeoLeaf?.ProfileSwitcher?.list?.() ?? []
        );

        // The harvest runs on the profile folders actually shipped: at least
        // the two needed for the selector to make sense.
        expect(profiles.length).toBeGreaterThanOrEqual(2);
        expect(profiles.every((p) => typeof p.id === "string" && p.id.length > 0)).toBe(true);
        expect(profiles.every((p) => typeof p.displayLabel === "string")).toBe(true);
        expect(profiles.map((p) => p.id).sort()).toEqual(deliverableProfiles());
        // The bench stays on the workstation: no list of a variant may offer it.
        expect(profiles.map((p) => p.id)).not.toContain(REFERENCE_PROFILE);
    });

    test("le sélecteur est dans le bandeau, et offre chaque profil récolté", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);

        const listed = await page.evaluate(() =>
            ((window as EarlyWin<Api>).GeoLeaf?.ProfileSwitcher?.list?.() ?? []).map((p) => p.id)
        );
        await expect(switcher(page)).toHaveAccessibleName(/\S/);
        await openProfileList(page);
        const offered = await profileRows(page).evaluateAll((rows) =>
            rows.map((row) => (row as HTMLElement).dataset["glValue"])
        );
        expect(offered).toEqual(listed);
    });

    test.describe("démarré sur un profil listé", () => {
        test.use({ benchProfile: OTHER_PROFILE });

        test("il reflète le profil actif et n'est jamais dupliqué", async ({ page }) => {
            await page.goto("/");
            await bootReady(page);

            const active = await page.evaluate(() =>
                (window as EarlyWin<Api>).GeoLeaf?.Config?.getActiveProfileId?.()
            );
            await openProfileList(page);
            await expect(
                profileRows(page).and(page.locator('[aria-current="true"]'))
            ).toHaveAttribute("data-gl-value", String(active));
            await page.keyboard.press("Escape");
            await page.locator('[data-gl-function="shell.settings"]').click();
            await expect(page.locator(SWITCHER)).toHaveCount(1);
        });
    });

    for (const [name, width] of [
        ["ordinateur", 1440],
        ["petit ordinateur", 1100],
        ["tablette", 1099],
        ["tablette debout", 768],
    ] as const) {
        test(`${name} : logo, profil, thème, dans cet ordre et sans recouvrement`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 1000 });
            await page.goto("/");
            await bootReady(page);
            const boxes = await Promise.all(
                [page.locator(".gl-shell__logo"), switcher(page), page.locator(THEMES)].map(
                    (part) => part.boundingBox()
                )
            );
            const [logo, profile, theme] = boxes;
            if (!logo || !profile || !theme) throw new Error("une des trois parties manque");
            expect(profile.x).toBeGreaterThanOrEqual(logo.x + logo.width);
            expect(theme.x).toBeGreaterThanOrEqual(profile.x + profile.width);
            // The tabs: beside the theme on a computer, at the foot of the screen on a tablet.
            const tabs = await page.locator(".gl-shell__nav").boundingBox();
            if (!tabs) throw new Error("les onglets manquent");
            if (width >= 1100) expect(tabs.x).toBeGreaterThanOrEqual(theme.x + theme.width);
            else expect(Math.round(tabs.y + tabs.height)).toBe(1000);
            const isCut = await switcher(page)
                .locator(".gl-shell__name")
                .evaluate((name) => name.scrollWidth > name.clientWidth + 1);
            expect(isCut, "le nom du profil est coupé").toBe(false);
        });
    }

    test("téléphone : le profil se choisit dans les réglages", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto("/");
        await bootReady(page);
        await expect(switcher(page)).toHaveCount(0);
        const row = await setting(page, "profile-switcher.choice");
        await expect(row.locator("select")).toBeVisible();
    });

    test("un seul profil et un seul thème : rien à côté du logo", async ({ page, context }) => {
        const only = await rewriteBundle(context, (bundle) => {
            const [first] = bundle.themes.themes;
            if (first) bundle.themes.themes = [first];
            if (first) bundle.themes.defaultTheme = first.id;
        });
        await context.route("**/profiles/geoleaf.config.json*", async (route) => {
            const config = (await (await route.fetch()).json()) as {
                data: { availableProfiles: ListedProfile[] };
            };
            config.data.availableProfiles = config.data.availableProfiles.slice(0, 1);
            await route.fulfill({ json: config });
        });
        await page.goto("/");
        await bootReady(page);
        expect(only.served).toBeGreaterThan(0);
        await expect(page.locator(".gl-shell__title button:visible")).toHaveCount(0);
        await expect(page.locator(".gl-shell__title")).toHaveText("");
    });

    test("changer de profil recharge sur le profil choisi", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);

        // The other profile comes from the disk; the page says whether it is offered, and that it
        // is not the one already active.
        const target = await page.evaluate((other) => {
            const gl = (window as EarlyWin<Api>).GeoLeaf;
            const active = gl?.Config?.getActiveProfileId?.();
            const list = gl?.ProfileSwitcher?.list?.() ?? [];
            return list.map((p) => p.id).find((id) => id === other && id !== active) ?? null;
        }, OTHER_PROFILE);
        expect(target, "il faut au moins 2 profils livrés pour ce scénario").not.toBeNull();

        // The real journey: open the list, THEN choose. The choice commits the switch.
        await openProfileList(page);
        await page.locator(`.gl-shell__title [data-gl-value="${target}"]`).click();

        // The switch navigates: wait for the new boot, then check the active profile.
        await page.waitForURL(new RegExp(`profile=${target}`), { timeout: 25000 });
        await bootReady(page);

        const nowActive = await page.evaluate(() =>
            (window as EarlyWin<Api>).GeoLeaf?.Config?.getActiveProfileId?.()
        );
        expect(nowActive).toBe(target);
    });
});
