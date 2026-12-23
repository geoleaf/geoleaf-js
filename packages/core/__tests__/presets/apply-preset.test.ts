/**
 * Unit tests — presets/apply-preset.ts (presets build, S2)
 *
 * Covers the two-pass preset composition helpers extracted from boot.ts:
 * registerPresetDeclarations (Pass 1) and registerPresetModules (Pass 2),
 * including every branch of the gated-module condition.
 */

import { describe, expect, it, vi, type Mock } from "vitest";
import type { ICoreModule } from "../../src/contracts/core-module.contract.js";

const { registerPresetDeclarations, registerPresetModules } =
    await import("../../src/presets/apply-preset.ts");

/**
 * Builds a minimal fake installer matching the CapabilityInstaller surface.
 *
 * The module carries a spied `init` since the gate moved into init(): the
 * wrapper registers ALL modules and `init()` decides, so "did it run" no
 * longer reads on registration.
 */
interface FakeModule {
    id: string;
    dependencies: string[];
    init: Mock;
    destroy: Mock;
}

interface FakeInstaller {
    declaration: { id: string; gate?: { configPath: string; enableWhenAbsent: boolean } };
    innerInit: Mock;
    registerGlobals: Mock<(gl: Record<string, unknown>) => void>;
    createModule?: Mock<() => FakeModule>;
    moduleGate?: { configPath: string; enableWhenAbsent: boolean };
}

interface FakeModuleInstaller extends FakeInstaller {
    createModule: Mock<() => FakeModule>;
}

/** What `gatedModule()` hands to the module registry. */
interface WrappedModule {
    id: string;
    dependencies: readonly string[];
    init(map: unknown, config: unknown): void;
    isEnabled(): boolean;
    destroy(): void;
}

/** Reads one element, throwing — as an index on `undefined` would — when it is absent. */
function nth<T>(items: readonly T[], index: number): T {
    const item = items.at(index);
    if (item === undefined) throw new TypeError(`no element at index ${index}`);
    return item;
}

function makeInstaller(id: string): FakeModuleInstaller;
function makeInstaller(id: string, options: { withModule?: boolean }): FakeInstaller;
function makeInstaller(
    id: string,
    { withModule = true }: { withModule?: boolean } = {}
): FakeInstaller {
    const inst: FakeInstaller = {
        declaration: { id },
        innerInit: vi.fn(),
        registerGlobals: vi.fn((gl: Record<string, unknown>) => {
            gl[`_${id}`] = true;
        }),
    };
    if (withModule) {
        inst.createModule = vi.fn(() => ({
            id,
            dependencies: [],
            init: inst.innerInit,
            destroy: vi.fn(),
        }));
    }
    return inst;
}

/** The last module handed to the registry, i.e. `gatedModule()`'s wrapper. */
const lastRegistered = (modReg: { register: Mock<(m: ICoreModule) => unknown> }) =>
    nth(modReg.register.mock.calls, -1)[0] as WrappedModule;

describe("registerPresetDeclarations (presets/apply-preset)", () => {
    it("registers every declaration and runs registerGlobals in manifest order", () => {
        const a = makeInstaller("a");
        const b = makeInstaller("b");
        const preset = { id: "test", capabilities: [a, b] };
        const registered: string[] = [];
        const capReg = {
            register: vi.fn((d: { id: string }) => registered.push(d.id)),
            noteInstaller: vi.fn(),
        };
        const gl: Record<string, unknown> = {};

        registerPresetDeclarations(preset, capReg, gl);

        expect(registered).toEqual(["a", "b"]);
        expect(a.registerGlobals).toHaveBeenCalledWith(gl);
        expect(b.registerGlobals).toHaveBeenCalledWith(gl);
        expect(gl._a).toBe(true);
        expect(gl._b).toBe(true);
    });

    // Pass 1 is the only place that sees ALL the installers, hence the only
    // one that can say which contribute a module. The fact travels here, not
    // on the declaration — the runtime channel produces installer-less declarations.
    it("relève hasModule depuis l'installeur, sans appeler createModule", () => {
        const withMod = makeInstaller("with-mod");
        const policy = makeInstaller("policy", { withModule: false });
        const capReg = { register: vi.fn(), noteInstaller: vi.fn() };

        registerPresetDeclarations({ id: "test", capabilities: [withMod, policy] }, capReg, {});

        expect(capReg.noteInstaller).toHaveBeenCalledWith("with-mod", { hasModule: true });
        expect(capReg.noteInstaller).toHaveBeenCalledWith("policy", { hasModule: false });
        // `createModule` is read as a FIELD: Pass 2 is its only caller, and
        // a second call would build a second module instance.
        expect(withMod.createModule).not.toHaveBeenCalled();
    });

    it("is a no-op for an empty preset", () => {
        const capReg = { register: vi.fn(), noteInstaller: vi.fn() };
        registerPresetDeclarations({ id: "empty", capabilities: [] }, capReg, {});
        expect(capReg.register).not.toHaveBeenCalled();
        expect(capReg.noteInstaller).not.toHaveBeenCalled();
    });
});

describe("registerPresetModules (presets/apply-preset)", () => {
    // ⚠️ This test was called "registers modules only for enabled
    // installers" and required `registered === ["with-mod"]`. The rework
    // removed the registration condition: what is filtered is execution, and
    // later. `policy` (no createModule) stays absent — that half has not changed.
    it("registers a module for every installer that declares createModule, gated or not", () => {
        const withMod = makeInstaller("with-mod");
        const policy = makeInstaller("policy", { withModule: false }); // no createModule
        const disabled = makeInstaller("disabled"); // createModule, but gate closed
        const preset = { id: "test", capabilities: [withMod, policy, disabled] };
        const registered: string[] = [];
        const modReg = { register: vi.fn((m: ICoreModule) => registered.push(m.id)) };
        const capReg = { isEnabled: vi.fn((id: string) => id !== "disabled") };

        registerPresetModules(preset, capReg, modReg);

        expect(registered).toEqual(["with-mod", "disabled"]);
        expect(withMod.createModule).toHaveBeenCalledTimes(1);
        expect(disabled.createModule).toHaveBeenCalledTimes(1);
        // The gate is not consulted at registration — the whole point of the change.
        expect(capReg.isEnabled).not.toHaveBeenCalled();
        // `policy` has no createModule: it contributes nothing, before as after.
        expect(registered).not.toContain("policy");
    });

    it("consults the gate at init(), against the config init() receives", () => {
        const withMod = makeInstaller("with-mod");
        const disabled = makeInstaller("disabled");
        const modReg = { register: vi.fn<(m: ICoreModule) => void>() };
        const capReg = { isEnabled: vi.fn((id: string) => id !== "disabled") };

        registerPresetModules({ id: "t", capabilities: [withMod, disabled] }, capReg, modReg);
        expect(capReg.isEnabled).not.toHaveBeenCalled();

        const onWrapper = nth(modReg.register.mock.calls, 0)[0] as WrappedModule;
        const offWrapper = nth(modReg.register.mock.calls, 1)[0] as WrappedModule;
        const cfg = { modules: {} };

        onWrapper.init({}, cfg);
        offWrapper.init({}, cfg);

        expect(withMod.innerInit).toHaveBeenCalledTimes(1);
        expect(disabled.innerInit).not.toHaveBeenCalled();
        expect(onWrapper.isEnabled()).toBe(true);
        expect(offWrapper.isEnabled()).toBe(false);
        // And the registry was indeed queried with a reader of the init config.
        expect(capReg.isEnabled).toHaveBeenCalledTimes(2);
    });

    it("is a no-op for an empty preset", () => {
        const modReg = { register: vi.fn<(m: ICoreModule) => void>() };
        registerPresetModules({ id: "empty", capabilities: [] }, { isEnabled: vi.fn() }, modReg);
        expect(modReg.register).not.toHaveBeenCalled();
    });

    // `moduleGate`: the module hangs off a SUB-KEY of the capability's config
    // (share under permalink), so it must NOT be gated by the declaration's own gate.
    it("prefers moduleGate over the declaration gate when present", () => {
        const sub = makeInstaller("permalink");
        sub.declaration.gate = { configPath: "modules.permalink.enabled", enableWhenAbsent: true };
        sub.moduleGate = {
            configPath: "modules.permalink.share.enabled",
            enableWhenAbsent: true,
        };
        const registered: string[] = [];
        const modReg = { register: vi.fn((m: ICoreModule) => registered.push(m.id)) };
        // The declaration gate would say "disabled" — it must not be consulted at all.
        const capReg = { isEnabled: vi.fn(() => false) };

        registerPresetModules({ id: "t", capabilities: [sub] }, capReg, modReg);
        lastRegistered(modReg).init(
            {},
            // `share` absent → enableWhenAbsent:true → actif ; `permalink` explicitement false.
            { modules: { permalink: { enabled: false } } }
        );

        expect(registered).toEqual(["permalink"]);
        expect(sub.innerInit).toHaveBeenCalledTimes(1);
        expect(capReg.isEnabled).not.toHaveBeenCalled();
    });

    // ⚠️ This test required `modReg.register` NEVER called. The module is
    // now registered; what is skipped is its `init()`. The tested property —
    // "the sub-key wins over the declaration gate, including to TURN OFF" —
    // is unchanged.
    it("skips the module's init when its moduleGate key is explicitly false", () => {
        const sub = makeInstaller("permalink");
        sub.moduleGate = {
            configPath: "modules.permalink.share.enabled",
            enableWhenAbsent: true,
        };
        const modReg = { register: vi.fn<(m: ICoreModule) => void>() };
        // The declaration gate would say "enabled" — the sub-key still wins.
        const capReg = { isEnabled: vi.fn(() => true) };

        registerPresetModules({ id: "t", capabilities: [sub] }, capReg, modReg);
        const wrapper = lastRegistered(modReg);
        wrapper.init({}, { modules: { permalink: { share: { enabled: false } } } });

        expect(modReg.register).toHaveBeenCalledTimes(1);
        expect(sub.createModule).toHaveBeenCalledTimes(1);
        expect(sub.innerInit).not.toHaveBeenCalled();
        expect(wrapper.isEnabled()).toBe(false);
        expect(capReg.isEnabled).not.toHaveBeenCalled();
    });

    // A gated-off module must not be DESTROYED either: `destroy()` undoing
    // an `init()` that never ran is the wrapper's silent half.
    it("skips destroy() for a module whose gate never let it run", () => {
        const sub = makeInstaller("branding");
        const modReg = { register: vi.fn<(m: ICoreModule) => void>() };
        const capReg = { isEnabled: vi.fn(() => false) };

        registerPresetModules({ id: "t", capabilities: [sub] }, capReg, modReg);
        const wrapper = lastRegistered(modReg);
        const inner = nth(sub.createModule.mock.results, 0).value;
        wrapper.init({}, {});
        wrapper.destroy();

        expect(sub.innerInit).not.toHaveBeenCalled();
        expect(inner.destroy).not.toHaveBeenCalled();
    });
});
