// E2E: 172-trusted-types-worker-url — deploy-core. The core builds its worker under its own policy.
//
// `new Worker(url)` is a Trusted Types sink (`TrustedScriptURL`). The core handed it a plain
// string, so a host enforcing Trusted Types had to keep `createScriptURL` open in its `default`
// policy. The `geoleaf-core` policy now creates the address of the core's GeoJSON worker — an
// address of the page's origin, nothing else — and here the `default` policy REFUSES that
// address, as a host would once it no longer has to pass it.
//
// The engine's own worker is out of scope: MapLibre builds it, and a host hands the engine a
// policy through `setTrustedTypesPolicy`. The `default` policy below passes it unchanged.
//
// CONTROL — the instrument sees the sink: with `geoleaf-core` NOT listed, the core's policy is
// refused, the plain string reaches `default`, and `default` IS asked for the worker's address.
// Without this case, a zero below could only mean that no worker was ever built.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilIdle } from "./helpers/boot.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** The file name of the core's GeoJSON worker, as the bundle ships it. */
const CORE_WORKER = "geojson-worker.js";

/** The part of the Trusted Types factory the host's policy is created through. */
interface PolicyFactory {
    createPolicy(
        name: string,
        rules: {
            createHTML(input: string): string;
            createScript(input: string): string;
            createScriptURL(input: string): string | null;
        }
    ): unknown;
}

/** `window` with what the init script records. */
type ProbeWin = Window &
    typeof globalThis & {
        __workerUrlAsks: string[];
        trustedTypes?: PolicyFactory;
    };

/**
 * The host's `default` policy: refuses the address of the core's worker, passes everything
 * else, records each ask for that address. Runs before the document's CSP is parsed.
 */
const DEFAULT_POLICY_INIT = (workerFile: string): void => {
    const w = window as ProbeWin;
    w.__workerUrlAsks = [];
    const tt = w.trustedTypes;
    if (!tt) return;
    tt.createPolicy("default", {
        createHTML: (input: string) => input,
        createScript: (input: string) => input,
        createScriptURL: (input: string) => {
            if (!input.includes(workerFile)) return input;
            w.__workerUrlAsks.push(input);
            return null; // refused: the Worker constructor throws
        },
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

/**
 * Records the address of every worker the page starts. Read at the end rather than through
 * `page.workers()`: the core stops its worker once idle.
 */
function recordWorkers(page: Page): string[] {
    const started: string[] = [];
    page.on("worker", (worker) => started.push(worker.url()));
    return started;
}

/** What the `default` policy was asked for, once the boot's layers had time to load. */
async function readAsks(page: Page): Promise<string[]> {
    await page.waitForTimeout(1000);
    return page.evaluate(() => (window as ProbeWin).__workerUrlAsks);
}

test.describe("172 — Trusted Types : the core's worker address under `geoleaf-core`", () => {
    test("🔴 `geoleaf-core` listed: `default` is never asked for the worker's address, and the worker runs", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        const workers = recordWorkers(page);
        await page.addInitScript(DEFAULT_POLICY_INIT, CORE_WORKER);
        await enforceTrustedTypes(page, "geoleaf-core default");
        await bootMapUntilIdle(page);

        expect(await readAsks(page)).toEqual([]);
        // The boot's GeoJSON layers were read by the worker, not on the main thread.
        expect(workers.some((url) => url.includes(CORE_WORKER))).toBe(true);
        expect(pageErrors).toEqual([]);
    });

    test("control: `geoleaf-core` not listed — the plain string reaches `default`", async ({
        page,
    }) => {
        const workers = recordWorkers(page);
        await page.addInitScript(DEFAULT_POLICY_INIT, CORE_WORKER);
        await enforceTrustedTypes(page, "default");
        await bootMapUntilIdle(page);

        // The instrument sees the sink: the core's fallback asks `default`, which refuses.
        expect((await readAsks(page)).length).toBeGreaterThan(0);
        // And the refused worker broke nothing: the core read its layers on the main thread.
        expect(workers.some((url) => url.includes(CORE_WORKER))).toBe(false);
    });
});
