// E2E feature-info — CORE CAPABILITY
// (`packages/core/src/capabilities/feature-info/`) on deploy-coverage
// (port 8769).
//
// ⚠️ feature-info is NOT a plugin. No `@geoleaf-plugins/feature-info` package
// exists: it is an in-core capability, installed by
// `capabilities/feature-info/install.ts` and mounted on `GeoLeaf.FeatureInfo`
// by its `registerGlobals` (install.ts). An earlier header of this file
// announced a plugin — that was wrong, fixed here.
//
// End-to-end guard of the three GeoJSON attribute surfaces: tooltip (hover),
// popup (click) and side-panel ("Voir plus"), driven by the kernel seam
// `geoleaf:feature:hover` / `geoleaf:feature:click`
// (capabilities/feature-info/lifecycle.ts).
//
// Selectors actually emitted by the code (verified by inspection):
//   - tooltip   → `.gl-fi-tooltip`      (surfaces/tooltip.ts)
//   - popup     → `.gl-fi-popup-ml`     (MapLibre envelope, surfaces/popup.ts)
//                 containing `.gl-poi-popup` (content root, render/popup-content.ts)
//   - close     → Escape key            (surfaces/popup.ts)
// The popup is built with `closeButton: false` by default (popup.ts, setting
// `modules.feature-info.popup.closeButton`): there is NO close button unless a
// profile asks for one. The `.gl-fi-popup` and `.gl-fi-close` classes this spec
// used to target are emitted NOWHERE (grep = 0) — those three tests could not
// pass.
//
// Target: deploy-coverage (port 8769), on the reference profile
// (`helpers/reference-profile.ts`).
// `npm run build:deploy-coverage` must have run before this spec.
//
// `serviceWorkers: 'block'`: keeps the PWA SW from mediating the load.
//
// Browser run: `E2E_TARGET=nginx` targets the persistent vhosts and launches
// NO server (e2e/helpers/base-url.ts); the `ports` default stays the
// reference target, the CI one.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { registerCoverageCollection } from "./helpers/coverage.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";
import type { EarlyWin, Win } from "./helpers/page-api.js";
import {
    layerFeatures,
    layerWith,
    positionInExtent,
    titleOf,
    titleProperty,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("coverage"), serviceWorkers: "block" });

// This spec already TARGETED the instrumented variant without ever yielding
// its coverage: the bundle was measured, the data thrown away at page close.
// The wiring below pours it in. ⚠️ It only has value since the istanbul
// `include` covers `src/capabilities/**`: before that, the code exercised
// here was OUTSIDE the denominator, and three more dumps would have moved
// nothing.
registerCoverageCollection(test, "feature-info");

// ⚠️ The three render tests below target a layer REALLY deployed and REALLY
// declared: an unknown layer paints nothing (the implicit fallback that
// painted a whole property bag was removed on 2026-08-02), so they prove the
// full declaration → resolution → render chain.
// ⚠️ The layer must be LOADED at boot, not merely declared: smart loading
// only mounts the default theme's layers, and a declared-but-unmounted layer
// renders `unknown-layer` — hence nothing. The one asked for here is shown by
// the theme the profile starts on, and declares its title field on ALL THREE
// surfaces.
const SURFACES = ["tooltip", "popup", "sidepanel"];
const SHOWN = layerWith(
    {
        atBoot: true,
        localFile: true,
        titled: true,
        where: (layer) =>
            (layer.attributes?.fields ?? []).some(
                (f) =>
                    f.field === layer.attributes?.titleField &&
                    SURFACES.every((surface) => f.display?.surfaces?.includes(surface))
            ),
    },
    "une couche montrée au démarrage dont le titre est déclaré sur les trois surfaces"
);
const LAYER = SHOWN.id;
const FIELD = titleProperty(SHOWN);
const [FIRST] = layerFeatures(SHOWN);
if (!FIRST) throw new Error("the layer's data file carries no feature");
const FIELD_VALUE = titleOf(SHOWN, FIRST);

/** Three places inside the profile's extent — where the synthetic events say they happened. */
const HOVERED = positionInExtent(0.5, 0.6);
const CLICKED = positionInExtent(0.45, 0.5);
const DISMISSED = positionInExtent(0.55, 0.45);

/** A text field or an action of a popup layout. */
interface LayoutField {
    field: string;
    type: "text" | "action";
    actionId?: string;
    label?: string;
    variant?: "primary" | "secondary" | "danger";
}

/** The detail the kernel seam carries, as this spec builds it. */
interface SeamDetail {
    layerId: string;
    featureId: string;
    properties: Record<string, unknown>;
    geometry?: null;
    lngLat: { lat: number; lng: number };
    point: { x: number; y: number };
    zIndex?: number;
    phase?: "move";
}

/** The member of the capability's facade this spec calls. */
interface Api {
    FeatureInfo: {
        openPopup(detail: SeamDetail, layout: { layerId: string; fields: LayoutField[] }): void;
    };
}

/**
 * Dispatches a kernel-seam `CustomEvent` until `selector` shows up in the DOM.
 *
 * The seam is EDGE-triggered, and its listeners are attached by
 * `FeatureInfoLifecycle.init()` — called from `FeatureInfoModule.init()`, which the
 * registry runs in the CAPABILITY pass: `app/boot-install.ts` registers the 6
 * kernel modules first, `app/boot-core.ts` registers the capability ones after
 * them, and `ModuleRegistry.init()` awaits each in that topological order. So the
 * listeners are wired strictly AFTER `UIModule` revealed the map and fired
 * `geoleaf:app:ready`. A single dispatch fired as soon as `.maplibregl-canvas` exists
 * races that wiring and is silently dropped — which is precisely what these tests were
 * doing (the surfaces are created lazily on first event, hence "element(s) not found",
 * not "hidden").
 *
 * Re-dispatching on a bounded poll removes the race WITHOUT touching any assertion:
 * the surface must still appear within the timeout, or the wait fails. Each dispatch is
 * synchronous end-to-end (`showTooltip` / `popup.addTo(map)` insert the node in the same
 * tick), so the very first poll that lands after the wiring returns true — no build-up.
 */
async function dispatchSeamUntil(
    page: Page,
    type: string,
    detail: SeamDetail,
    selector: string
): Promise<void> {
    await page.waitForFunction(
        (arg) => {
            document.dispatchEvent(new CustomEvent(arg.type, { detail: arg.detail }));
            return !!document.querySelector(arg.selector);
        },
        { type, detail, selector },
        { timeout: 15000, polling: 250 }
    );
}

test.describe("feature-info (capacité core) — surfaces GeoJSON", () => {
    test("capacité chargée — GeoLeaf.FeatureInfo disponible", async ({ page }) => {
        await bootMapUntilLoaded(page);

        // The title always claimed it; the assertion settled for
        // `typeof window.GeoLeaf !== 'undefined'` — true even with the
        // capability absent. The real facade is verified: the methods of
        // `FeatureInfoPublicApi` (types.ts) — `getOpenFeature` added with keyboard access to
        // the map, which reads the entity whose sheet is open.
        const api = await page.evaluate(() => {
            const fi = (window as EarlyWin<Partial<Api>>).GeoLeaf?.FeatureInfo;
            return fi ? Object.keys(fi).sort() : null;
        });
        expect(api).toEqual([
            "canOpen",
            "close",
            "getConfig",
            "getOpenFeature",
            "isEnabled",
            "openPopup",
            "openSidePanel",
        ]);
    });

    test("tooltip apparaît au survol d'une feature GeoJSON", async ({ page }) => {
        await bootMapUntilLoaded(page);

        // Dispatch a synthetic geoleaf:feature:hover event (move phase).
        await dispatchSeamUntil(
            page,
            "geoleaf:feature:hover",
            {
                layerId: LAYER,
                featureId: "pt-1",
                properties: { [FIELD]: FIELD_VALUE },
                lngLat: HOVERED,
                point: { x: 200, y: 200 },
                zIndex: 0,
                phase: "move",
            },
            ".gl-fi-tooltip"
        );

        await expect(page.locator(".gl-fi-tooltip")).toBeVisible({ timeout: 3000 });
        await expect(page.locator(".gl-fi-tooltip")).toContainText(FIELD_VALUE);
    });

    test("popup apparaît au clic d'une feature GeoJSON", async ({ page }) => {
        await bootMapUntilLoaded(page);

        await dispatchSeamUntil(
            page,
            "geoleaf:feature:click",
            {
                layerId: LAYER,
                featureId: "pt-1",
                properties: { [FIELD]: FIELD_VALUE },
                geometry: null,
                lngLat: CLICKED,
                point: { x: 300, y: 300 },
            },
            ".gl-fi-popup-ml"
        );

        const popup = page.locator(".gl-fi-popup-ml");
        await expect(popup).toBeVisible({ timeout: 3000 });
        // The content feature-info builds is the `.gl-poi-popup` root, inside
        // the MapLibre envelope.
        await expect(popup.locator(".gl-poi-popup")).toContainText(FIELD_VALUE);
    });

    test("popup se ferme via Échap (le popup est construit closeButton: false)", async ({
        page,
    }) => {
        await bootMapUntilLoaded(page);

        await dispatchSeamUntil(
            page,
            "geoleaf:feature:click",
            {
                layerId: LAYER,
                featureId: "pt-1",
                properties: { [FIELD]: "Sommet" },
                geometry: null,
                lngLat: DISMISSED,
                point: { x: 250, y: 250 },
            },
            ".gl-fi-popup-ml"
        );

        await expect(page.locator(".gl-fi-popup-ml")).toBeVisible({ timeout: 3000 });
        // The only keyboard close path: `_keyHandler` on `document`
        // (surfaces/popup.ts) → `closePopup()` → `Popup.remove()`,
        // which detaches the element — hence `toHaveCount(0)` rather than a
        // mere "not visible".
        await page.keyboard.press("Escape");
        await expect(page.locator(".gl-fi-popup-ml")).toHaveCount(0);
    });

    test("les actions portent leur poids et partagent une rangée — styles calculés", async ({
        page,
    }) => {
        await bootMapUntilLoaded(page);

        // Opened through the public façade with a layout override: the shipped profiles are a
        // shop window, not a fixture, and none of them declares an action variant.
        // ⚠️ Computed styles, not `toBeVisible()`: this repo has twice shipped an element
        // invisible under a green visibility assertion, and a class with no rule is "visible"
        // all the same.
        await page.waitForFunction(
            () =>
                typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.FeatureInfo?.openPopup ===
                "function"
        );
        await page.evaluate(
            ({ layer, field, lngLat }) => {
                (window as Win<Api>).GeoLeaf.FeatureInfo.openPopup(
                    {
                        layerId: layer,
                        featureId: "pt-1",
                        properties: { [field]: "Poste 12" },
                        geometry: null,
                        lngLat,
                        point: { x: 300, y: 300 },
                    },
                    {
                        layerId: layer,
                        fields: [
                            { field, type: "text" },
                            {
                                field,
                                type: "action",
                                actionId: "e2e:create",
                                label: "Créer",
                                variant: "primary",
                            },
                            {
                                field,
                                type: "action",
                                actionId: "e2e:view",
                                label: "Voir",
                                variant: "secondary",
                            },
                            {
                                field,
                                type: "action",
                                actionId: "e2e:remove",
                                label: "Retirer",
                                variant: "danger",
                            },
                        ],
                    }
                );
            },
            { layer: LAYER, field: FIELD, lngLat: CLICKED }
        );

        const row = page.locator(".gl-fi-popup-ml .gl-poi-popup__actions");
        await expect(row).toHaveCount(1);
        await expect(row.locator("button.gl-poi-popup__action")).toHaveCount(3);

        const measured = await page.evaluate(() => {
            const rowEl = document.querySelector<HTMLElement>(
                ".gl-fi-popup-ml .gl-poi-popup__actions"
            );
            if (!rowEl) throw new Error("the actions row is not in the page");
            const button = (id: string): HTMLElement => {
                const found = rowEl.querySelector<HTMLElement>(`[data-gl-action-id="${id}"]`);
                if (!found) throw new Error(`no action ${id} in the row`);
                return found;
            };
            // The danger colour as the cascade resolves it HERE, so the oracle does not
            // hard-code a theme value.
            const probe = document.createElement("span");
            probe.style.color = "var(--gl-color-danger, #c0392b)";
            rowEl.appendChild(probe);
            const expectedDanger = getComputedStyle(probe).color;
            probe.remove();
            return {
                display: getComputedStyle(rowEl).display,
                flexWrap: getComputedStyle(rowEl).flexWrap,
                primaryBg: getComputedStyle(button("e2e:create")).backgroundColor,
                secondaryBg: getComputedStyle(button("e2e:view")).backgroundColor,
                dangerColor: getComputedStyle(button("e2e:remove")).color,
                expectedDanger,
                sameRow:
                    button("e2e:create").getBoundingClientRect().top ===
                    button("e2e:view").getBoundingClientRect().top,
            };
        });

        expect(measured.display).toBe("flex");
        expect(measured.flexWrap).toBe("wrap");
        expect(measured.secondaryBg).toBe("rgba(0, 0, 0, 0)");
        expect(measured.primaryBg).not.toBe(measured.secondaryBg);
        expect(measured.dangerColor).toBe(measured.expectedDanger);
        expect(measured.sameRow).toBe(true);

        // The default is kept: no close cross unless the profile asks for one.
        await expect(page.locator(".gl-fi-popup-ml .maplibregl-popup-close-button")).toHaveCount(0);
    });
});
