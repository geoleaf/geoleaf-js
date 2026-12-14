// @ts-check
// E2E: 135-trusted-types-policy — deploy-core. The core parses under its own Trusted Types policy.
//
// A host page that enforces Trusted Types (`require-trusted-types-for 'script'`) refuses a plain
// string at the `DOMParser parseFromString` sink. The core creates a policy named `geoleaf-core`
// and parses through it; the map credit is rendered by the core, not by the engine's control
// (which handed each credit to `DOMParser` as a string). So, with `geoleaf-core` listed, the
// page's `default` policy is never asked for that sink — and here it REFUSES it, as a host would
// once it no longer has to open it.
//
// The document is served with the enforcement added to its CSP. The `default` policy, created by
// an init script before any page script, passes every other sink unchanged (some `innerHTML` and
// the worker URL still reach it, out of this spec's scope) and records each time it is asked for
// `DOMParser parseFromString`.
//
// CONTROL — the instrument sees the sink: with `geoleaf-core` NOT listed, creating the policy is
// refused, the core falls back to plain strings without throwing, and the `default` policy IS
// asked for `DOMParser parseFromString`. Without this case, a zero below could only mean that
// nothing parsed. It also proves the refused creation is tolerated: the map still boots.

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilIdle } from "./helpers/boot.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const DOMPARSER_SINK = "DOMParser parseFromString";

/**
 * The host's `default` policy: refuses the DOMParser sink, passes the others, records the asks.
 * Runs before the document's CSP is parsed, so creating it is always allowed.
 */
const DEFAULT_POLICY_INIT = (sink) => {
    const w = /** @type {any} */ (window);
    w.__domParserAsks = 0;
    w.__ttViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
        w.__ttViolations.push({ directive: e.effectiveDirective, sample: e.sample });
    });
    const tt = /** @type {any} */ (window).trustedTypes;
    if (!tt) return;
    tt.createPolicy("default", {
        createHTML: (
            /** @type {string} */ input,
            /** @type {string} */ _type,
            /** @type {string} */ s
        ) => {
            if (s === sink) {
                w.__domParserAsks += 1;
                return null; // refused: the sink throws, a violation is reported
            }
            return input;
        },
        createScript: (/** @type {string} */ input) => input,
        createScriptURL: (/** @type {string} */ input) => input,
    });
};

/**
 * Serve the document with Trusted Types enforced, `trusted-types` listing `names`.
 *
 * @param {import("@playwright/test").Page} page
 * @param {string} names
 */
async function enforceTrustedTypes(page, names) {
    await page.route("**/*", async (route) => {
        if (route.request().resourceType() !== "document") return route.continue();
        const resp = await route.fetch();
        const body = (await resp.text()).replace(
            /default-src 'self';/,
            `default-src 'self'; require-trusted-types-for 'script'; trusted-types ${names};`
        );
        return route.fulfill({ response: resp, body });
    });
}

/** @param {import("@playwright/test").Page} page */
async function readState(page) {
    return page.evaluate(() => {
        const w = /** @type {any} */ (window);
        return {
            asks: w.__domParserAsks,
            violations: w.__ttViolations,
            credit: document.querySelector(".maplibregl-ctrl-attrib-inner")?.textContent ?? null,
            engineControls: document.querySelectorAll(".maplibregl-ctrl-attrib").length,
        };
    });
}

test.describe("135 — Trusted Types : le cœur analyse sous sa policy `geoleaf-core`", () => {
    test("🔴 `geoleaf-core` listé : la policy `default` n'est jamais sollicitée pour DOMParser, le crédit s'affiche", async ({
        page,
    }) => {
        const pageErrors = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await page.addInitScript(DEFAULT_POLICY_INIT, DOMPARSER_SINK);
        await enforceTrustedTypes(page, "geoleaf-core default");
        await bootMapUntilIdle(page);
        await page.waitForTimeout(1000);

        const state = await readState(page);
        expect(state.asks).toBe(0);
        expect(
            state.violations.filter((/** @type {{ sample?: string }} */ v) =>
                (v.sample ?? "").startsWith("DOMParser")
            )
        ).toEqual([]);
        expect(state.engineControls).toBe(1);
        expect(state.credit?.trim()).toBeTruthy();
        expect(pageErrors).toEqual([]);
    });

    test("témoin : `geoleaf-core` non listé — création refusée tolérée, la policy `default` est sollicitée", async ({
        page,
    }) => {
        await page.addInitScript(DEFAULT_POLICY_INIT, DOMPARSER_SINK);
        await enforceTrustedTypes(page, "default");
        await bootMapUntilIdle(page);
        await page.waitForTimeout(1000);

        const state = await readState(page);
        // The instrument sees the sink: the core's plain-string fallback reaches `default`.
        expect(state.asks).toBeGreaterThan(0);
        // And the refused creation broke nothing the boot needs.
        expect(state.engineControls).toBe(1);
    });
});
