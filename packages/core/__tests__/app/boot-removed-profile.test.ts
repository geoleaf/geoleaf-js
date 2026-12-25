/**
 * A profile remembered by the browser and no longer deployed.
 *
 * The profile switcher keeps its choice in the browser. Nothing forgot it: the day the profile
 * left the deployment, every boot asked for it, was answered 404 and stopped — reload included,
 * since it read the same value. These cases pin the way out, and what must NOT take it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const { bootWithPreset } = await import("../../src/app/boot-core.ts");
const { CapabilityRegistry } = await import("../../src/kernel/api/capability-registry.ts");
const { NetworkError } = await import("../../src/utils/errors/errors.ts");
const { notifyPrimitive } = await import("../../src/utils/notify/notify.primitive.ts");
const { beginProfileLoad, markProfileLoadFatal, recordProfileFailure } =
    await import("../../src/kernel/config/profile-load-report.ts");

type Preset = Parameters<typeof bootWithPreset>[0];
type Ctx = Parameters<typeof bootWithPreset>[1];
type Options = NonNullable<Parameters<typeof bootWithPreset>[2]>;

const PRESET = { id: "boot-removed-profile", capabilities: [] } as unknown as Preset;
const DEFAULT_PROFILE = "reunion";

/**
 * A boot whose `profile.json` files answer as scripted, the configuration naming a default.
 *
 * @param answers - What each profile answers; an absent one loads.
 * @returns The context, the profiles asked in order, and the registry stand-in.
 */
function makeCtx(answers: Record<string, Error>) {
    const asked: string[] = [];
    let config: { data: { activeProfile: string } } = { data: { activeProfile: DEFAULT_PROFILE } };
    const GeoLeaf = {
        loadConfig: (opts: {
            profileId?: string | null;
            config?: { data?: { activeProfile?: string } };
            onLoaded: (cfg: unknown) => void;
        }) => {
            // As the real chain does: the requested profile is written over the declared one —
            // in the host's own object when the configuration was handed over.
            config = (opts.config ?? { data: { activeProfile: DEFAULT_PROFILE } }) as typeof config;
            if (opts.profileId) config.data.activeProfile = opts.profileId;
            setTimeout(() => opts.onLoaded(config), 0);
        },
        Config: {
            loadActiveProfileResources: () => {
                const id = config.data.activeProfile;
                asked.push(id);
                beginProfileLoad(id);
                const error = answers[id];
                if (error) {
                    recordProfileFailure({
                        resource: "profile.json",
                        url: `../profiles/${id}/profile.json`,
                        required: true,
                        error,
                    });
                    markProfileLoadFatal();
                }
                return Promise.resolve(config);
            },
        },
    };
    const AppLog = { log: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const registry = {
        register: vi.fn(),
        isInitialized: vi.fn(() => false),
        init: vi.fn(() => Promise.resolve()),
        getAll: vi.fn(() => []),
    };
    const app = { AppLog, getProfilesBasePath: () => "../profiles/", _appStarted: false };
    return { ctx: { GeoLeaf, app, registry } as unknown as Ctx, asked, registry };
}

const gone = () => new NetworkError("HTTP 404", { status: 404 });

describe("a remembered profile that is no longer deployed", () => {
    const failed: unknown[] = [];
    const onFailed = (event: Event) => failed.push((event as CustomEvent).detail);
    let said: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        CapabilityRegistry._reset();
        localStorage.clear();
        sessionStorage.clear();
        document.body.replaceChildren();
        failed.length = 0;
        document.addEventListener("geoleaf:boot:failed", onFailed);
        said = vi.spyOn(notifyPrimitive, "notify").mockImplementation(() => {});
    });
    afterEach(() => {
        document.removeEventListener("geoleaf:boot:failed", onFailed);
        vi.restoreAllMocks();
        localStorage.clear();
        sessionStorage.clear();
        document.body.replaceChildren();
    });

    it("🛑 404: the default profile opens, the choice is forgotten, and it is said", async () => {
        localStorage.setItem("gl-profile", "ancien");
        const { ctx, asked, registry } = makeCtx({ ancien: gone() });
        await bootWithPreset(PRESET, ctx);
        expect(asked).toEqual(["ancien", DEFAULT_PROFILE]);
        expect(registry.init).toHaveBeenCalledTimes(1);
        expect(failed).toHaveLength(0);
        expect(localStorage.getItem("gl-profile")).toBeNull();
        expect(said).toHaveBeenCalledTimes(1);
        expect(said.mock.calls[0]?.[0]).toContain("ancien");
    });

    it("the choice of a single load is not deployed: the default opens, a standing choice stays", async () => {
        sessionStorage.setItem("gl-selected-profile", "ancien");
        localStorage.setItem("gl-profile", "monde");
        const { ctx, asked } = makeCtx({ ancien: gone() });
        await bootWithPreset(PRESET, ctx);
        expect(asked).toEqual(["ancien", DEFAULT_PROFILE]);
        expect(localStorage.getItem("gl-profile")).toBe("monde");
    });

    it("the configuration handed over keeps its own default", async () => {
        localStorage.setItem("gl-profile", "ancien");
        const { ctx, asked } = makeCtx({ ancien: gone() });
        const options = { config: { data: { activeProfile: "europe" } } } as unknown as Options;
        await bootWithPreset(PRESET, ctx, options);
        expect(asked).toEqual(["ancien", "europe"]);
    });

    it.each([
        ["503", new NetworkError("HTTP 503", { status: 503 })],
        ["no answer", new NetworkError("Failed to fetch", {})],
    ])("a profile that cannot be reached is not a removed one (%s)", async (_name, error) => {
        localStorage.setItem("gl-profile", "monde");
        const { ctx, asked, registry } = makeCtx({ monde: error });
        await bootWithPreset(PRESET, ctx);
        expect(asked).toEqual(["monde"]);
        expect(registry.init).not.toHaveBeenCalled();
        expect(failed).toHaveLength(1);
        expect(localStorage.getItem("gl-profile")).toBe("monde");
        expect(said).not.toHaveBeenCalled();
    });

    it("the default is missing too: one more try, then the failure screen — never a loop", async () => {
        localStorage.setItem("gl-profile", "ancien");
        const { ctx, asked, registry } = makeCtx({ ancien: gone(), [DEFAULT_PROFILE]: gone() });
        await bootWithPreset(PRESET, ctx);
        expect(asked).toEqual(["ancien", DEFAULT_PROFILE]);
        expect(registry.init).not.toHaveBeenCalled();
        expect(failed).toHaveLength(1);
        expect(failed[0]).toMatchObject({ reason: "profile", status: 404 });
        expect(said).not.toHaveBeenCalled();
    });

    it("the profile the integrator asked for is not replaced", async () => {
        localStorage.setItem("gl-profile", "ancien");
        const { ctx, asked } = makeCtx({ ancien: gone() });
        await bootWithPreset(PRESET, ctx, { profile: "ancien" } as Options);
        expect(asked).toEqual(["ancien"]);
        expect(failed).toHaveLength(1);
    });
});
