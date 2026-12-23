/**
 * Unit tests — `entry.ts` (coverage, file at 0%).
 *
 * Side-effect module: mounts `GeoLeaf.RealtimeLayer`, registers the plugin,
 * and wires the auto-boot on `geoleaf:app:ready`. Loaded dynamically
 * (`vi.resetModules()`) after preparing the global namespace.
 * `realtime-runtime` is mocked to isolate the entry from real bootstrapping.
 */
import { describe, test, expect, vi, beforeEach } from "vitest";

// Complete by construction: we keep all of realtime-runtime's real exports
// (public-api imports several) and only replace bootFromProfile.
vi.mock("../realtime-runtime.js", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../realtime-runtime.js")>()),
    bootFromProfile: vi.fn(),
    syncLayer: vi.fn(),
    syncLoadedLayers: vi.fn(),
}));

type Register = (id: string, meta: Record<string, unknown>) => void;
interface GlobalShape {
    GeoLeaf?: {
        plugins?: { register?: Register };
        registry?: { register: (m: unknown) => void; isInitialized: () => boolean };
        RealtimeLayer?: unknown;
    };
}
const g = globalThis as unknown as GlobalShape;

beforeEach(() => {
    vi.resetModules();
    g.GeoLeaf = undefined;
});

describe("realtime-layer entry.ts", () => {
    test("monte GeoLeaf.RealtimeLayer et enregistre le plugin", async () => {
        const register = vi.fn();
        g.GeoLeaf = { plugins: { register } };

        await import("../entry.js");

        expect(g.GeoLeaf.RealtimeLayer).toBeTruthy();
        expect(register).toHaveBeenCalledWith(
            "realtime-layer",
            expect.objectContaining({ label: expect.any(String), optional: ["websocket"] })
        );
        // healthCheck reflects the facade's presence
        const meta = register.mock.calls[0][1] as { healthCheck: () => boolean };
        expect(meta.healthCheck()).toBe(true);
    });

    test("une couche chargée après le boot : la bascule de visibilité et la fin d'un changement de thème la démarrent", async () => {
        const runtime = await import("../realtime-runtime.js");
        vi.mocked(runtime.syncLayer).mockClear();
        vi.mocked(runtime.syncLoadedLayers).mockClear();
        const register = vi.fn();
        g.GeoLeaf = {
            plugins: { register: vi.fn() },
            registry: { register, isInitialized: () => false },
        } as never;
        // ⚠️ The listeners of THIS evaluation, called directly: an entry module evaluated by
        // another case keeps its own on `document`, and would answer a dispatched event too.
        const listeners = new Map<string, (e: Event) => void>();
        const add = vi
            .spyOn(document, "addEventListener")
            .mockImplementation((type: string, listener: unknown) => {
                listeners.set(type, listener as (e: Event) => void);
            });
        await import("../entry.js");
        add.mockRestore();
        const fire = (type: string, detail: unknown = {}): void => {
            const listener = listeners.get(type);
            expect(listener, `no listener on ${type}`).toBeDefined();
            listener?.(new CustomEvent(type, { detail }));
        };
        const toggle = (): void =>
            fire("geoleaf:layer:toggle", { layerId: "seismes", visible: true, source: "theme" });

        // Before the boot scan: the boot's own theme and toggles start nothing.
        toggle();
        fire("geoleaf:theme:applied");
        expect(runtime.syncLayer).not.toHaveBeenCalled();
        expect(runtime.syncLoadedLayers).not.toHaveBeenCalled();

        fire("geoleaf:app:ready");
        toggle();
        expect(runtime.syncLayer).toHaveBeenCalledTimes(1);
        expect(runtime.syncLayer).toHaveBeenCalledWith("seismes");
        fire("geoleaf:theme:applied");
        expect(runtime.syncLoadedLayers).toHaveBeenCalledTimes(1);

        // Unmounted: a late event starts nothing.
        const module = register.mock.calls
            .map(([m]) => m as { id: string; destroy?: () => void })
            .find((m) => m.id === "realtime-layer");
        module?.destroy?.();
        toggle();
        fire("geoleaf:theme:applied");
        expect(runtime.syncLayer).toHaveBeenCalledTimes(1);
        expect(runtime.syncLoadedLayers).toHaveBeenCalledTimes(1);
    });

    test("auto-boot sur geoleaf:app:ready", async () => {
        const { bootFromProfile } = await import("../realtime-runtime.js");
        g.GeoLeaf = { plugins: { register: vi.fn() } };
        await import("../entry.js");

        document.dispatchEvent(new Event("geoleaf:app:ready"));
        expect(bootFromProfile).toHaveBeenCalled();
    });

    test("🛑 se démonte avec l'application : le destroy() de son module arrête chaque source", async () => {
        // Measured by the `71-mount-remount` E2E: `bootFromProfile` restarts the sources on every
        // `geoleaf:app:ready`, and nothing stopped them at unmount — they were still polling after
        // `GeoLeaf.mount(…).unmount()`, one more `visibilitychange` listener per cycle.
        const runtime = await import("../realtime-runtime.js");
        const stopAll = vi.spyOn(runtime, "stopAll");
        const register = vi.fn();
        g.GeoLeaf = {
            plugins: { register: vi.fn() },
            registry: { register, isInitialized: () => false },
        } as never;
        await import("../entry.js");

        const module = register.mock.calls
            .map(([m]) => m as { id: string; init?: () => void; destroy?: () => void })
            .find((m) => m.id === "realtime-layer");
        expect(module, "no lifecycle module registered").toBeDefined();
        expect(typeof module?.init).toBe("function");
        module?.destroy?.();
        expect(stopAll).toHaveBeenCalledTimes(1);
    });

    test("🛑 chargé APRÈS le boot : son module est inscrit quand même, et arrête chaque source", async () => {
        // Measured in a browser, the plugin's preload emptied and its bundle evaluated once the
        // application ran: after `unmount()` the feed was still polled — for a layer that no
        // longer existed — and after the next `mount()` it was polled twice as often. The
        // module was only registered before the first boot.
        const runtime = await import("../realtime-runtime.js");
        const stopAll = vi.spyOn(runtime, "stopAll");
        // ⚠️ The mocked module outlives `vi.resetModules()`: this is the spy the previous case
        // installed, with its call. Counted from here.
        stopAll.mockClear();
        const register = vi.fn();
        g.GeoLeaf = {
            plugins: { register: vi.fn() },
            registry: { register, isInitialized: () => true },
            mount: () => undefined,
        } as never;
        await import("../entry.js");

        const module = register.mock.calls
            .map(([m]) => m as { id: string; destroy?: () => void })
            .find((m) => m.id === "realtime-layer");
        expect(module, "no lifecycle module registered on the late path").toBeDefined();
        module?.destroy?.();
        expect(stopAll).toHaveBeenCalledTimes(1);
    });

    test("chargé après le boot d'un core SANS `mount()` : rien n'est inscrit — rien n'y démonte", async () => {
        const register = vi.fn();
        g.GeoLeaf = {
            plugins: { register: vi.fn() },
            registry: { register, isInitialized: () => true },
        } as never;
        await import("../entry.js");
        expect(register).not.toHaveBeenCalled();
    });

    test("sans plugins.register → monte quand même l'API", async () => {
        g.GeoLeaf = {};
        await import("../entry.js");
        expect(g.GeoLeaf.RealtimeLayer).toBeTruthy();
    });

    test("sans GeoLeaf → se charge sans jeter", async () => {
        g.GeoLeaf = undefined;
        await expect(import("../entry.js")).resolves.toBeDefined();
    });
});
