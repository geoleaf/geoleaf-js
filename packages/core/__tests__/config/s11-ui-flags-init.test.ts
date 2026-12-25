/**
 * Config-contract Phase C / C2 — B3 ui.json: ui.* flags resolved by
 * CoreMapModule/SharedModule/UIModule (formerly orchestrated by app/init.ts,
 * since removed: it was a legacy test-only facade
 * that just delegated to these same module classes).
 *
 * Observed at the GeoLeaf.init() seam + the populated GeoLeaf module stubs:
 *   - ui.theme              → GeoLeaf.init({ ui: { theme }}) (core-map.module.ts)
 *   - modules.permalink.{enabled,mode} → GeoLeaf.Permalink.init(cfg) (core-map.module.ts, opt-out, S13)
 *   - modules.filter.enabled → hides #gl-filter-toggle when false (ui.module.ts #13)
 *   - ui.showLayerManager / showCoordinates → gated inside the 'geoleaf:app:ready'
 *     deferred-UI listener (legend init migrated to LegendLifecycle — S10/F1)
 *
 * Mirrors the s10-root-map seam harness (file-local hoisted mocks). The deferred
 * listener is captured via an addEventListener spy and invoked directly, so that
 * listeners from earlier `run()` calls cannot fire on a shared dispatch.
 * Inventory B3.
 */

import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import { makeFakeMap, populateInitGeoLeaf, stubPerformance } from "./_helpers/config-harness.js";
import type { FakeMap, PopulatedInitGeoLeaf } from "./_helpers/config-harness.js";

// ─── vi.hoisted: mocks available before static imports (module classes capture _g) ──
const mocks = vi.hoisted(() => {
    const AppLog = { log: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn() };
    const GeoLeaf = {
        _app: { AppLog, checkPlugins: vi.fn(), showNotification: vi.fn().mockReturnValue(true) },
    };
    return {
        GeoLeaf,
        padBounds: vi.fn((bounds, margin) => ({ __padded: true, margin, src: bounds })),
        initBasemaps: vi.fn(),
        // ⚠️ An `initPOI: vi.fn()` lived here and the `vi.mock("init-features.js")`
        // factory below DECLARED it as a module export. `init-features.ts`
        // only exports `initBasemaps`, `initGeoJSON` and `initUIPanels` — the
        // POI subsystem is long dissolved. The double attested a nonexistent
        // export, and nothing asserted it.
        initGeoJSON: vi.fn(),
        initUIPanels: vi.fn(),
        initI18n: vi.fn(),
    };
});

vi.mock("../../src/utils/general/geoleaf-global.js", () => ({
    ensureGeoLeaf: () => mocks.GeoLeaf,
    getGeoLeaf: () => mocks.GeoLeaf,
}));
vi.mock("../../src/app/init-features.js", () => ({
    initBasemaps: mocks.initBasemaps,
    initGeoJSON: mocks.initGeoJSON,
    initUIPanels: mocks.initUIPanels,
}));
vi.mock("../../src/kernel/map/map-container.js", () => ({
    padBounds: mocks.padBounds,
}));
vi.mock("../../src/utils/i18n/i18n.js", () => ({
    initI18n: mocks.initI18n,
    getLabel: vi.fn((key) => key),
}));
// Logic migrated from initApp() → CoreMapModule/SharedModule/UIModule directly
import { CoreMapModule } from "../../src/app/boot-modules/core-map.module.ts";
import { SharedModule } from "../../src/app/boot-modules/shared.module.ts";
import { UIModule } from "../../src/app/boot-modules/ui.module.ts";
import { CapabilityRegistry } from "../../src/kernel/api/capability-registry.js";

// Typed view: the stubs `populateInitGeoLeaf` writes appear on the namespace once it ran.
const GeoLeaf = mocks.GeoLeaf as typeof mocks.GeoLeaf & Partial<PopulatedInitGeoLeaf>;

/** Return `v`, throwing when it is absent — as the property read that follows did in JS. */
function present<T>(v: T | null | undefined): T {
    if (v === undefined || v === null) throw new TypeError("expected a value, got " + String(v));
    return v;
}
const VALID_MAP = {
    bounds: [
        [43, 1],
        [44, 2],
    ],
    initialMaxZoom: 10,
};

describe("config B3 — ui.* flags (boot module sequence seam)", () => {
    let fakeMap: FakeMap;
    let appReadyHandler: unknown; // the latest captured 'geoleaf:app:ready' deferred-UI listener
    const realAddEventListener = document.addEventListener.bind(document);

    beforeEach(() => {
        vi.clearAllMocks();
        Object.keys(GeoLeaf).forEach((k) => {
            if (k !== "_app") delete (GeoLeaf as Record<string, unknown>)[k];
        });
        appReadyHandler = null;
        // Capture UIModule's deferred-UI listener instead of registering it, so it
        // never accumulates on `document` across runs.
        vi.spyOn(document, "addEventListener").mockImplementation((type, handler, opts) => {
            if (type === "geoleaf:app:ready") {
                appReadyHandler = handler;
                return;
            }
            return realAddEventListener(type, handler, opts);
        });
        fakeMap = makeFakeMap();
        document.body.innerHTML = "";
        const loader = document.createElement("div");
        loader.id = "gl-loader";
        document.body.appendChild(loader);
        stubPerformance();
    });

    afterEach(() => vi.restoreAllMocks());

    /** Run the boot module sequence with the given ui config; return the GeoLeaf.init() arg. */
    async function run(
        ui: Record<string, unknown>,
        overrides: Record<string, unknown> = {},
        extraCfg: Record<string, unknown> = {}
    ) {
        populateInitGeoLeaf(GeoLeaf, fakeMap, overrides);
        const cfg = { map: { ...VALID_MAP }, ui, ...extraCfg };
        new CoreMapModule().init(null as never, cfg as never);
        new SharedModule().init(null as never, cfg as never);
        await new UIModule().init(null as never, cfg as never);
        return present(GeoLeaf.init).mock.calls[0]?.[0];
    }

    // ── ui.theme ──────────────────────────────────────────────────────────────
    describe("ui.theme", () => {
        it("theme → GeoLeaf.init({ ui: { theme }})", async () => {
            const initArg = await run({ theme: "dark" });
            expect(initArg.ui.theme).toBe("dark");
        });
        it("absent → the boot invents NO theme — the UI orchestrator resolves it", async () => {
            // The boot used to pass "light" here, a value the user never saw: `UI.init()` runs
            // right after and applies `ui.theme ?? "auto"`, which follows the system. A test
            // pinning "light" was green on a default nobody could observe.
            const initArg = await run({});
            expect(initArg.ui.theme).toBeUndefined();
        });
    });

    // ── map.target / map.id — the container the boot hands to GeoLeaf.init() ──
    describe("map.target, map.id", () => {
        /** The `map.target` the boot passes to `GeoLeaf.init()` for a given `map` block. */
        async function target(mapExtra: Record<string, unknown>) {
            populateInitGeoLeaf(GeoLeaf, fakeMap, {});
            const cfg = { map: { ...VALID_MAP, ...mapExtra }, ui: {} };
            new CoreMapModule().init(null as never, cfg as never);
            return present(GeoLeaf.init).mock.calls[0]?.[0]?.map?.target;
        }

        it("`target` names the container", async () => {
            expect(await target({ target: "carte" })).toBe("carte");
        });
        it("`id` is its alias, read when `target` is absent", async () => {
            expect(await target({ id: "carte" })).toBe("carte");
        });
        it("`target` wins over `id`", async () => {
            expect(await target({ target: "a", id: "b" })).toBe("a");
        });
        it("absent → `geoleaf-map`", async () => {
            expect(await target({})).toBe("geoleaf-map");
        });
    });

    // ── modules.permalink.{enabled,mode} (migrated from ui.permalink — opt-out) ──
    describe("modules.permalink", () => {
        it("enabled → Permalink.init called with the config (incl. mode)", async () => {
            const Permalink = { init: vi.fn(), readAndStore: vi.fn() };
            await run(
                {},
                { Permalink },
                { modules: { permalink: { enabled: true, mode: "query" } } }
            );
            expect(Permalink.init).toHaveBeenCalledWith(
                expect.objectContaining({ enabled: true, mode: "query" })
            );
            expect(Permalink.readAndStore).toHaveBeenCalled();
        });
        it("enabled:false → Permalink.init NOT called (opt-out disable)", async () => {
            const Permalink = { init: vi.fn(), readAndStore: vi.fn() };
            await run({}, { Permalink }, { modules: { permalink: { enabled: false } } });
            expect(Permalink.init).not.toHaveBeenCalled();
        });
        it("absent → Permalink.init called (opt-out default on)", async () => {
            const Permalink = { init: vi.fn(), readAndStore: vi.fn() };
            await run({}, { Permalink });
            expect(Permalink.init).toHaveBeenCalled();
        });
    });

    // ── modules.filter.enabled (was ui.showFilterPanel — migrated S5) ──────────
    describe("modules.filter.enabled", () => {
        it("false → #gl-filter-toggle hidden", async () => {
            const toggle = document.createElement("button");
            toggle.id = "gl-filter-toggle";
            document.body.appendChild(toggle);
            await run({}, {}, { modules: { filter: { enabled: false } } });
            expect(toggle.style.display).toBe("none");
        });
    });

    // ── What UIModule builds itself: the UI subsystem, the filter chrome, the cache button ──
    describe("UIModule — sous-système d'interface, filtre et bouton de cache", () => {
        const el = (tag: string, id: string): HTMLElement => {
            const element = document.createElement(tag);
            element.id = id;
            document.body.appendChild(element);
            return element;
        };
        const uiInitArg = (): Record<string, unknown> =>
            present(GeoLeaf.UI).init.mock.calls[0]?.[0] as Record<string, unknown>;

        afterEach(() => CapabilityRegistry._reset());

        it("UI.init reçoit la carte, la configuration et le conteneur `.gl-main`", async () => {
            const main = document.createElement("main");
            main.className = "gl-main";
            document.body.appendChild(main);
            el("div", "geoleaf-map");
            await run({});
            // Identity, not shape: two empty elements match each other structurally.
            expect(uiInitArg()["map"]).toBe(fakeMap);
            expect(uiInitArg()["mapContainer"]).toBe(main);
            expect(uiInitArg()["config"]).toMatchObject({ map: VALID_MAP });
        });

        it("sans `.gl-main`, le conteneur est la cible de la carte : `target`, sinon `geoleaf-map`", async () => {
            const byDefault = el("div", "geoleaf-map");
            await run({});
            expect(uiInitArg()["mapContainer"]).toBe(byDefault);

            vi.clearAllMocks();
            const named = el("div", "carte");
            populateInitGeoLeaf(GeoLeaf, fakeMap);
            const cfg = { map: { ...VALID_MAP, target: "carte" }, ui: {} };
            new CoreMapModule().init(null as never, cfg as never);
            await new UIModule().init(null as never, cfg as never);
            expect(uiInitArg()["mapContainer"]).toBe(named);
        });

        it("UI.init qui lève n'arrête pas le démarrage : le bouton de cache est initialisé", async () => {
            const UI = { ...populateInitGeoLeaf({}, fakeMap).UI };
            UI.init = vi.fn(() => {
                throw new Error("boom");
            });
            await run({}, { UI });
            expect(mocks.GeoLeaf._app.AppLog.warn).toHaveBeenCalled();
            expect(UI.CacheButton.init).toHaveBeenCalled();
        });

        it("le bouton de cache reçoit la carte et la configuration ; s'il lève, les fonds sont initialisés", async () => {
            await run({});
            const call = present(GeoLeaf.UI).CacheButton.init.mock.calls[0];
            expect(call?.[0]).toBe(fakeMap);
            expect(call?.[1]).toMatchObject({ map: VALID_MAP });

            vi.clearAllMocks();
            const UI = { ...populateInitGeoLeaf({}, fakeMap).UI };
            UI.CacheButton = {
                init: vi.fn(() => {
                    throw new Error("boom");
                }),
            };
            await run({}, { UI });
            expect(mocks.initBasemaps).toHaveBeenCalled();
        });

        it("filtre servi : le bouton et le panneau de la page restent visibles", async () => {
            CapabilityRegistry.register({
                id: "filter",
                gate: { configPath: "modules.filter.enabled", enableWhenAbsent: true },
            });
            const toggle = el("button", "gl-filter-toggle");
            const panel = el("div", "gl-filter-panel");
            await run({});
            expect(toggle.style.display).toBe("");
            expect(panel.style.display).toBe("");
        });

        it("filtre non servi : le panneau est masqué avec son bouton", async () => {
            const toggle = el("button", "gl-filter-toggle");
            const panel = el("div", "gl-filter-panel");
            await run({}, {}, { modules: { filter: { enabled: false } } });
            expect(toggle.style.display).toBe("none");
            expect(panel.style.display).toBe("none");
        });
    });

    // ── ui.showLayerManager / showCoordinates (deferred UI) ───────────────────
    describe("deferred UI flags (geoleaf:app:ready)", () => {
        async function runDeferred(ui: Record<string, unknown>) {
            appReadyHandler = null;
            await run(ui);
            if (typeof appReadyHandler === "function") appReadyHandler();
        }

        it("showLayerManager not false → LayerManager.init called; false → not called", async () => {
            await runDeferred({ showLayerManager: true });
            expect(present(GeoLeaf.LayerManager).init).toHaveBeenCalled();
            vi.clearAllMocks();
            await runDeferred({ showLayerManager: false });
            expect(present(GeoLeaf.LayerManager).init).not.toHaveBeenCalled();
        });

        // showCoordinates test removed: the coordinates readout is now the in-core
        // `coordinates` capability (gated via CapabilityRegistry + CoordinatesLifecycle
        // on app:ready), no longer gated here. Covered by __tests__/capabilities/coordinates/.
    });
});
