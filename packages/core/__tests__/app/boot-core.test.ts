/**
 * Unit tests — app/boot-core.ts (presets build, S3).
 *
 * `bootWithPreset()` is the boot SEQUENCE, extracted from `boot.ts#startApp` and
 * parameterised by a preset manifest. Because it takes its collaborators through a
 * context bag instead of reaching for globals, it can be driven directly — no
 * `GeoLeaf.*` namespace to stand up, no B1→B11 chain to import. That is the point
 * of the extraction, and this file is what it buys.
 *
 * `boot.test.ts` still covers the module-eval half (the `GeoLeaf.boot()` facade, the
 * kernel registrations, the `?perf=1` latch), and `boot-golden-master.test.ts` remains
 * the 0-regression oracle over the real chain.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

/** Element `i` of `arr`; throws when absent, as the untyped read did on the next access. */
function at<T>(arr: readonly T[], i: number): T {
    const v = arr[i];
    if (v === undefined) throw new TypeError(`no element at index ${i}`);
    return v;
}
import type { Mock } from "vitest";

type Gate = { configPath: string; enableWhenAbsent: boolean };
type FakeInstaller = {
    declaration: { id: string; gate?: Gate };
    registerGlobals: Mock<(gl: Record<string, unknown>) => void>;
    createModule?: Mock<() => { id: string; dependencies: string[] }>;
};
type RegisteredModule = {
    id: string;
    isEnabled: () => boolean;
    init: (adapter: unknown, config: unknown) => Promise<void>;
};
type LoadOpts = {
    onLoaded: (cfg: unknown) => void;
    onError: (err: Error) => void;
    url?: string;
    config?: unknown;
    profileId?: string;
};
type LoadConfig = (opts: LoadOpts) => void;
type FakeGeoLeaf = {
    loadConfig?: LoadConfig;
    Config?: { loadActiveProfileResources: Mock };
    _beforeBootCallback?: unknown;
    [key: string]: unknown;
};
const perfWindow = window as Window & { __GEOLEAF_PERF__?: boolean };

const { bootWithPreset } = await import("../../src/app/boot-core.ts");
const { CapabilityRegistry } = await import("../../src/kernel/api/capability-registry.ts");

// ── Fixtures ──────────────────────────────────────────────────────────────────

/**
 * A minimal CapabilityInstaller.
 *
 * @param id Capability id.
 * @param opts.gate Declaration gate (absent → ungated → always enabled).
 * @param opts.withModule Whether the installer owns a lifecycle module.
 */
function makeInstaller(
    id: string,
    { gate, withModule = true }: { gate?: Gate; withModule?: boolean } = {}
) {
    const inst: FakeInstaller = {
        declaration: gate ? { id, gate } : { id },
        registerGlobals: vi.fn((gl: Record<string, unknown>) => {
            gl[`_${id}`] = true;
        }),
    };
    if (withModule) {
        inst.createModule = vi.fn(() => ({ id, dependencies: [] }));
    }
    return inst;
}

/** A recording stand-in for the kernel ModuleRegistry. */
function makeRegistry() {
    const registered: string[] = [];
    return {
        registered,
        register: vi.fn((m: RegisteredModule) => registered.push(m.id)),
        isInitialized: vi.fn(() => false),
        init: vi.fn(() => Promise.resolve()),
        getAll: vi.fn(() => registered.map((id) => ({ id }))),
    };
}

/**
 * Assembles a BootContext.
 *
 * @param opts.cfg Config resolved by `GeoLeaf.loadConfig` (the pre-merge baseCfg).
 * @param opts.profileCfg Config resolved by `Config.loadActiveProfileResources`.
 * @param opts.withConfig `false` → no `GeoLeaf.Config` at all (integrator without a profile).
 * @param opts.loadConfig `null` → `GeoLeaf.loadConfig` absent (early-return path).
 */
function makeCtx({
    cfg = {},
    profileCfg,
    withConfig = true,
    loadConfig,
}: {
    cfg?: unknown;
    profileCfg?: unknown;
    withConfig?: boolean;
    loadConfig?: LoadConfig | null;
} = {}) {
    const AppLog = { log: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const GeoLeaf: FakeGeoLeaf = {};

    if (loadConfig !== null) {
        GeoLeaf.loadConfig =
            loadConfig ?? ((opts: LoadOpts) => setTimeout(() => opts.onLoaded(cfg), 0));
    }
    if (withConfig) {
        GeoLeaf.Config = {
            loadActiveProfileResources: vi.fn(() =>
                Promise.resolve(profileCfg === undefined ? null : profileCfg)
            ),
        };
    }

    const registry = makeRegistry();
    const app = {
        AppLog,
        getProfilesBasePath: () => "../profiles/",
        _appStarted: false,
    };
    return { GeoLeaf, app, registry, AppLog };
}

const preset = (...capabilities: FakeInstaller[]) =>
    ({ id: "tourisme-full", capabilities }) as never;

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
    // CapabilityRegistry is a module singleton — declarations would leak between tests.
    CapabilityRegistry._reset();
    sessionStorage.clear();
});

afterEach(() => {
    delete perfWindow.__GEOLEAF_PERF__;
    vi.restoreAllMocks();
});

// ── Early returns ─────────────────────────────────────────────────────────────

describe("bootWithPreset — early returns", () => {
    it("aborts when GeoLeaf.loadConfig is absent", async () => {
        const ctx = makeCtx({ loadConfig: null });

        await bootWithPreset(preset(), ctx as never);

        expect(ctx.AppLog.error).toHaveBeenCalledWith(expect.stringContaining("loadConfig"));
        expect(ctx.registry.init).not.toHaveBeenCalled();
        expect(ctx.app._appStarted).toBe(false);
    });

    it("an admitted boot holds the flag: booted twice, the registry runs once", async () => {
        const ctx = makeCtx();

        await bootWithPreset(preset(), ctx as never);
        expect(ctx.app._appStarted).toBe(true);
        await bootWithPreset(preset(), ctx as never);

        expect(ctx.registry.init).toHaveBeenCalledTimes(1);
    });

    it("ignores a second boot call (double-boot guard)", async () => {
        const ctx = makeCtx();
        ctx.app._appStarted = true;

        await bootWithPreset(preset(), ctx as never);

        expect(ctx.AppLog.warn).toHaveBeenCalledWith(expect.stringContaining("already started"));
        expect(ctx.registry.init).not.toHaveBeenCalled();
    });

    it("aborts when loadConfig reports an error", async () => {
        const ctx = makeCtx({
            loadConfig: (opts: LoadOpts) => setTimeout(() => opts.onError(new Error("404")), 0),
        });

        await bootWithPreset(preset(), ctx as never);

        expect(ctx.AppLog.error).toHaveBeenCalledWith(
            expect.stringContaining("Error loading config"),
            expect.any(Error)
        );
        expect(ctx.registry.init).not.toHaveBeenCalled();
    });
});

// ── Preset composition (the 2 passes) ─────────────────────────────────────────

describe("bootWithPreset — preset composition", () => {
    it("boots the kernel alone on an empty preset", async () => {
        const ctx = makeCtx();

        await bootWithPreset(preset(), ctx as never);

        expect(ctx.registry.register).not.toHaveBeenCalled();
        expect(CapabilityRegistry.getAllSchemas()).toEqual([]);
        expect(ctx.registry.init).toHaveBeenCalledTimes(1);
    });

    it("registers the declaration AND the module of an enabled capability", async () => {
        const on = makeInstaller("labels", {
            gate: { configPath: "modules.labels.enabled", enableWhenAbsent: true },
        });
        const ctx = makeCtx();

        await bootWithPreset(preset(on), ctx as never);

        expect(on.registerGlobals).toHaveBeenCalledWith(ctx.GeoLeaf);
        expect(ctx.GeoLeaf._labels).toBe(true);
        expect(CapabilityRegistry.getAllSchemas().map((s) => s.id)).toEqual(["labels"]);
        expect(ctx.registry.registered).toEqual(["labels"]);
    });

    // ⚠️ These two tests asserted the opposite until the gate moved into
    // init() — "registers the declaration but NOT the module of a gated-off
    // capability" and "honours an explicit `false` in the pre-merge config"
    // (by NON-registration). They encoded the old mechanism's observable,
    // not the property: Pass 2 filtered, so a gated-off module did not
    // exist. It now exists, and its `init()` is what does nothing.
    //
    // The protected property — "a gated-off capability does not RUN" — has
    // not moved; it is observed elsewhere, and
    // `__tests__/presets/gate-post-merge.test.js` holds it, with a
    // substitute registry that really initialises its modules (the one here
    // stubs `init()`, it could not see it).
    it("registers the module of a gated-off capability, gate DEFERRED to init()", async () => {
        // Pass 1 stays ungated by design (introspection + facade must exist
        // in both cases). What changed is that Pass 2 no longer decides either.
        const off = makeInstaller("branding", {
            gate: { configPath: "modules.branding.enabled", enableWhenAbsent: false },
        });
        const ctx = makeCtx({ cfg: {} }); // key absent pre-merge

        await bootWithPreset(preset(off), ctx as never);

        expect(off.registerGlobals).toHaveBeenCalled();
        expect(CapabilityRegistry.getAllSchemas().map((s) => s.id)).toEqual(["branding"]);
        expect(off.createModule).toHaveBeenCalledTimes(1);
        expect(ctx.registry.registered).toEqual(["branding"]);

        // And the verdict is not returned: the wrapper exposes it, and it is
        // `false` until `init()` has run. That deferral is what lets the
        // profile have its say.
        const [registered] = at(ctx.registry.register.mock.calls, 0);
        expect(typeof registered.isEnabled).toBe("function");
        expect(registered.isEnabled()).toBe(false);
    });

    it("registers a capability the pre-merge config switches off, and lets init() decide", async () => {
        const off = makeInstaller("legend", {
            gate: { configPath: "modules.legend.enabled", enableWhenAbsent: true },
        });
        const ctx = makeCtx({ cfg: { modules: { legend: { enabled: false } } } });

        await bootWithPreset(preset(off), ctx as never);

        expect(ctx.registry.registered).toEqual(["legend"]);

        // The `false` is indeed read — but by the wrapper, at init time.
        const [registered] = at(ctx.registry.register.mock.calls, 0);
        await registered.init({}, { modules: { legend: { enabled: false } } });
        expect(registered.isEnabled()).toBe(false);
    });

    it("contributes no module for a pull-based capability (no createModule)", async () => {
        // The `taxonomy` / `cluster` shape: facade + declaration, no lifecycle module.
        const pull = makeInstaller("taxonomy", { withModule: false });
        const ctx = makeCtx();

        await bootWithPreset(preset(pull), ctx as never);

        expect(ctx.GeoLeaf._taxonomy).toBe(true);
        expect(CapabilityRegistry.getAllSchemas().map((s) => s.id)).toEqual(["taxonomy"]);
        expect(ctx.registry.registered).toEqual([]);
    });

    it("skips Pass 2 when the registry is already initialised", async () => {
        const on = makeInstaller("labels");
        const ctx = makeCtx();
        ctx.registry.isInitialized = vi.fn(() => true);

        await bootWithPreset(preset(on), ctx as never);

        // Pass 1 still runs (facades + introspection), Pass 2 does not.
        expect(on.registerGlobals).toHaveBeenCalled();
        expect(on.createModule).not.toHaveBeenCalled();
    });
});

// ── Config merge → what the modules actually receive ──────────────────────────

describe("bootWithPreset — effective config", () => {
    it("passes the merged profile config to registry.init()", async () => {
        const merged = { modules: { taxonomy: { enabled: true } } };
        const ctx = makeCtx({ cfg: { debug: false }, profileCfg: merged });

        await bootWithPreset(preset(), ctx as never);

        expect(
            (ctx.GeoLeaf.Config as NonNullable<FakeGeoLeaf["Config"]>).loadActiveProfileResources
        ).toHaveBeenCalledTimes(1);
        // The third argument is the module failure policy, passed since a module that throws
        // stopped taking every later module down — `boot-module-failure.test.ts` pins it —, and
        // the stop a caller ending the boot answers (`module-registry-reentry.test.ts`).
        expect(ctx.registry.init).toHaveBeenCalledWith(expect.anything(), merged, {
            onModuleError: expect.any(Function),
            shouldContinue: expect.any(Function),
        });
    });

    it("falls back to the pre-merge config when there is no profile loader", async () => {
        const base = { debug: true };
        const ctx = makeCtx({ cfg: base, withConfig: false });

        await bootWithPreset(preset(), ctx as never);

        expect(ctx.registry.init).toHaveBeenCalledWith(expect.anything(), base, {
            onModuleError: expect.any(Function),
            shouldContinue: expect.any(Function),
        });
    });

    // ⚠️ This case pinned « falls back to the pre-merge config » until the boot failure surface
    // existed: a map booted without its profile, and nothing said so. Reversed on purpose —
    // `boot-failure-signal.test.ts` pins the signal itself.
    it("fails the boot, and never runs the registry, when profile loading throws", async () => {
        const base = { debug: true };
        const ctx = makeCtx({ cfg: base });
        (ctx.GeoLeaf.Config as NonNullable<FakeGeoLeaf["Config"]>).loadActiveProfileResources =
            vi.fn(() => Promise.reject(new Error("network")));

        await bootWithPreset(preset(), ctx as never);

        expect(ctx.AppLog.warn).toHaveBeenCalledWith(
            expect.stringContaining("Error loading profile resources"),
            expect.any(Error)
        );
        expect(ctx.registry.init).not.toHaveBeenCalled();
    });
});

// ── beforeBoot hook ───────────────────────────────────────────────────────────

describe("bootWithPreset — beforeBoot hook", () => {
    it("receives the merged config and lets the boot proceed", async () => {
        const merged = { data: { activeProfile: "tourism" } };
        const ctx = makeCtx({ profileCfg: merged });
        const seen: unknown[] = [];
        ctx.GeoLeaf._beforeBootCallback = vi.fn(({ config }: { config: unknown }) => {
            seen.push(config);
        });

        await bootWithPreset(preset(), ctx as never);

        expect(seen).toEqual([merged]);
        expect(ctx.registry.init).toHaveBeenCalledTimes(1);
    });

    it("aborts the boot and emits geoleaf:boot:aborted when the hook throws", async () => {
        const ctx = makeCtx();
        const reason = new Error("not authenticated");
        ctx.GeoLeaf._beforeBootCallback = vi.fn(() => {
            throw reason;
        });
        const onAborted = vi.fn();
        document.addEventListener("geoleaf:boot:aborted", onAborted, { once: true });

        await bootWithPreset(preset(), ctx as never);

        expect(onAborted).toHaveBeenCalledTimes(1);
        expect(at(at(onAborted.mock.calls, 0), 0).detail).toEqual({ reason });
        expect(ctx.registry.init).not.toHaveBeenCalled();
    });
});

// ── Registry handover ─────────────────────────────────────────────────────────

describe("bootWithPreset — registry handover", () => {
    it("logs a registry init() failure instead of throwing", async () => {
        const ctx = makeCtx();
        ctx.registry.init = vi.fn<() => Promise<void>>(() => Promise.reject(new Error("boom")));

        await expect(bootWithPreset(preset(), ctx as never)).resolves.toBeUndefined();

        expect(ctx.AppLog.warn).toHaveBeenCalledWith(
            expect.stringContaining("init() failed"),
            expect.any(Error)
        );
    });
});

// ── Perf marks ────────────────────────────────────────────────────────────────

describe("bootWithPreset — perf marks", () => {
    it("emits the 6 geoleaf:boot:* marks in order when the perf latch is on", async () => {
        perfWindow.__GEOLEAF_PERF__ = true;
        const marks: string[] = [];
        vi.spyOn(performance, "mark").mockImplementation((name: string) => {
            marks.push(name);
            return undefined as never;
        });

        await bootWithPreset(preset(), makeCtx({ profileCfg: {} }) as never);

        expect(marks.filter((m) => String(m).startsWith("geoleaf:boot:"))).toEqual([
            "geoleaf:boot:loadConfig:start",
            "geoleaf:boot:loadConfig:end",
            "geoleaf:boot:profileResources:start",
            "geoleaf:boot:profileResources:end",
            "geoleaf:boot:registry:start",
            "geoleaf:boot:registry:end",
        ]);
    });

    it("emits no mark when the perf latch is off", async () => {
        const marks: string[] = [];
        vi.spyOn(performance, "mark").mockImplementation((name: string) => {
            marks.push(name);
            return undefined as never;
        });

        await bootWithPreset(preset(), makeCtx() as never);

        expect(marks.filter((m) => String(m).startsWith("geoleaf:boot:"))).toEqual([]);
    });
});

// ── Where the configuration comes from — three ranks ──────────────────────────
//
// ⚠️ This harness stubs `GeoLeaf.loadConfig` (see `makeCtx`), so no real `fetch` is
// reachable from here and a "zero request" assertion written in this file would pass by
// construction, proving nothing. That property is pinned where it can actually be
// observed — `boot-injected-config.test.js`, which wires the real chain. What THIS file
// pins is the resolution itself: which of the three ranks wins, and what is handed to
// `loadConfig` as a result.

describe("bootWithPreset — where the configuration comes from", () => {
    /** A `loadConfig` stand-in that records the options bag it was handed. */
    function recorder() {
        const seen: LoadOpts[] = [];
        return {
            seen,
            loadConfig: (opts: LoadOpts) => {
                seen.push(opts);
                setTimeout(() => opts.onLoaded({}), 0);
            },
        };
    }

    it("rank 1 — an inline object is handed over, and no URL is built", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });

        await bootWithPreset(preset(), ctx as never, { config: { map: { zoom: 12 } } });

        expect(seen[0]).toMatchObject({ config: { map: { zoom: 12 } } });
        expect(at(seen, 0).url).toBeUndefined();
    });

    it("rank 2 — an explicit URL is used byte for byte", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });

        await bootWithPreset(preset(), ctx as never, { configUrl: "/assets/geoleaf/config.json" });

        expect(at(seen, 0).url).toBe("/assets/geoleaf/config.json");
        expect(at(seen, 0).config).toBeUndefined();
    });

    it("rank 3 — UNCHANGED: the path derived from the host page", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });

        await bootWithPreset(preset(), ctx as never);

        expect(at(seen, 0).url).toBe("../profiles/geoleaf.config.json");
        expect(at(seen, 0).config).toBeUndefined();
    });

    it("both given — `config` wins, and the option that loses is NAMED", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });

        await bootWithPreset(preset(), ctx as never, {
            config: { map: { zoom: 12 } },
            configUrl: "/assets/geoleaf/config.json",
        });

        expect(at(seen, 0).config).toBeDefined();
        expect(at(seen, 0).url).toBeUndefined();
        // Naming the ignored option is the whole point: an option silently dropped is the
        // defect this path exists to remove, and it would be one here too.
        expect(ctx.AppLog.warn).toHaveBeenCalledWith(expect.stringContaining("configUrl"));
    });

    it("an empty object is a VALID inline configuration — no divergence with loadConfig", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });

        // `Config.init` accepts `{}` as an inline configuration. `boot()` must agree: two
        // boot paths behaving differently on the same value is the risk this sprint avoids.
        await bootWithPreset(preset(), ctx as never, { config: {} });

        expect(seen[0]).toMatchObject({ config: {} });
        expect(at(seen, 0).url).toBeUndefined();
    });
});

describe("bootWithPreset — which profile boots", () => {
    /** A `loadConfig` stand-in that records the options bag it was handed. */
    function recorder() {
        const seen: LoadOpts[] = [];
        return {
            seen,
            loadConfig: (opts: LoadOpts) => {
                seen.push(opts);
                setTimeout(() => opts.onLoaded({}), 0);
            },
        };
    }

    beforeEach(() => localStorage.setItem("gl-profile", "tourism"));
    afterEach(() => localStorage.clear());

    // The profile switcher's stored choice used to win over everything the integrator passed,
    // while `config` was documented as "applied as-is". `profile` is the integrator's word.
    it("🔴 `profile` wins over the profile stored by the switcher", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });

        await bootWithPreset(preset(), ctx as never, {
            config: { data: { activeProfile: "field" } },
            profile: "field",
        });

        expect(at(seen, 0).profileId).toBe("field");
    });

    it("`profile` wins over the one-shot choice too, and still consumes it", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });
        sessionStorage.setItem("gl-selected-profile", "survey");

        await bootWithPreset(preset(), ctx as never, { profile: "field" });

        expect(at(seen, 0).profileId).toBe("field");
        // Left in place, it would decide the NEXT load, which never asked for it.
        expect(sessionStorage.getItem("gl-selected-profile")).toBeNull();
    });

    it("`profile` still wins when the one-shot store throws", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });
        // A stand-in, not a spy on `Storage.prototype`: jsdom's stores do not go through it.
        const refuse = () => {
            throw new Error("SecurityError");
        };
        vi.stubGlobal("sessionStorage", { getItem: refuse, removeItem: refuse });
        try {
            await bootWithPreset(preset(), ctx as never, { profile: "field" });
        } finally {
            vi.unstubAllGlobals();
        }

        expect(at(seen, 0).profileId).toBe("field");
    });

    it("a malformed `profile` is refused, NAMED, and the stored choice applies", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });

        await bootWithPreset(preset(), ctx as never, { profile: "../secrets" });

        expect(at(seen, 0).profileId).toBe("tourism");
        expect(ctx.AppLog.warn).toHaveBeenCalledWith(
            expect.stringContaining("profile"),
            expect.anything()
        );
    });

    it("without `profile`, UNCHANGED: the stored choice wins over `data.activeProfile`", async () => {
        const { seen, loadConfig } = recorder();
        const ctx = makeCtx({ loadConfig });

        await bootWithPreset(preset(), ctx as never, {
            config: { data: { activeProfile: "field" } },
        });

        expect(at(seen, 0).profileId).toBe("tourism");
    });
});
