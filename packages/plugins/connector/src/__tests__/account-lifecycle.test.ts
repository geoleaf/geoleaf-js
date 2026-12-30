/**
 * The account, application after application: `GeoLeaf.mount()` takes the interface down and boots
 * again, while `configure()` is made once for the page. Measured in a browser on the button this
 * panel replaces: there after the first boot, gone after the next mount.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";

vi.mock("../token-store.js", () => ({
    TokenStore: {
        resolveSession: vi.fn().mockResolvedValue(null),
        load: vi.fn().mockResolvedValue(null),
        getTokenSync: vi.fn().mockReturnValue(null),
        getTokenAsync: vi.fn().mockResolvedValue(null),
        _setRefreshFn: vi.fn(),
    },
}));
vi.mock("../fetch-interceptor.js", () => ({
    install: vi.fn(),
    uninstall: vi.fn(),
    getWorkerHeaders: vi.fn().mockReturnValue(undefined),
}));
vi.mock("../maplibre-bridge.js", () => ({ installMapLibreBridge: vi.fn() }));

const ACCOUNT = "connector.account";
const CONFIG = {
    baseUrl: "https://api.example.com",
    auth: { endpoint: "https://api.example.com/auth", requireSession: false },
};

interface Module {
    id: string;
    destroy(): void;
}

let page: ReturnType<typeof createFakeInterface>;
let host: Record<string, unknown>;
const register = vi.fn();

// The entry listens to `document` for the life of the page, and `vi.resetModules()` does not
// remove its listeners: an older entry would answer the next case's events.
const tracked: [string, EventListenerOrEventListenerObject][] = [];

/** A new application on the page: the same signals, a new interface. */
function boot(): void {
    page = createFakeInterface();
    host["UI"] = page.UI;
    document.dispatchEvent(new CustomEvent("geoleaf:profile:loaded"));
    document.dispatchEvent(new CustomEvent("geoleaf:map:ready"));
}

/** What `unmount()` calls. */
const unmount = (): void => (register.mock.calls[0]?.[0] as Module).destroy();
const configure = (): Promise<unknown> =>
    (host["Connector"] as { configure(config: object): Promise<unknown> }).configure(CONFIG);

beforeEach(async () => {
    vi.resetModules();
    register.mockClear();
    const add = document.addEventListener.bind(document);
    vi.spyOn(document, "addEventListener").mockImplementation(
        (type: string, fn: EventListenerOrEventListenerObject, options?: unknown) => {
            tracked.push([type, fn]);
            add(type, fn, options as AddEventListenerOptions);
        }
    );
    host = {
        registry: { register, isInitialized: () => false },
        Config: { getActiveProfile: () => ({ ui: { showCredentialButton: true } }) },
    };
    vi.stubGlobal("GeoLeaf", host);
    await import("../entry.js");
});

afterEach(() => {
    unmount();
    vi.restoreAllMocks();
    for (const [type, fn] of tracked.splice(0)) document.removeEventListener(type, fn);
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

describe("the account panel", () => {
    it("is not declared without configure(): there is nothing to sign in to", () => {
        boot();
        expect(page.UI.openPane(ACCOUNT)).toBe(false);
    });

    it("is declared by a configure() made after the boot", async () => {
        boot();
        await configure();
        expect(page.UI.openPane(ACCOUNT)).toBe(true);
    });

    it("🛑 comes back with the next application, and window.fetch is kept", async () => {
        boot();
        await configure();
        page.UI.openPane(ACCOUNT);
        const { uninstall } = await import("../fetch-interceptor.js");
        vi.mocked(uninstall).mockClear();

        unmount();
        expect(document.querySelector(".gc-account")).toBeNull();
        // The session is the host's: the teardown of an application does not give fetch back.
        expect(uninstall).not.toHaveBeenCalled();

        boot();
        expect(page.UI.openPane(ACCOUNT)).toBe(true);
        expect(page.holder.querySelectorAll(".gc-account")).toHaveLength(1);
    });
});
