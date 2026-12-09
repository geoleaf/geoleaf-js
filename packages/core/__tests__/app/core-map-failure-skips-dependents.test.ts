/**
 * Witness — a map that could not be built stops what depends on the map, and only that.
 *
 * ## What this file pins
 *
 * `core-map` used to signal its failure (`failBoot`) and RETURN: for the registry it had started,
 * so every module after it ran on a map that did not exist. Measured in Chromium on `deploy-full`,
 * `maplibregl.Map` forced to throw: `geojson` loaded the profile's layers, the theme applier
 * loaded them again (its layer registry was cold), and each of the nine data files was requested
 * twice — eighteen requests for a boot that had already failed, every one ending on « MapLibre
 * adapter not available ». `geolocation` and `map-access` threw « map is not ready » on top.
 *
 * `CoreMapModule.init` now throws `SignalledBootFailure` once the failure is signalled, and the
 * boot answers it with `"continue"`: the registry skips the modules that depend on `core-map`,
 * directly or not, and starts the others. The failure is signalled once, never again as a
 * module failure.
 *
 * The registry is the REAL one, `core-map` is the REAL module; the modules around it are stubs
 * that record whether they started. Seen RED on the module that returned: `geojson`, `ui` and the
 * capability below `geojson` all started.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const { bootWithPreset } = await import("../../src/app/boot-core.ts");
const { ModuleRegistry } = await import("../../src/app/module-registry.ts");
const { CoreMapModule } = await import("../../src/app/boot-modules/core-map.module.ts");
const { SignalledBootFailure } = await import("../../src/app/boot-failure.ts");
const { ensureGeoLeaf } = await import("../../src/utils/general/geoleaf-global.ts");

type Preset = Parameters<typeof bootWithPreset>[0];
type Ctx = Parameters<typeof bootWithPreset>[1];

const PRESET = { id: "core-map-failure", capabilities: [] } as unknown as Preset;

const GeoLeafGlobal = ensureGeoLeaf() as unknown as Record<string, unknown>;
const savedApp = GeoLeafGlobal["_app"];

/** A lifecycle module stub that records whether it started. */
function stub(id: string, dependencies: string[]) {
    return { id, dependencies, init: vi.fn(), destroy: vi.fn() };
}

const disposers: (() => void)[] = [];

/** Collects the details of every `name` event until the test ends. */
function listen(name: string): unknown[] {
    const details: unknown[] = [];
    const handler = (event: Event) => details.push((event as CustomEvent).detail);
    document.addEventListener(name, handler);
    disposers.push(() => document.removeEventListener(name, handler));
    return details;
}

/**
 * Boots a profile with no map extent — `core-map` fails before building anything — on a real
 * registry holding the real `core-map` and stubs around it.
 */
async function bootWithoutMap() {
    const AppLog = { log: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const app = { AppLog, getProfilesBasePath: () => "../profiles/", _appStarted: false };
    // `CoreMapLifecycle` reads its logger on the global namespace, not on the boot context.
    GeoLeafGlobal["_app"] = app;
    const modules = {
        config: stub("config", []),
        geojson: stub("geojson", ["config", "core-map"]),
        ui: stub("ui", ["config", "core-map", "geojson"]),
        capability: stub("capability", ["geojson"]),
        independent: stub("independent", ["config"]),
    };
    const registry = new ModuleRegistry();
    registry.register(modules.config);
    registry.register(new CoreMapModule());
    for (const id of ["geojson", "ui", "capability", "independent"] as const) {
        registry.register(modules[id]);
    }
    const GeoLeaf = {
        loadConfig: (opts: { onLoaded: (cfg: unknown) => void }) => {
            setTimeout(() => opts.onLoaded({ map: {} }), 0);
        },
        Config: { loadActiveProfileResources: vi.fn(() => Promise.resolve(null)) },
    };
    await bootWithPreset(PRESET, { GeoLeaf, app, registry } as unknown as Ctx);
    return { modules, registry, AppLog };
}

beforeEach(() => {
    document.body.replaceChildren();
});

afterEach(() => {
    while (disposers.length > 0) disposers.pop()?.();
    GeoLeafGlobal["_app"] = savedApp;
    document.body.replaceChildren();
});

describe("core-map failed — the modules that depend on the map never start", () => {
    it("🛑 geojson, ui and what depends on geojson are skipped; the others start", async () => {
        const { modules } = await bootWithoutMap();

        expect(modules.geojson.init).not.toHaveBeenCalled();
        expect(modules.ui.init).not.toHaveBeenCalled();
        expect(modules.capability.init).not.toHaveBeenCalled();
        expect(modules.config.init).toHaveBeenCalledTimes(1);
        expect(modules.independent.init).toHaveBeenCalledTimes(1);
    });

    it("the failure is signalled once, as the map's — never again as a module's", async () => {
        const failed = listen("geoleaf:boot:failed");
        const moduleFailed = listen("geoleaf:module:failed");

        await bootWithoutMap();

        expect(failed).toHaveLength(1);
        expect(failed[0]).toMatchObject({ reason: "map", phase: "map" });
        expect(moduleFailed).toHaveLength(0);
    });

    it("the registry reports core-map failed and its dependents skipped", async () => {
        const { registry } = await bootWithoutMap();

        const active = registry.getActiveModules().map((m: { id: string }) => m.id);
        expect(active).toEqual(expect.arrayContaining(["config", "independent"]));
        for (const id of ["core-map", "geojson", "ui", "capability"]) {
            expect(active).not.toContain(id);
        }
    });
});

describe("CoreMapModule — the thrown signal", () => {
    it("throws SignalledBootFailure when no map was built", () => {
        GeoLeafGlobal["_app"] = { AppLog: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } };

        expect(() => new CoreMapModule().init({} as never, { map: {} } as never)).toThrow(
            SignalledBootFailure
        );
    });
});
