// The suite's `test`: Playwright's, with the bench profile pinned and the demo's 3D relief left
// off at boot, unless a spec asks otherwise.
//
// 🛑 THE SUITE BOOTS ITS BENCH PROFILE, NOT THE DEMO'S DEFAULT ONE. Half the specs read the
// layers, themes and extent of the bench profile, while the demo's default profile —
// `data.activeProfile` of `profiles/geoleaf.config.json` — is a product decision, and it moves.
// Left to follow it, the suite would turn red as a whole the day the demo opens on another
// profile, and say nothing about the product. The fixture below writes `localStorage['gl-profile']`
// before any page script: the profile switcher's durable store, which the boot reads ABOVE
// `data.activeProfile` (`_resolveSelectedProfile`, `packages/core/src/app/boot-core.ts`). The
// one-shot `sessionStorage['gl-selected-profile']` still ranks above it: a spec that forces a
// profile for one load that way keeps its profile.
//
// ⚠️ ONLY WHEN THE KEY IS ABSENT. An init script runs again at EVERY load, reloads included.
// Specs set a profile, then reload to boot it — `24` through the switcher, `90`, `126`, `127`,
// `128`, `134`, `142` and `149` by the store itself — and an unconditional write would put the
// bench back under them at that reload: they would measure the bench while believing they
// measure their own profile.
//
// ⚠️ IT REACHES THE TEST'S `context` ONLY, like the relief below: a context a spec opened itself
// calls `pinBenchProfile(context)` before its first navigation. A spec whose SUBJECT is the demo's
// default profile opts out:
//
//     test.use({ benchProfile: false });
//
// 🛑 THE RELIEF COST EVERY WAIT OF THE SUITE, AND IT IS MEASURED. The demo profile's default
// basemap declares `terrain.default3D` (relief, `pitch: 60`, elevation tiles). Since core
// 3.6.1 the default basemap applies at boot instead of at the first gesture, and under software
// GL the relief's first render burst kept a page busy for 12 to 19 s on a 4-core runner
// (trace of the public nightly run 35837949935). Everything that waits for the map paid it: ten
// `networkidle` loads overran 120 s, a theme switch overran its 10 s, and the E2E step went from
// about 56 min to 1.0-1.3 h. Measured on 2 cores, the same load: 8 s with the relief, 2.4 s
// without. A spec whose subject is not the relief must not have the relief as its verdict.
//
// ⚠️ WHY AN INIT SCRIPT AND NOT A ROUTE. Specs intercept `profile-bundle.json` to rewrite it —
// `page.route` or `context.route`, then `route.fetch()`. `route.fetch()` goes straight to the
// network: a route laid here, before theirs, is BYPASSED — measured, a context route's rewrite
// did not reach the page once a page route fetched the same bundle. Rewriting the RESPONSE inside
// the page composes with every route whatever its order, and no such spec has to remember it.
// `cfg-c2-ui-controls.spec.ts` already rewrites the bundle this way.
//
// ⚠️ IT REACHES THE TEST'S `context` ONLY. A page opened elsewhere — `browser.newPage()`, a
// `launchPersistentContext()` — boots with the relief unless the spec calls
// `turnReliefOff(context)` on it.
//
// ⚠️ WHAT IS TURNED OFF IS `default3D`, NOT THE RELIEF. The basemaps keep their `terrain` block:
// nothing activates it at boot any more, and a spec can still activate it on purpose.
//
// A spec whose SUBJECT is the relief, or the real boot, opts back in:
//
//     test.use({ relief: true });

import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import { REFERENCE_PROFILE } from "./reference-profile.js";

/** The bundle the page receives, reduced to what the relief rewrite reads. */
interface ReliefBundle {
    basemaps?: {
        basemaps?: Record<string, { terrain?: { default3D?: boolean } | null } | null>;
    };
}

/**
 * Turns off, in every `profile-bundle.json` the page receives, the boot activation of the
 * relief: `terrain.default3D` becomes `false` on every basemap that sets it.
 *
 * Runs in the page, before any of its scripts. Only a successful JSON `GET` of the bundle is
 * rewritten; any other response goes through untouched, the same object. Status and headers are
 * kept — the loader reads `ok`, `status` and `content-type` — minus the length and encoding
 * headers, which described the original body.
 *
 * `window.__glReliefOff` counts the basemaps turned off: the witness that the rewrite bit.
 */
function turnReliefOffInPage(): void {
    const w = window as Window & typeof globalThis & { __glReliefOff: number };
    const nativeFetch = w.fetch.bind(w);
    w.__glReliefOff = 0;
    w.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const response = await nativeFetch(input, init);
        const request = typeof input === "string" || input instanceof URL ? undefined : input;
        const url =
            typeof input === "string" ? input : input instanceof URL ? input.href : request?.url;
        const method = String(init?.method ?? request?.method ?? "GET").toUpperCase();
        if (!url || !url.includes("profile-bundle.json") || method !== "GET" || !response.ok) {
            return response;
        }
        try {
            const bundle = (await response.clone().json()) as ReliefBundle | null;
            let off = 0;
            for (const basemap of Object.values(bundle?.basemaps?.basemaps ?? {})) {
                const terrain = basemap?.terrain;
                if (terrain?.default3D === true) {
                    terrain.default3D = false;
                    off += 1;
                }
            }
            if (off === 0) return response;
            w.__glReliefOff += off;
            const headers = new Headers(response.headers);
            headers.delete("content-length");
            headers.delete("content-encoding");
            return new Response(JSON.stringify(bundle), {
                status: response.status,
                statusText: response.statusText,
                headers,
            });
        } catch {
            return response;
        }
    };
}

/**
 * Turns the relief off at boot in a context the suite's fixture does not reach — one a spec
 * opened itself (`launchPersistentContext()`, `browser.newContext()`). Call it before the first
 * navigation.
 *
 * @param context
 * @example
 * const context = await playwright.chromium.launchPersistentContext(dir, options);
 * await turnReliefOff(context);
 */
export async function turnReliefOff(context: BrowserContext): Promise<void> {
    await context.addInitScript(turnReliefOffInPage);
}

/**
 * Writes `id` into `localStorage['gl-profile']` unless the key is already set — the profile
 * switcher's store, read by the boot above `data.activeProfile`.
 *
 * Runs in the page, before any of its scripts, at every load: the "unless" is what lets a spec
 * set another profile and reload onto it. A document without storage (`about:blank`, a sandboxed
 * frame) throws on access: nothing to pin there.
 *
 * @param id
 */
function pinBenchProfileInPage(id: string): void {
    try {
        if (localStorage.getItem("gl-profile") === null) localStorage.setItem("gl-profile", id);
    } catch {
        // No storage for this document: it boots no profile.
    }
}

/**
 * Pins the bench profile in a context the suite's fixture does not reach — one a spec opened
 * itself (`launchPersistentContext()`, `browser.newContext()`, `browser.newPage()`). Call it
 * before the first navigation. A profile the spec sets later, in the same store, is kept.
 *
 * @param context
 * @param id The profile to boot. Required, with no default: the spec that opens its own context
 *   says which profile it measures.
 * @example
 * const context = await browser.newContext({ baseURL: origin });
 * await pinBenchProfile(context, REFERENCE_PROFILE);
 */
export async function pinBenchProfile(context: BrowserContext, id: string): Promise<void> {
    await context.addInitScript(pinBenchProfileInPage, id);
}

/** Runs in the page, before any of its scripts: the question of the guided tour is answered. */
function answerGuidedTourInPage(): void {
    try {
        localStorage.setItem("gl-guided-tour", '{"hasAnswered":true,"seen":[]}');
    } catch {
        // No storage for this document: it asks nothing either.
    }
}

/**
 * Answers the question of the guided tour in advance, in a context the suite's fixture does not
 * reach — one a spec opened itself on a demonstration. Call it before the first navigation.
 *
 * @param context
 * @example
 * const context = await browser.newContext({ baseURL: origin });
 * await answerGuidedTour(context);
 */
export async function answerGuidedTour(context: BrowserContext): Promise<void> {
    await context.addInitScript(answerGuidedTourInPage);
}

/** The options and automatic fixtures the suite adds to every test. */
export interface SuiteTestFixtures {
    /**
     * The profile the test boots unless it sets another one itself — `false` leaves the demo's
     * default profile to decide, for a spec whose subject it is. Left unset, the test boots the
     * reference profile (`helpers/reference-profile.ts`).
     */
    benchProfile: string | false | undefined;
    /**
     * `true` keeps the demo's 3D relief at boot — for a spec whose subject is the relief, or the
     * real boot. Defaults to `false`.
     */
    relief: boolean;
    /**
     * `true` leaves the question of the guided tour to be asked at the first visit — for a spec
     * whose subject it is. Defaults to `false`: the bench profile has no tour, and on a
     * demonstration the window would stand over whatever the spec clicks.
     */
    guidedTour: boolean;
    _relief: void;
    _guidedTour: void;
    _benchProfile: void;
    _swEscapes: void;
}

/** The worker-scoped option the suite adds. */
export interface SuiteWorkerFixtures {
    /**
     * A name UNIQUE to the file — its own name — runs it in a worker of its own, so in a browser
     * of its own: for a spec that fills its context's storage (see the comment on the fixture).
     * Defaults to `false`.
     */
    ownBrowser: string | false;
}

// 🛑 A `page.route` NEVER SEES WHAT THE SERVICE WORKER FETCHES — and the spec is not told.
// `sw-core.js` answers every GET of a page it controls, and when it goes to the network it is
// the WORKER that fetches: only a `context.route` sees that request. A spec whose `page.route`
// fills a GET the worker ends up serving was running against the real network — or no network —
// while its route sat unused, and it could pass all the same: `e2e/45` did, for a while, with a
// conflict record that the INSTRUMENT had produced (`readOutcome: "unreadable"`). Whether it
// bites depends on when the worker takes control, so the same spec gave two verdicts.
//
// The witness below is laid next to every `page.route`, on the context, for the same URL: a
// request the worker emitted that matches a spec's page route is one that route missed. The test
// fails at teardown and names it — the remedy of a case is a `context.route`, or a boot without
// the worker (`helpers/connector.js`). It lets every request through (`fallback`), so it
// changes nothing it watches.
//
// ⚠️ CHROMIUM ONLY: `request.serviceWorker()` is null elsewhere, and the witness then stays
// silent — on WebKit this class is not watched.

/**
 * Lays, next to every `page.route` of the test, a context route that records the requests a
 * service worker emitted for the same URL — requests the page route never saw.
 *
 * @param page
 * @param context
 * @returns The escaped requests, `METHOD url`, filled as they happen.
 */
function watchServiceWorkerEscapes(page: Page, context: BrowserContext): string[] {
    const escaped: string[] = [];
    const pageRoute = page.route.bind(page);
    page.route = async (url, handler, options) => {
        await context.route(url, (route) => {
            const request = route.request();
            if (request.serviceWorker()) escaped.push(`${request.method()} ${request.url()}`);
            return route.fallback();
        });
        return pageRoute(url, handler, options);
    };
    return escaped;
}

export const test = base.extend<SuiteTestFixtures, SuiteWorkerFixtures>({
    relief: [false, { option: true }],
    guidedTour: [false, { option: true }],
    benchProfile: [undefined, { option: true }],
    // 🛑 A CONTEXT THAT LEAVES TENS OF MEGABYTES BEHIND STALLS THE NEXT ONE IN THE SAME
    // BROWSER. A spec that runs the offline download writes about 28 MB into its context
    // (Cache Storage and IndexedDB). The context closes in a quarter of a second, and the
    // download is over — measured on 16/10/2026: no request and no cache write in the 20 s
    // after the button comes back. But the NEXT `browser.newContext()` of the worker then
    // took 7 to 37 s instead of a few milliseconds, and on a slower runner it overran the
    // 60 s of the test that happened to come next — a test that had nothing to do with it,
    // failing night after night under `Test timeout … while setting up "context"`.
    //
    // A WORKER-scoped option set by `test.use()` gives the file a worker of its own, so a
    // browser of its own: the cost moves to that worker's shutdown, where the browser
    // fixture closes with no timeout, and no test pays it. Measured: the next test went
    // from 37-42 s back to 3 s; the whole run lasted as long as before. The cost is MOVED,
    // not removed — which is all that was needed. Set it in a spec that downloads.
    //
    // ⚠️ THE VALUE IS THE FILE'S OWN NAME, NOT `true`. Playwright groups the files whose
    // worker options are EQUAL into one worker: with `true` everywhere, the three spec files
    // that download shared one browser, and the first one's storage delayed the next one's
    // context by 27 s — measured the same day. A name unique to the file gives each its own.
    ownBrowser: [false, { scope: "worker", option: true }],
    _relief: [
        async ({ context, relief }, use) => {
            if (!relief) await turnReliefOff(context);
            await use();
        },
        { auto: true },
    ],
    _guidedTour: [
        async ({ context, guidedTour }, use) => {
            if (!guidedTour) await answerGuidedTour(context);
            await use();
        },
        { auto: true },
    ],
    _benchProfile: [
        async ({ context, benchProfile }, use) => {
            const profile = benchProfile ?? REFERENCE_PROFILE;
            if (profile) await pinBenchProfile(context, profile);
            await use();
        },
        { auto: true },
    ],
    _swEscapes: [
        async ({ page, context }, use) => {
            const escaped = watchServiceWorkerEscapes(page, context);
            await use();
            expect(
                escaped,
                "une requête du service worker a contourné un `page.route` de la spec — " +
                    "la remplir par `context.route`"
            ).toEqual([]);
        },
        { auto: true },
    ],
});

export { expect };
