// E2E: GeoLeaf.mount() — the PLUGINS, unmounted and mounted again with the application.
//
// `71-mount-remount` proves that the application comes back whole, on `deploy-core`, for the core
// and the plugins that variant loads at boot. A plugin loaded ON DEMAND is out of its reach by
// construction: a page that merely boots holds nothing of it. This spec is the other half, on
// `deploy-full`: the plugins are brought to their BUILT state — the table open, the editor armed,
// a measure started, a print area being selected —, then the application is unmounted and mounted.
//
// What it guards, each seen RED on the deployed build before the fix (motive in the commit):
//
//   · the menu gives every function back — list AND order equal to the one `boot()` drew. A
//     plugin loaded since the boot lost its button: the menu offered the lazy functions of the
//     plugins NOT loaded yet, and a plugin loaded late declares none of its own;
//   · nothing of a plugin outlives `unmount()` — the table stayed open in `<body>`, the tools of
//     the editor and of the measure went on, the print selector stayed over the map;
//   · each button WORKS on the new map — the editor and the measure tool kept the engine of the
//     map that had gone, and armed nothing;
//   · the account of the connector returns in the settings, and the map of the next application gets the
//     request hook of a configured connector;
//   · a position being shared stops being sent;
//   · a plugin loaded after the boot is torn down too (`geocoding`, whose preload is emptied);
//   · `realtime-layer` loaded after the boot stops polling with the application, and one set of
//     sources — not two — polls on the next map;
//   · a pane its plugin removed is not brought back by the host that had adopted it — the
//     itinerary pane of `routing`, in the sheet of a phone AND in the pane beside the map;
//   · a guidance session of `navigation` ends with the application — banner, position watch,
//     screen wake lock — and is not resumed;
//   · the offline window of `offline-ui` closes with the application, and gives its listeners back;
//   · cycle after cycle, with the plugins built again each time, the live listeners stay flat.
//
// ⚠️ TWO DECISIONS ARE ASSERTED AS SUCH. `unmount()` does NOT give `window.fetch` back to a
// configured connector, and does NOT close the socket `GeoLeaf.Ws.init()` opened. Both are the
// host's call, made once for the page — neither is part of the application the boot starts.

import type { Page, WebSocketRoute } from "@playwright/test";

import { test, expect, pinBenchProfile } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import {
    installListenerProbe,
    liveListenersBesideRequests,
    livePageListeners,
} from "./helpers/listener-probe.js";
import { armShape } from "./helpers/editor.js";
import { bootPage, installSignals, mountAndWait, unmount } from "./helpers/mount.js";
import type { EngineMap, PluginsApi } from "./helpers/page-api.js";
import {
    askForConnector,
    REFERENCE_PROFILE,
    bundleLayer,
    layerWith,
    positionInExtent,
    rewriteBundle,
} from "./helpers/reference-profile.js";
import { openPane, openSettings, pickTab, showTabOf, startTool } from "./helpers/shell.js";
import { toastsGone } from "./helpers/toasts.js";

test.use({ baseURL: baseURL("full") });
// The tests that open a context of their own pin the reference profile on it: the suite's
// fixture reaches the test's `context` only (`helpers/test.ts`).

/** Where an emitting position-share posts — intercepted, never reached. */
const SHARE_ENDPOINT = "https://positions.geoleaf-e2e.test/positions";
/** A connector base that collides with none of the application's own requests. */
const CONNECTOR_BASE = "https://api.geoleaf-e2e.test";
/** A place of the reference profile's extent, taken by fractions: no coordinate is written. */
const PLACE = positionInExtent(0.45, 0.25);
const HERE = { latitude: PLACE.lat, longitude: PLACE.lng };
/** A socket endpoint that exists nowhere — answered by the spec, never reached. */
const WS_URL = "wss://ws.geoleaf-e2e.test/live";
/** A synthetic itinerary along one parallel — what `routing` shows and `navigation` follows. */
const ROUTE_LINE = [0, 1, 2, 3, 4].map((k): [number, number] => [
    PLACE.lng - 0.01 + k * 0.001,
    PLACE.lat,
]);
const ROUTE = {
    distance: 400,
    duration: 40,
    geometry: "",
    provider: "e2e",
    waypoints: [
        { coordinates: ROUTE_LINE[0], name: "Start" },
        { coordinates: ROUTE_LINE[4], name: "End" },
    ],
    legs: [{ distance: 400, duration: 40, steps: [] }],
};

/** A position as the device hands it to a watch. */
interface Fix {
    coords: {
        longitude: number;
        latitude: number;
        accuracy: number;
        altitude: null;
        altitudeAccuracy: null;
        heading: null;
        speed: number;
    };
    timestamp: number;
}

/** What this spec calls on the page. */
interface Api extends PluginsApi {
    Core: { getMap(): { getNativeMap(): EngineMap } };
    UI: { getOpenMapTool(): string | null; closeMapTool(): void };
    Config: { get(key: string, fallback?: unknown): unknown };
    Navigation: {
        isGuiding(): boolean;
        start(
            route: unknown,
            line: [number, number][],
            hooks: {
                recompute(): Promise<{ ok: boolean; reason: string }>;
                decodeGeometry(): [number, number][];
            }
        ): void;
    };
    Measure: { startMeasure(kind: string): void };
    Table: { isOpen(): boolean };
    PositionShare: { start(): void; isEmitting(): boolean };
    Geolocation: Record<string, unknown>;
    Connector: { configure(options: Record<string, unknown>): unknown };
    Geocoding: unknown;
    RealtimeLayer: { start(layerId: string): void };
    Ws: {
        state: string;
        getSubscriptions(): string[];
        init(options: Record<string, unknown>): Promise<unknown>;
        subscribe(channel: string, onMessage: () => void): void;
        destroy(): void;
    };
}

/** What the probes of this spec lay on `window`. */
interface Probes {
    __glTimers(): { intervals: number; observers: number };
    __glNativeFetch: typeof fetch;
    __glHeld(): { watches: number; wakeLocks: number };
    __glFix(lng: number, lat: number, at: number): void;
    __glReceived: number;
}

/** `window` once the application is there. */
type SpecWin = Window & typeof globalThis & Probes & { GeoLeaf: Api };

/** `window` when a plugin may not be loaded yet. */
type EarlySpecWin = Window & typeof globalThis & Probes & { GeoLeaf?: Partial<Api> };

/** The engine's request seam, where a configured connector lays its hook. */
interface Hooked {
    _requestManager: { _transformRequestFn?: unknown };
}

/** What the plugins hold in the page. */
interface PluginState {
    tablePanels: number;
    tableVisible: boolean;
    /** The running tool of the map. */
    tool: string | null;
    /** The options the running tool shows. */
    toolOptions: number;
    editorLayers: number;
    measureLayers: number;
    printPanels: number;
    printSelectors: number;
    geocodingControls: number;
    positionBadges: number;
    /** The functions of the menu on the page: none without an application. */
    functions: number;
    requestHook: boolean;
    fetchReplaced: boolean;
    intervals: number;
    observers: number;
}

/** The functions the menu shows, place by place, in the order of the page. */
interface Menu {
    /** By tab. */
    tabs: Record<string, string[]>;
    bottom: string[];
    settings: string[];
}

/**
 * Counts the live intervals and the product's live mutation observers — neither is seen by the
 * listener probe. Installed before any page script.
 *
 * ⚠️ Playwright's own injected script keeps one observer on `document` for the life of the page:
 * an observer is counted only when it was created from a script of the PAGE's origin.
 */
async function installTimerProbe(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const intervals = new Set<number>();
        // The page's own timers, as the DOM types them — not Node's, which share the name.
        const dom: Window = window;
        const setI = dom.setInterval;
        const clearI = dom.clearInterval;
        const observers = new Set<MutationObserver>();
        const Native = window.MutationObserver;
        Object.assign(window, {
            setInterval(
                this: unknown,
                handler: TimerHandler,
                timeout?: number,
                ...rest: unknown[]
            ): number {
                const id = setI.call(this, handler, timeout, ...rest);
                intervals.add(id);
                return id;
            },
            clearInterval(this: unknown, id?: number): void {
                if (id !== undefined) intervals.delete(id);
                clearI.call(this, id);
            },
            MutationObserver: class extends Native {
                override observe(target: Node, options?: MutationObserverInit): void {
                    if (String(new Error().stack).includes(location.origin)) observers.add(this);
                    super.observe(target, options);
                }
                override disconnect(): void {
                    observers.delete(this);
                    super.disconnect();
                }
            },
            __glTimers: () => ({ intervals: intervals.size, observers: observers.size }),
            __glNativeFetch: window.fetch,
        });
    });
}

/**
 * Replaces what a guidance session HOLDS on the device — the position watch and the screen wake
 * lock — by counted stand-ins, and lets a spec feed positions (`__glFix`). Installed before any
 * page script. Neither is visible in the DOM: without the count, a session that outlives its
 * application is indistinguishable from one that ended.
 */
async function installGuidanceProbe(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const watches = new Map<number, (fix: Fix) => void>();
        let nextWatch = 1;
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: {
                watchPosition: (onFix: (fix: Fix) => void) => {
                    const id = nextWatch++;
                    watches.set(id, onFix);
                    return id;
                },
                clearWatch: (id: number) => {
                    watches.delete(id);
                },
                getCurrentPosition: () => {},
            },
        });
        let locks = 0;
        Object.defineProperty(navigator, "wakeLock", {
            configurable: true,
            value: {
                request: async () => {
                    locks += 1;
                    return {
                        released: false,
                        release: async () => {
                            locks -= 1;
                        },
                        addEventListener() {},
                        removeEventListener() {},
                    };
                },
            },
        });
        Object.assign(window, {
            __glHeld: () => ({ watches: watches.size, wakeLocks: locks }),
            __glFix: (lng: number, lat: number, at: number) =>
                watches.forEach((onFix) =>
                    onFix({
                        coords: {
                            longitude: lng,
                            latitude: lat,
                            accuracy: 6,
                            altitude: null,
                            altitudeAccuracy: null,
                            heading: null,
                            speed: 10,
                        },
                        timestamp: at,
                    })
                ),
        });
    });
}

/** What a guidance session shows and holds right now. */
function guidance(
    page: Page
): Promise<{ banners: number; guiding: boolean; watches: number; wakeLocks: number }> {
    return page.evaluate(() => {
        const w = window as EarlySpecWin;
        return {
            banners: document.querySelectorAll(".gl-nav-banner").length,
            guiding: w.GeoLeaf?.Navigation?.isGuiding() ?? false,
            ...w.__glHeld(),
        };
    });
}

/** Starts a guidance session on the synthetic itinerary and feeds it two positions. */
async function startGuidance(page: Page): Promise<void> {
    await page.evaluate(
        async ({ route, line }) => {
            const w = window as SpecWin;
            await w.GeoLeaf.plugins.load("navigation");
            w.GeoLeaf.Navigation.start(route, line, {
                recompute: async () => ({ ok: false, reason: "network" }),
                decodeGeometry: () => line,
            });
            let at = 1_700_000_000_000;
            for (const [lng, lat] of line.slice(0, 2)) {
                at += 5000;
                w.__glFix(lng, lat, at);
            }
        },
        { route: ROUTE, line: ROUTE_LINE }
    );
}

/** The functions under `root`, in DOM order; the fixed buttons of the interface are left out. */
function functionsIn(page: Page, root: string): Promise<string[]> {
    return page
        .locator(`${root} [data-gl-function]`)
        .evaluateAll((all) =>
            all
                .map((el) => (el as HTMLElement).dataset["glFunction"] ?? "")
                .filter((id) => !id.startsWith("shell."))
        );
}

/** The whole menu — what « the same menu » means. Leaves the page on the tab it was on. */
async function menu(page: Page): Promise<Menu> {
    const tabs: Record<string, string[]> = {};
    const ids = await page
        .locator("[data-gl-tab]")
        .evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset["glTab"] ?? ""));
    const [first] = ids;
    for (const id of ids) {
        await pickTab(page, id);
        tabs[id] = await functionsIn(page, ".gl-shell__ribbon");
    }
    if (first) await pickTab(page, first);
    // A tab that opens on a tool starts it: only the list is read here.
    await page.evaluate(() => (window as SpecWin).GeoLeaf.UI.closeMapTool());
    await openSettings(page);
    const settings = await functionsIn(page, ".gl-shell__header .gl-shell__list");
    await page.keyboard.press("Escape");
    await expect(page.locator(".gl-shell__header .gl-shell__list")).toHaveCount(0);
    return { tabs, bottom: await functionsIn(page, ".gl-shell__pane--bottom"), settings };
}

/** Every function of a menu, wherever it stands. */
const placed = (m: Menu): string[] => [...Object.values(m.tabs).flat(), ...m.bottom, ...m.settings];

/** What the plugins hold in the page right now. */
function pluginState(page: Page): Promise<PluginState> {
    return page.evaluate(() => {
        const w = window as SpecWin;
        const count = (sel: string): number => document.querySelectorAll(sel).length;
        let layers: string[] = [];
        let hook = false;
        try {
            const native = w.GeoLeaf.Core.getMap().getNativeMap();
            layers = native.getStyle().layers.map((l) => l.id);
            hook =
                typeof (native as EngineMap & Hooked)._requestManager._transformRequestFn ===
                "function";
        } catch {
            /* no map: the application is unmounted */
        }
        const timers = w.__glTimers();
        return {
            tablePanels: count(".gl-table-panel"),
            tableVisible:
                document.querySelector(".gl-table-panel")?.checkVisibility({
                    visibilityProperty: true,
                }) === true,
            tool: w.GeoLeaf.UI.getOpenMapTool(),
            toolOptions: count(".gl-shell__options > *"),
            editorLayers: layers.filter((id) => id.startsWith("td-")).length,
            measureLayers: layers.filter((id) => id.startsWith("gl-measure-")).length,
            printPanels: count(".gl-print-panel"),
            printSelectors: count(".gl-emprise-overlay"),
            geocodingControls: count(".gl-geocoding-field"),
            positionBadges: count(".gl-position-share-badge"),
            functions: count("[data-gl-function]"),
            requestHook: hook,
            fetchReplaced: w.fetch !== w.__glNativeFetch,
            intervals: timers.intervals,
            observers: timers.observers,
        };
    });
}

/**
 * Brings the plugins to their built state through the menu, as a user does: the table open, the
 * print panel open, the drawing tool armed in its place, then a measure started in turn. Lazy plugins load on their first press.
 *
 * The tab is shown before its tool is asked for: a tab whose first function is a tool starts it, and
 * a press on the button of a running tool stops it. The panels come first: leaving a tab stops its
 * tool.
 */
async function buildPlugins(page: Page): Promise<void> {
    await openPane(page, "table.panel", "table");
    await expect(page.locator(".gl-table-panel")).toBeVisible({ timeout: 20_000 });

    await openPane(page, "print.panel");
    await expect(page.locator(".gl-print-panel")).toBeVisible({ timeout: 20_000 });

    await showTabOf(page, "editor.draw");
    await armShape(page, "select");
    expect((await pluginState(page)).editorLayers, "the editor draws on this map").toBeGreaterThan(
        0
    );

    await showTabOf(page, "measure.tool");
    await startTool(page, "measure.tool");
    await page.evaluate(() => (window as SpecWin).GeoLeaf.Measure.startMeasure("distance"));
    await expect
        .poll(async () => (await pluginState(page)).measureLayers, { timeout: 20_000 })
        .toBeGreaterThan(0);
}

/** Lets what keeps loading after `geoleaf:app:ready` land: two equal readings, 500 ms apart. */
async function settle(page: Page): Promise<void> {
    let previous = "";
    for (let i = 0; i < 40; i++) {
        const current = JSON.stringify(await pluginState(page));
        if (current === previous) return;
        previous = current;
        await page.waitForTimeout(500);
    }
    throw new Error("the page never settled");
}

test.describe("75-remount-plugins — the plugins, unmounted and mounted again", () => {
    test("built plugins leave with the application, and every button works on the next", async ({
        context,
        page,
    }) => {
        test.setTimeout(240_000);
        await askForConnector(context);
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await installTimerProbe(page);
        await bootPage(page);
        await settle(page);

        // M0 is the menu `boot()` drew, before any plugin loaded on demand.
        const m0 = await menu(page);
        // Non-vacuity: the functions this spec is about are there to be lost.
        for (const id of [
            "table.panel",
            "editor.draw",
            "measure.tool",
            "print.panel",
            "position-share.panel",
            "connector.account",
        ]) {
            expect(placed(m0), `M0 has the function « ${id} »`).toContain(id);
        }

        await mountAndWait(page);
        await settle(page);
        expect(await menu(page), "the takeover drew the menu boot() drew").toEqual(m0);
        const idle = await pluginState(page);

        await buildPlugins(page);
        await page.evaluate(() => (window as SpecWin).GeoLeaf.plugins.load("position-share"));

        const built = await pluginState(page);
        // Non-vacuity: there IS something to tear down.
        expect(built.tableVisible).toBe(true);
        expect(built.tool).toBe("measure.tool");
        expect(built.toolOptions).toBeGreaterThan(0);
        // One content on the left at a time: the tool took the place of the print panel, which is
        // left open for the end of this test.
        expect(built.printPanels).toBe(0);
        expect(built.functions).toBeGreaterThan(0);

        await unmount(page);
        const gone = await pluginState(page);
        expect(
            {
                tablePanels: gone.tablePanels,
                tableIsOpen: await page.evaluate(() => (window as SpecWin).GeoLeaf.Table.isOpen()),
                tool: gone.tool,
                toolOptions: gone.toolOptions,
                printPanels: gone.printPanels,
                printSelectors: gone.printSelectors,
                geocodingControls: gone.geocodingControls,
                functions: gone.functions,
                observers: gone.observers,
                intervals: gone.intervals,
            },
            "the unmounted application left something of a plugin"
        ).toEqual({
            tablePanels: 0,
            tableIsOpen: false,
            tool: null,
            toolOptions: 0,
            printPanels: 0,
            printSelectors: 0,
            geocodingControls: 0,
            functions: 0,
            observers: 0,
            intervals: 0,
        });

        await mountAndWait(page);
        await settle(page);
        expect(await menu(page), "the menu of the next application").toEqual(m0);
        const back = await pluginState(page);
        expect(back.intervals, "the intervals of an idle application").toBe(idle.intervals);
        expect(back.tablePanels, "the table is not open on its own").toBe(0);

        // Every function works — on the map alive NOW.
        await buildPlugins(page);
        const rebuilt = await pluginState(page);
        expect(rebuilt.tableVisible).toBe(true);
        expect(rebuilt.tool).toBe("measure.tool");
        expect(rebuilt.toolOptions).toBeGreaterThan(0);

        // The print panel, its area being chosen, takes the place of the tool on this new map…
        await openPane(page, "print.panel");
        await page.locator(".gl-print-area").click();
        await expect(page.locator(".gl-emprise-overlay")).toBeVisible({ timeout: 20_000 });
        expect(
            await page.evaluate(() => {
                const container = (window as SpecWin).GeoLeaf.Core.getMap()
                    .getNativeMap()
                    .getContainer();
                return container.querySelectorAll(".gl-emprise-overlay").length;
            }),
            "the print selector sits in the container of the new map"
        ).toBe(1);
        // …and leaves with the application too.
        await unmount(page);
        const last = await pluginState(page);
        expect([last.printPanels, last.printSelectors, last.toolOptions]).toEqual([0, 0, 0]);

        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("five cycles with the plugins built again each time: live listeners stay flat", async ({
        page,
    }) => {
        test.setTimeout(420_000);
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await installTimerProbe(page);
        await installListenerProbe(page);
        await bootPage(page);
        await mountAndWait(page);
        await settle(page);
        await buildPlugins(page);
        await settle(page);

        const CYCLES = 5;
        const counts: number[] = [];
        for (let i = 1; i <= CYCLES; i++) {
            await unmount(page);
            await mountAndWait(page);
            await settle(page);
            await buildPlugins(page);
            await settle(page);
            // Every mount announces its theme: that toast holds seven listeners until it closes.
            await toastsGone(page);
            // Beside the requests in flight, as in `71-mount-remount`: their `abort` listeners
            // read the network at that instant, not what the page holds.
            counts.push(await liveListenersBesideRequests(page));
        }

        // Judged on the series, as in `71-mount-remount`: a leak drifts, jitter does not.
        // The whole series, the first cycle included: with the notifications gone, ten runs under
        // load read the same number at every cycle.
        const JITTER = 2;
        const first = counts[0] ?? 0;
        expect(first, "listener probe observed nothing — it is not wired").toBeGreaterThan(50);
        expect(
            Math.max(...counts) - Math.min(...counts),
            `live listeners drifted across ${CYCLES} cycles: ${counts.join(", ")}`
        ).toBeLessThanOrEqual(JITTER);
        console.info(
            `[remount-plugins] live listeners over ${CYCLES} cycles: ${counts.join(", ")}`
        );
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("a position being shared is no longer sent once the application is unmounted", async ({
        browser,
    }) => {
        test.setTimeout(180_000);
        const context = await browser.newContext({
            baseURL: baseURL("full"),
            ignoreHTTPSErrors: true,
            permissions: ["geolocation"],
            geolocation: HERE,
        });
        await pinBenchProfile(context, REFERENCE_PROFILE);
        let posts = 0;
        await context.route(`${SHARE_ENDPOINT}**`, (route) => {
            posts += 1;
            return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
        });
        const page = await context.newPage();
        try {
            await installSignals(page);
            await installTimerProbe(page);
            await bootPage(page);
            await mountAndWait(page);
            await settle(page);

            await page.evaluate(
                async ({ endpoint, here }) => {
                    const gl = (window as SpecWin).GeoLeaf;
                    const original = gl.Config.get.bind(gl.Config);
                    const cfg = {
                        enabled: true,
                        mode: "manual",
                        transport: "http",
                        endpoint,
                        intervalMs: 500,
                        minDistanceM: 0,
                        showButton: true,
                        receive: { enabled: false },
                    };
                    gl.Config.get = (k: string, d?: unknown) =>
                        k === "modules.position-share" ? cfg : original(k, d);
                    await gl.plugins.load("position-share");
                    // ⚠️ The seam the emitter reads answers « active » FOR EVER, the unmounted
                    // application included: what is measured is the loop itself, in the worst
                    // case — a watch still running when the application goes.
                    const geo = gl.Geolocation;
                    gl.Geolocation = {
                        ...geo,
                        getState: () => ({
                            active: true,
                            watchId: 1,
                            userPosition: {
                                lat: here.latitude,
                                lng: here.longitude,
                                timestamp: Date.now(),
                            },
                        }),
                    };
                    gl.PositionShare.start();
                },
                { endpoint: SHARE_ENDPOINT, here: HERE }
            );
            await expect.poll(() => posts, { timeout: 15_000 }).toBeGreaterThan(1);
            expect((await pluginState(page)).positionBadges, "the badge says it is sharing").toBe(
                1
            );

            await unmount(page);
            const after = posts;
            await page.waitForTimeout(4000);

            expect(posts - after, "positions sent after unmount()").toBe(0);
            expect(
                await page.evaluate(() => (window as SpecWin).GeoLeaf.PositionShare.isEmitting())
            ).toBe(false);
            const gone = await pluginState(page);
            expect(gone.positionBadges).toBe(0);
            expect(gone.intervals).toBe(0);
        } finally {
            await context.close();
        }
    });

    test("a configured connector keeps its session, and the next map gets its request hook", async ({
        context,
        page,
    }) => {
        test.setTimeout(180_000);
        await askForConnector(context);
        await context.route(`${CONNECTOR_BASE}/**`, (route) =>
            route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
        );
        await installSignals(page);
        await installTimerProbe(page);
        await bootPage(page);
        await mountAndWait(page);
        await settle(page);

        await page.evaluate(async (base) => {
            const w = window as SpecWin;
            await w.GeoLeaf.plugins.load("connector");
            // Not awaited: with no stored session it waits on a login nobody gives.
            void Promise.resolve(
                w.GeoLeaf.Connector.configure({
                    baseUrl: base,
                    auth: { endpoint: `${base}/login`, ui: false },
                })
            ).catch(() => {});
        }, CONNECTOR_BASE);
        await expect
            .poll(async () => (await pluginState(page)).requestHook, { timeout: 15_000 })
            .toBe(true);
        expect((await pluginState(page)).fetchReplaced, "configure() replaced fetch").toBe(true);

        await unmount(page);
        const gone = await pluginState(page);
        // THE DECISION: the session is the host's, an unmount does not give `fetch` back.
        expect(gone.fetchReplaced, "window.fetch after unmount()").toBe(true);
        expect(gone.functions, "functions left after unmount()").toBe(0);

        await mountAndWait(page);
        await settle(page);
        const back = await pluginState(page);
        expect(back.fetchReplaced).toBe(true);
        expect(back.requestHook, "the request hook on the map of the next application").toBe(true);
        expect((await menu(page)).settings, "the account of the next application").toContain(
            "connector.account"
        );
    });

    test("a plugin loaded after the boot is torn down too — geocoding, its preload emptied", async ({
        browser,
    }) => {
        test.setTimeout(180_000);
        // The service worker is blocked: a request it serves is not seen by the route below.
        const context = await browser.newContext({
            baseURL: baseURL("full"),
            ignoreHTTPSErrors: true,
            serviceWorkers: "block",
        });
        await pinBenchProfile(context, REFERENCE_PROFILE);
        // The application preloads the plugin at boot whenever its profile enables it: the late
        // path does not exist as shipped. Its preload gets an EMPTY module, and the real bundle
        // is evaluated below under another URL — a module is cached by its URL.
        // ⚠️ The preload asks for the bundle with its content token (`?v=`): the pattern takes
        // it with or without one, and stops there — `?late`, below, must reach the real file.
        let emptied = 0;
        await context.route(/\/dist\/geoleaf-geocoding\.plugin\.js(\?v=[0-9a-f]+)?$/, (route) => {
            emptied += 1;
            return route.fulfill({
                status: 200,
                contentType: "text/javascript",
                body: "export {};",
            });
        });
        const page = await context.newPage();
        try {
            await installSignals(page);
            await installTimerProbe(page);
            await bootPage(page);
            await mountAndWait(page);
            await settle(page);
            expect(emptied, "the preload was intercepted").toBeGreaterThan(0);
            expect(
                await page.evaluate(() => typeof (window as SpecWin).GeoLeaf.Geocoding),
                "the plugin is not loaded yet"
            ).toBe("undefined");

            // Nothing is returned: a module namespace does not cross the evaluation boundary.
            await page.evaluate(
                async (url) => {
                    await import(url);
                },
                `${baseURL("full")}/dist/geoleaf-geocoding.plugin.js?late`
            );
            await expect(page.locator(".gl-geocoding-field")).toHaveCount(1, { timeout: 15_000 });

            await unmount(page);
            expect((await pluginState(page)).geocodingControls, "after unmount()").toBe(0);

            await mountAndWait(page);
            await expect(page.locator(".gl-geocoding-field")).toHaveCount(1, { timeout: 15_000 });
        } finally {
            await context.close();
        }
    });

    test("realtime-layer loaded after the boot stops polling with the application, and restarts ONCE", async ({
        browser,
    }) => {
        test.setTimeout(180_000);
        // 🛑 MEASURED BEFORE THE FIX, by this very technique: its module was registered only
        // before the first boot, so loaded late the plugin heard no unmount. Over nine seconds
        // at a two-second interval the feed was requested 4 times AFTER `unmount()` — for a
        // layer that no longer existed — and 9 times after the next `mount()`: a second set of
        // sources beside the first. After the fix: 0, then 4.
        const LAYER = layerWith({ live: true }, "une couche lue en direct");
        const feed = LAYER.data?.realtime?.url;
        if (!feed) throw new Error("la couche lue en direct ne déclare pas son flux");
        const INTERVAL_MS = 2000;
        const WINDOW_MS = 9000;
        const context = await browser.newContext({
            baseURL: baseURL("full"),
            ignoreHTTPSErrors: true,
            serviceWorkers: "block",
        });
        await pinBenchProfile(context, REFERENCE_PROFILE);
        let emptied = 0;
        // With or without its content token, and nothing else — see the geocoding case above.
        await context.route(
            /\/dist\/geoleaf-realtime-layer\.plugin\.js(\?v=[0-9a-f]+)?$/,
            (route) => {
                emptied += 1;
                return route.fulfill({
                    status: 200,
                    contentType: "text/javascript",
                    body: "export {};",
                });
            }
        );
        // The shipped interval is a minute: shortened, so a window of seconds can count.
        const rewritten = await rewriteBundle(context, (bundle) => {
            const realtime = bundleLayer(bundle, LAYER).data?.realtime as
                { intervalMs?: number } | undefined;
            if (!realtime)
                throw new Error(`le bundle ne porte plus la couche temps réel \`${LAYER.id}\``);
            realtime.intervalMs = INTERVAL_MS;
        });
        // The feed is a route, counted: the subject is WHETHER it is asked, not what it answers.
        const asked: number[] = [];
        await context.route(`${new URL(feed).origin}/**`, (route) => {
            asked.push(Date.now());
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ type: "FeatureCollection", features: [] }),
            });
        });
        const page = await context.newPage();
        /** How many times the feed is asked over the next window. */
        const askedOverWindow = async (): Promise<number> => {
            const from = Date.now();
            await page.waitForTimeout(WINDOW_MS);
            return asked.filter((at) => at >= from).length;
        };
        try {
            await installSignals(page);
            await bootPage(page);
            await mountAndWait(page);
            expect(emptied, "the preload was intercepted").toBeGreaterThan(0);
            expect(rewritten.served, "le bundle servi n'a pas été réécrit").toBeGreaterThan(0);
            expect(
                await page.evaluate(() => typeof (window as EarlySpecWin).GeoLeaf?.RealtimeLayer),
                "the plugin is not loaded yet"
            ).toBe("undefined");

            await page.evaluate(
                async ({ url, layer }) => {
                    await import(url);
                    (window as SpecWin).GeoLeaf.RealtimeLayer.start(layer);
                },
                {
                    url: `${baseURL("full")}/dist/geoleaf-realtime-layer.plugin.js?late`,
                    layer: LAYER.id,
                }
            );
            // The witness: the source polls, at about the interval — else nothing below is a
            // measure of a source that stopped.
            const mounted = await askedOverWindow();
            expect(mounted, "the late-loaded source does not poll").toBeGreaterThanOrEqual(3);

            await unmount(page);
            // One request may be in flight at the unmount; the window is counted after it.
            await page.waitForTimeout(1500);
            expect(
                await askedOverWindow(),
                "the feed is still polled after unmount(), for a layer that is gone"
            ).toBe(0);

            await mountAndWait(page);
            const again = await askedOverWindow();
            expect(again, "the sources did not start again on the next map").toBeGreaterThanOrEqual(
                3
            );
            // One set, not two: twice the rate is what a second set beside the first gave.
            expect(again, "a second set of sources polls beside the first").toBeLessThanOrEqual(
                mounted + 2
            );
        } finally {
            await context.close();
        }
    });

    // 🛑 MEASURED BEFORE THE FIX, under both hosts: the plugin removes its pane at the unmount,
    // then the host that had adopted it — torn down after the plugin — handed its moved nodes
    // back to their original parent without checking that it still held them. The pane was back
    // in `<body>` after `unmount()`, the SAME element, and the next opening built a second one
    // beside it. The defect was the host's: any hosted pane its plugin removes was in that case.
    for (const host of [
        {
            name: "the sheet of a phone",
            viewport: { width: 412, height: 839 },
            within: '[data-gl-layout="narrow"] > .gl-shell__pane--left',
        },
        {
            name: "the pane beside the map",
            viewport: { width: 1600, height: 900 },
            within: '[data-gl-layout="wide"] > .gl-shell__pane--left',
        },
    ]) {
        test(`a pane its plugin removed is not brought back by ${host.name} — routing`, async ({
            browser,
        }) => {
            test.setTimeout(180_000);
            const context = await browser.newContext({
                baseURL: baseURL("full"),
                ignoreHTTPSErrors: true,
                viewport: host.viewport,
            });
            await pinBenchProfile(context, REFERENCE_PROFILE);
            const page = await context.newPage();
            const pageErrors: string[] = [];
            page.on("pageerror", (e) => pageErrors.push(e.message));
            /** Opens the itinerary pane and reads where its roots sit. */
            const openRouting = async (): Promise<{ panes: number; hosted: number }> => {
                await openPane(page, "routing.panel", "routing");
                await expect(page.locator(".gl-routing-panel")).not.toHaveCount(0, {
                    timeout: 20_000,
                });
                return page.evaluate(
                    (within) => ({
                        panes: document.querySelectorAll(".gl-routing-panel").length,
                        hosted: document.querySelectorAll(`${within} .gl-routing-panel`).length,
                    }),
                    host.within
                );
            };
            try {
                await installSignals(page);
                await installTimerProbe(page);
                await bootPage(page);
                await mountAndWait(page);
                await settle(page);

                // The witness: ONE pane, and it is THIS host that holds it — else the test would
                // pass on the other host, whatever this one does.
                expect(await openRouting(), `the pane is open in ${host.name}`).toEqual({
                    panes: 1,
                    hosted: 1,
                });

                await unmount(page);
                await expect(
                    page.locator(".gl-routing-panel"),
                    "the pane its plugin removed is back in the page"
                ).toHaveCount(0);

                await mountAndWait(page);
                await settle(page);
                expect(await page.locator(".gl-routing-panel").count(), "after mount()").toBe(0);
                expect(await openRouting(), "the next opening builds ONE pane").toEqual({
                    panes: 1,
                    hosted: 1,
                });
                expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
            } finally {
                await context.close();
            }
        });
    }

    test("a guidance session ends with the application, and is not resumed", async ({ page }) => {
        test.setTimeout(180_000);
        // 🛑 MEASURED BEFORE THE FIX: the plugin registered no lifecycle module. After
        // `unmount()` the banner was still in the page, one position watch and one wake lock
        // were still held, and the session followed positions for a map that was gone.
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await installTimerProbe(page);
        await installGuidanceProbe(page);
        await bootPage(page);
        await mountAndWait(page);
        await settle(page);

        await startGuidance(page);
        // The witness: there IS a session, and it holds what the test says it gives back.
        await expect
            .poll(() => guidance(page), { timeout: 15_000 })
            .toEqual({ banners: 1, guiding: true, watches: 1, wakeLocks: 1 });

        await unmount(page);
        await expect
            .poll(() => guidance(page), {
                timeout: 5_000,
                message: "the session outlived its application",
            })
            .toEqual({ banners: 0, guiding: false, watches: 0, wakeLocks: 0 });

        await mountAndWait(page);
        await settle(page);
        expect(await guidance(page), "the next mount resumed the session").toEqual({
            banners: 0,
            guiding: false,
            watches: 0,
            wakeLocks: 0,
        });

        // And guidance WORKS on the next application: the banner sits in the new map.
        await startGuidance(page);
        await expect
            .poll(() => guidance(page), { timeout: 15_000 })
            .toEqual({ banners: 1, guiding: true, watches: 1, wakeLocks: 1 });
        expect(
            await page.evaluate(() => {
                const w = window as SpecWin;
                const container = w.GeoLeaf.Core.getMap().getNativeMap().getContainer();
                return container.querySelectorAll(".gl-nav-banner").length;
            }),
            "the banner sits in the container of the new map"
        ).toBe(1);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("the offline window closes with the application, and its listeners come back", async ({
        page,
    }) => {
        test.setTimeout(240_000);
        // 🛑 MEASURED BEFORE THE FIX: open at `unmount()`, the window stayed over the page — and
        // over the next application —, with some thirty listeners.
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await installTimerProbe(page);
        await installListenerProbe(page);
        await bootPage(page);
        await mountAndWait(page);
        await settle(page);

        // ⚠️ The listeners of the PAGE, not every live one: the requests a map had in flight when
        // it went each hold an `abort` listener for a while, and that count fell by twelve
        // between two cycles of this very test — on nothing the window does.
        /** Two equal readings, 500 ms apart: the window keeps rendering after it shows. */
        const settledListeners = async (): Promise<number> => {
            await toastsGone(page);
            let previous = -1;
            for (let i = 0; i < 40; i++) {
                const current = await livePageListeners(page);
                if (current === previous) return current;
                previous = current;
                await page.waitForTimeout(500);
            }
            throw new Error("the live listeners never settled");
        };

        // The reference: what an unmounted application leaves when the window was NEVER opened.
        const idle = [await settledListeners()];
        await unmount(page);
        const bare = await settledListeners();
        await mountAndWait(page);
        await settle(page);
        idle.push(await settledListeners());

        const CYCLES = 3;
        const open: number[] = [];
        const gone: number[] = [];
        for (let i = 1; i <= CYCLES; i++) {
            await openPane(page, "offline-ui.cache");
            await expect(page.locator("#gl-cache-panel")).toBeVisible({ timeout: 20_000 });
            open.push(await settledListeners());
            await unmount(page);
            await expect(
                page.locator("#gl-cache-panel"),
                "the window of the unmounted application is still in the page"
            ).toHaveCount(0);
            gone.push(await settledListeners());
            await mountAndWait(page);
            await settle(page);
            expect(await page.locator("#gl-cache-panel").count(), "after mount()").toBe(0);
            idle.push(await settledListeners());
        }

        const JITTER = 2;
        const report = `idle ${idle.join(", ")} · window open ${open.join(", ")} · unmounted ${gone.join(", ")} (never opened: ${bare})`;
        // The witness: an open window DOES hold listeners — else « they come back » says nothing.
        expect(
            (open[0] ?? 0) - (idle[1] ?? 0),
            `an open window holds no listener: ${report}`
        ).toBeGreaterThan(20);
        for (const left of gone) {
            expect(
                Math.abs(left - bare),
                `an application unmounted with its window open leaves listeners: ${report}`
            ).toBeLessThanOrEqual(JITTER);
        }
        expect(
            Math.max(...idle) - Math.min(...idle),
            `the listeners of an idle application drift: ${report}`
        ).toBeLessThanOrEqual(JITTER);
        console.info(`[remount-plugins] offline window over ${CYCLES} cycles: ${report}`);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });
    test("a socket the host opened stays open across a remount — a decision, asserted as such", async ({
        browser,
    }) => {
        test.setTimeout(180_000);
        // Not a defect waiting for its fix: the connection is opened by the host
        // (`GeoLeaf.Ws.init()`), like the session of the connector, and belongs to the page. What
        // is asserted is that the decision HOLDS — one socket, never opened again, and a message
        // still reaches its subscriber on the next application. A plugin that came to register a
        // teardown would turn this test red, and that is its job.
        const context = await browser.newContext({
            baseURL: baseURL("full"),
            ignoreHTTPSErrors: true,
        });
        await pinBenchProfile(context, REFERENCE_PROFILE);
        const served: WebSocketRoute[] = [];
        await context.routeWebSocket(WS_URL, (socket) => {
            served.push(socket);
            socket.onMessage((message) => {
                try {
                    if ((JSON.parse(String(message)) as { type?: string }).type === "ping") {
                        socket.send(JSON.stringify({ type: "pong" }));
                    }
                } catch {
                    /* not JSON: nothing to answer */
                }
            });
        });
        const page = await context.newPage();
        /** What the page holds of the connection. */
        const connection = () =>
            page.evaluate(() => {
                const w = window as SpecWin;
                return {
                    state: w.GeoLeaf.Ws.state,
                    subscriptions: w.GeoLeaf.Ws.getSubscriptions(),
                    received: w.__glReceived,
                };
            });
        /** Sends one message on the subscribed channel, from the server side. */
        const push = (): void =>
            served[0]?.send(JSON.stringify({ channel: "t", payload: { n: 1 } }));
        try {
            await installSignals(page);
            await installTimerProbe(page);
            await bootPage(page);
            await mountAndWait(page);
            await settle(page);

            await page.evaluate(async (url) => {
                const w = window as SpecWin;
                await w.GeoLeaf.plugins.load("websocket");
                await w.GeoLeaf.Ws.init({
                    transport: "native-ws",
                    url,
                    reconnect: { initialDelayMs: 50, maxRetries: 5 },
                });
                w.__glReceived = 0;
                w.GeoLeaf.Ws.subscribe("t", () => (w.__glReceived += 1));
            }, WS_URL);
            // The witness: the channel delivers — else « still delivers » below says nothing.
            push();
            await expect
                .poll(connection, { timeout: 15_000 })
                .toEqual({ state: "connected", subscriptions: ["t"], received: 1 });

            await unmount(page);
            push();
            await expect
                .poll(connection, { timeout: 15_000 })
                .toEqual({ state: "connected", subscriptions: ["t"], received: 2 });

            await mountAndWait(page);
            await settle(page);
            push();
            await expect
                .poll(connection, { timeout: 15_000 })
                .toEqual({ state: "connected", subscriptions: ["t"], received: 3 });
            expect(served.length, "the socket was opened again").toBe(1);

            // And the gesture that DOES close it is the host's.
            await page.evaluate(() => (window as SpecWin).GeoLeaf.Ws.destroy());
            expect((await connection()).state).toBe("disconnected");
        } finally {
            await context.close();
        }
    });
});
