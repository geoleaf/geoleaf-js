/**
 * Under Trusted Types, the core no longer asks a host's `default` policy for `Element innerHTML`.
 *
 * ## What changed
 *
 * A page that enforces Trusted Types (`require-trusted-types-for 'script'`) refuses a plain
 * string at every HTML sink. The core already parsed under its own policy (`geoleaf-core`), so
 * the host could close `DOMParser parseFromString`; it still had to keep `Element innerHTML`
 * open, because components assigned strings there: the hover tooltip, the engine's popup
 * (`Popup.setHTML`), arrows and clears. They now build nodes, or go through the core's sink,
 * which takes escaped markup only and parses it under the core's policy.
 *
 * ## What the spec demands
 *
 * On the shipped `deploy-core`, with a `default` policy that REFUSES both sinks: the map boots,
 * a tooltip shows on hover and a popup opens on click, and the policy was never asked for
 * either sink.
 *
 * CONTROL — the instrument sees the sink: the same policy, asked by an assignment the spec makes
 * itself, counts it and refuses it. Without that case, a zero above could only mean that the
 * policy never saw `Element innerHTML` at all.
 *
 * Run after the deploy is rebuilt (`npm run build:deploy`).
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilIdle } from "./helpers/boot.js";
import { positionInExtent } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** The sinks the host's `default` policy refuses. */
const REFUSED_SINKS = ["Element innerHTML", "DOMParser parseFromString"];

/** The value the hovered and clicked feature carries: markup, to be shown as text. */
const NAME = "Pic <b>du</b> Midi & Cie";

/** What the page records about its `default` policy. */
interface PolicyState {
    asks: Record<string, number>;
    violations: Array<{ directive: string; sample: string }>;
}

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

/** The layer the spec hovers and clicks, found in the profile the page loaded. */
interface Target {
    layerId: string;
    /** Property that holds the title, without its `properties.` prefix. */
    titleProperty: string;
}

/**
 * The host's `default` policy: refuses the listed sinks, passes the others, counts the asks.
 * Runs before the document's CSP is parsed, so creating it is always allowed.
 */
function installDefaultPolicy(refused: string[]): void {
    const w = window as unknown as {
        __ttAsks: Record<string, number>;
        __ttViolations: Array<{ directive: string; sample: string }>;
        trustedTypes?: {
            createPolicy(name: string, rules: Record<string, (...args: string[]) => unknown>): void;
        };
    };
    w.__ttAsks = {};
    w.__ttViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
        w.__ttViolations.push({ directive: e.effectiveDirective, sample: e.sample });
    });
    w.trustedTypes?.createPolicy("default", {
        createHTML: (input, _type, sink = "") => {
            if (!refused.includes(sink)) return input;
            w.__ttAsks[sink] = (w.__ttAsks[sink] ?? 0) + 1;
            return null; // refused: the sink throws, a violation is reported
        },
        createScript: (input) => input,
        createScriptURL: (input) => input,
    });
}

/** Serves the document with Trusted Types enforced, both policies listed. */
async function enforceTrustedTypes(page: Page): Promise<void> {
    await page.route("**/*", async (route) => {
        // `fallback`, not `continue`: the profile bundle is rewritten by a context route, and a
        // page route that continued the request would serve it untouched.
        if (route.request().resourceType() !== "document") return route.fallback();
        const response = await route.fetch();
        const body = (await response.text()).replace(
            /default-src 'self';/,
            "default-src 'self'; require-trusted-types-for 'script'; trusted-types geoleaf-core default;"
        );
        return route.fulfill({ response, body });
    });
}

/** Finds a layer the default theme shows at boot and that declares a title among its properties. */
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
 * Serves every profile bundle with the title declared on the tooltip and the popup of the layer
 * {@link pickTarget} finds — so that both surfaces have a value to write.
 */
async function declareTitleOnSurfaces(context: BrowserContext): Promise<{ target: Target | null }> {
    const witness: { target: Target | null } = { target: null };
    await context.route("**/profiles/*/profile-bundle.json**", async (route) => {
        const bundle = (await (await route.fetch()).json()) as Bundle;
        const target = pickTarget(bundle);
        const attributes = target ? bundle.layerConfigs?.[target.layerId]?.attributes : undefined;
        if (target && attributes) {
            attributes.fields = [
                ...(attributes.fields ?? []),
                {
                    field: `properties.${target.titleProperty}`,
                    label: "Nom",
                    primitive: "string",
                    widget: "text",
                    display: { surfaces: ["tooltip", "popup"] },
                },
            ];
            witness.target = target;
        }
        await route.fulfill({ json: bundle });
    });
    return witness;
}

/** Dispatches a kernel-seam event until `selector` is in the page (the listeners attach late). */
async function dispatchUntil(
    page: Page,
    type: string,
    detail: Record<string, unknown>,
    selector: string
): Promise<void> {
    await page.waitForFunction(
        (arg) => {
            document.dispatchEvent(new CustomEvent(arg.type, { detail: arg.detail }));
            return document.querySelector(arg.selector) !== null;
        },
        { type, detail, selector },
        { timeout: 15_000, polling: 250 }
    );
}

function readPolicyState(page: Page): Promise<PolicyState> {
    return page.evaluate(() => {
        const w = window as unknown as {
            __ttAsks: Record<string, number>;
            __ttViolations: Array<{ directive: string; sample: string }>;
        };
        return { asks: w.__ttAsks, violations: w.__ttViolations };
    });
}

test.describe("170 — Trusted Types : `Element innerHTML` n'est plus demandé à la policy `default`", () => {
    test("🔴 la carte boote, une bulle et une fiche s'ouvrent, sans une seule demande", async ({
        page,
        context,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        const witness = await declareTitleOnSurfaces(context);
        await page.addInitScript(installDefaultPolicy, REFUSED_SINKS);
        await enforceTrustedTypes(page);
        await bootMapUntilIdle(page);
        const target = witness.target;
        if (!target) throw new Error("la retouche du profil n'a pas mordu");

        const feature = {
            layerId: target.layerId,
            featureId: "tt-1",
            properties: { [target.titleProperty]: NAME },
            geometry: null,
            lngLat: positionInExtent(0.5, 0.5),
            point: { x: 300, y: 300 },
        };
        await dispatchUntil(
            page,
            "geoleaf:feature:hover",
            { ...feature, zIndex: 0, phase: "move" },
            ".gl-fi-tooltip"
        );
        // The value is markup: it is shown as text, and no element was made of it.
        const tooltip = page.locator(".gl-fi-tooltip");
        await expect(tooltip).toContainText(NAME);
        expect(await tooltip.locator("b").count()).toBe(0);

        await dispatchUntil(
            page,
            "geoleaf:feature:click",
            feature,
            ".gl-fi-popup-ml .gl-poi-popup"
        );
        await expect(page.locator(".gl-fi-popup-ml .gl-poi-popup")).toContainText(NAME);

        const state = await readPolicyState(page);
        expect(state.asks).toEqual({});
        expect(state.violations.filter((v) => v.directive.includes("trusted-types"))).toEqual([]);
        expect(pageErrors).toEqual([]);
    });

    test("témoin : la policy voit ce puits — une affectation faite ici est comptée et refusée", async ({
        page,
    }) => {
        await page.addInitScript(installDefaultPolicy, REFUSED_SINKS);
        await enforceTrustedTypes(page);
        await bootMapUntilIdle(page);

        const refused = await page.evaluate(() => {
            const probe = document.createElement("div");
            try {
                probe.innerHTML = "<b>x</b>";
                return false;
            } catch {
                return true;
            }
        });

        expect(refused).toBe(true);
        const state = await readPolicyState(page);
        expect(state.asks["Element innerHTML"]).toBe(1);
    });
});
