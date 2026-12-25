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

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilIdle } from "./helpers/boot.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const DOMPARSER_SINK = "DOMParser parseFromString";

/** A Trusted Types violation, as the init script records it. */
interface Violation {
    directive: string;
    sample: string;
}

/** The part of the Trusted Types factory the host's policy is created through. */
interface PolicyFactory {
    createPolicy(
        name: string,
        rules: {
            createHTML(input: string, type: string, sink: string): string | null;
            createScript(input: string): string;
            createScriptURL(input: string): string;
        }
    ): unknown;
}

/** `window` with what the init script records, and the factory where the engine has one. */
type ProbeWin = Window &
    typeof globalThis & {
        __domParserAsks: number;
        __ttViolations: Violation[];
        trustedTypes?: PolicyFactory;
    };

/**
 * The host's `default` policy: refuses the DOMParser sink, passes the others, records the asks.
 * Runs before the document's CSP is parsed, so creating it is always allowed.
 */
const DEFAULT_POLICY_INIT = (sink: string): void => {
    const w = window as ProbeWin;
    w.__domParserAsks = 0;
    w.__ttViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
        w.__ttViolations.push({ directive: e.effectiveDirective, sample: e.sample });
    });
    const tt = w.trustedTypes;
    if (!tt) return;
    tt.createPolicy("default", {
        createHTML: (input: string, _type: string, s: string) => {
            if (s === sink) {
                w.__domParserAsks += 1;
                return null; // refused: the sink throws, a violation is reported
            }
            return input;
        },
        createScript: (input: string) => input,
        createScriptURL: (input: string) => input,
    });
};

/** Serve the document with Trusted Types enforced, `trusted-types` listing `names`. */
async function enforceTrustedTypes(page: Page, names: string): Promise<void> {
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

/** Reads what the init script recorded, and the credit the page shows. */
async function readState(page: Page) {
    return page.evaluate(() => {
        const w = window as ProbeWin;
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
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await page.addInitScript(DEFAULT_POLICY_INIT, DOMPARSER_SINK);
        await enforceTrustedTypes(page, "geoleaf-core default");
        await bootMapUntilIdle(page);
        await page.waitForTimeout(1000);

        const state = await readState(page);
        expect(state.asks).toBe(0);
        expect(state.violations.filter((v) => (v.sample ?? "").startsWith("DOMParser"))).toEqual(
            []
        );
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
