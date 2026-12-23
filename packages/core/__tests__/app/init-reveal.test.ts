/**
 * Unit tests — `setupReveal` (backlog COUVERTURE B.2).
 *
 * `app/init-reveal.ts` measured at **21.4%** (12/56 lines). It is the
 * orchestration that unveils the application: it decides WHEN the spinner
 * disappears. Its guarantees — reveal only once, never stay stuck (5 s
 * net), and never reveal prematurely while the profile is uncertain — were
 * verified by nothing.
 *
 * `dispatchGeoLeafEvent` is mocked with the complete-by-construction pattern.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

/** Element `i` of `arr`; throws when absent, as the untyped read did on the next access. */
function at<T>(arr: readonly T[], i: number): T {
    const v = arr[i];
    if (v === undefined) throw new TypeError(`no element at index ${i}`);
    return v;
}
import type { Mock } from "vitest";
import type { RevealDeps } from "../../src/app/app-types.js";

vi.mock("../../src/kernel/events/event-bus.js", async (importActual) => ({
    ...(await importActual()),
    dispatchGeoLeafEvent: vi.fn(),
}));

const { setupReveal, releaseThemelessReveal } = await import("../../src/app/init-reveal.js");
const { dispatchGeoLeafEvent: dispatchReal } = await import("../../src/kernel/events/event-bus.js");
const dispatchGeoLeafEvent = vi.mocked(dispatchReal);

const AppLog = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };

type DepsOver = {
    GeoLeaf?: Record<string, unknown>;
    startBounds?: unknown;
    profilePadding?: unknown;
    startMaxZoom?: number;
    permalinkCfg?: Record<string, unknown>;
    map?: unknown;
};
type TestDeps = RevealDeps & {
    map: { getNativeMap: Mock; fitBounds: Mock };
    _nativeMap: { resize: Mock };
};

/** Builds an overridable set of boot dependencies. */
function deps(over: DepsOver = {}): TestDeps {
    const nativeMap = { resize: vi.fn() };
    const map = {
        getNativeMap: vi.fn(() => nativeMap),
        fitBounds: vi.fn(),
    };
    return {
        GeoLeaf: {
            _version: "9.9.9",
            // A themed profile declares its themes: a `defaultTheme` naming no listed theme
            // resolves to NO theme (`kernel/config/default-theme.ts`) — `theme-engine` would
            // apply nothing, and the reveal would have waited for the 5 s net.
            Config: {
                getActiveProfile: () => ({
                    themes: { defaultTheme: "clair", themes: [{ id: "clair" }] },
                }),
            },
            ...over.GeoLeaf,
        },
        map,
        AppLog,
        startBounds: over.startBounds,
        profilePadding: over.profilePadding,
        startMaxZoom: over.startMaxZoom ?? null,
        permalinkCfg: over.permalinkCfg ?? {},
        _nativeMap: nativeMap,
        ...("map" in over ? { map: over.map } : {}),
    } as never;
}

/** Number of times the application was declared ready. */
const readyCount = () =>
    dispatchGeoLeafEvent.mock.calls.filter((c) => c[0] === "geoleaf:app:ready").length;

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    document.body.innerHTML = '<div id="gl-loader"></div>';
});

afterEach(() => {
    // ⚠️ Purge of `{once:true}` listeners left by a test that did NOT fire
    // `geoleaf:theme:applied`: they survive on `document`, and the next test
    // would wake all the accumulated closures — each with its own
    // `_appRevealed`, hence each counting one more reveal. Firing them here
    // consumes them (`once`).
    document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
    // Same purge for a reveal armed and never released (a profile without a default theme).
    releaseThemelessReveal();
    vi.useRealTimers();
    document.body.innerHTML = "";
});

describe("setupReveal — quand l'application est-elle dévoilée ?", () => {
    test("un profil À THÈME attend `geoleaf:theme:applied` — pas de révélation immédiate", () => {
        setupReveal(deps());
        expect(readyCount()).toBe(0);

        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        expect(readyCount()).toBe(1);
    });

    // 🛑 This test used to read « un profil SANS thème par défaut est dévoilé tout de suite » and
    // asserted 1 right after `setupReveal()`. It pinned the defect: `setupReveal` runs inside
    // `UIModule.init()`, and revealing there dispatched `geoleaf:app:ready` before the capability
    // modules the registry runs after `ui` had subscribed — legend, scale bar and coordinates
    // never mounted. The reveal is now armed, and the boot releases it after `registry.init()`.
    test("un profil SANS thème par défaut n'est PAS dévoilé dans setupReveal — la libération de fin de registre le dévoile", () => {
        setupReveal(deps({ GeoLeaf: { Config: { getActiveProfile: () => ({ themes: {} }) } } }));
        expect(readyCount()).toBe(0);

        releaseThemelessReveal();
        expect(readyCount()).toBe(1);
        // Released once: a second call has nothing left to reveal.
        releaseThemelessReveal();
        expect(readyCount()).toBe(1);
    });

    test("sans thème par défaut, le premier signal gagne : `theme:applied` avant la libération ne dévoile qu'une fois", () => {
        setupReveal(deps({ GeoLeaf: { Config: { getActiveProfile: () => ({ themes: {} }) } } }));
        // `themes` without `defaultTheme`: the loader falls back to `themes[0]`, and theme-engine
        // applies it inside the registry — before the boot releases the armed reveal.
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        expect(readyCount()).toBe(1);
        releaseThemelessReveal();
        expect(readyCount()).toBe(1);
    });

    // 🛑 A `themes` list without `defaultTheme` HAS a default: the theme loader falls back to
    // `themes[0]`, and `theme-engine` applies it. The reveal waits for it, like a declared one.
    test("des thèmes SANS défaut déclaré attendent `theme:applied` — la libération ne dévoile rien", () => {
        setupReveal(
            deps({
                GeoLeaf: {
                    Config: { getActiveProfile: () => ({ themes: { themes: [{ id: "a" }] } }) },
                },
            })
        );
        releaseThemelessReveal();
        expect(readyCount()).toBe(0);

        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        expect(readyCount()).toBe(1);
    });

    test("la libération ne dévoile rien pour un profil À THÈME", () => {
        setupReveal(deps());
        releaseThemelessReveal();
        expect(readyCount()).toBe(0);
    });

    test("le typo historique `defautTheme` compte comme un thème par défaut", () => {
        setupReveal(
            deps({
                GeoLeaf: {
                    Config: {
                        getActiveProfile: () => ({
                            themes: { config: { defautTheme: "x" }, themes: [{ id: "x" }] },
                        }),
                    },
                },
            })
        );
        releaseThemelessReveal();
        expect(readyCount()).toBe(0);
    });

    test("en cas d'INCERTITUDE (pas de Config), on n'ose pas révéler prématurément", () => {
        setupReveal(deps({ GeoLeaf: { Config: undefined } }));
        expect(readyCount()).toBe(0);
    });

    test("une Config qui jette vaut incertitude — donc pas de révélation immédiate", () => {
        setupReveal(
            deps({
                GeoLeaf: {
                    Config: {
                        getActiveProfile: () => {
                            throw new Error("profil illisible");
                        },
                    },
                },
            })
        );
        expect(readyCount()).toBe(0);
    });

    test("le filet de sécurité dévoile à 5 s même si rien n'arrive", () => {
        setupReveal(deps());
        expect(readyCount()).toBe(0);
        vi.advanceTimersByTime(5000);
        expect(readyCount()).toBe(1);
    });

    test("la révélation est IDEMPOTENTE — thème puis filet ne comptent qu'une fois", () => {
        setupReveal(deps());
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        vi.advanceTimersByTime(5000);
        expect(readyCount()).toBe(1);
    });
});

describe("setupReveal — le spinner", () => {
    test("le loader reçoit la classe de fondu puis disparaît via le filet de 800 ms", () => {
        setupReveal(deps());
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        const loader = document.getElementById("gl-loader") as HTMLElement;
        expect(loader.classList.contains("gl-loader--fade")).toBe(true);
        expect(loader.style.display).not.toBe("none");

        vi.advanceTimersByTime(800);
        expect(loader.style.display).toBe("none");
    });

    test("`transitionend` masque le loader sans attendre le filet", () => {
        setupReveal(deps());
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        const loader = document.getElementById("gl-loader") as HTMLElement;
        loader.dispatchEvent(new Event("transitionend"));
        expect(loader.style.display).toBe("none");
    });

    test("l'absence de loader dans le DOM ne fait pas échouer la révélation", () => {
        document.body.innerHTML = "";
        setupReveal(deps());
        expect(() =>
            document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"))
        ).not.toThrow();
        expect(readyCount()).toBe(1);
    });
});

describe("setupReveal — la carte", () => {
    test("la carte native est redimensionnée à la révélation", () => {
        const d = deps();
        setupReveal(d);
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        expect(d._nativeMap.resize).toHaveBeenCalledTimes(1);
    });

    test("l'emprise de départ est réappliquée À la révélation, sans délai", () => {
        const d = deps({
            startBounds: [
                [0, 0],
                [1, 1],
            ],
        });
        setupReveal(d);
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        expect(d.map.fitBounds).toHaveBeenCalledTimes(1);

        // …and nothing is left armed to frame again later.
        vi.advanceTimersByTime(5000);
        expect(d.map.fitBounds).toHaveBeenCalledTimes(1);
    });

    // The reveal frames a second time: without the ceiling the first fit was given, it would
    // undo it — the map capped at creation, then zoomed all the way in as the veil lifts.
    test("le recadrage de la révélation porte le plafond du premier cadrage", () => {
        const startBounds = [
            [0, 0],
            [1, 1],
        ];
        const capped = deps({ startBounds, startMaxZoom: 9 });
        setupReveal(capped);
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        expect(at(capped.map.fitBounds.mock.calls, 0)[1]).toMatchObject({ maxZoom: 9 });
    });

    test("sans plafond déclaré, le recadrage de la révélation n'en porte aucun", () => {
        const d = deps({
            startBounds: [
                [0, 0],
                [1, 1],
            ],
        });
        setupReveal(d);
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        expect(at(d.map.fitBounds.mock.calls, 0)[1]).not.toHaveProperty("maxZoom");
    });

    // 🛑 THE FRAMING CAME 120 ms AFTER THE ANNOUNCEMENT. A host setting its view at
    // `geoleaf:app:ready` — the event that says "ready" — had it undone: the requested view
    // showed, then jumped back to the profile's. The order is the contract: resize, frame,
    // then announce.
    test("🛑 le recadrage PRÉCÈDE les annonces : resize, fitBounds, map:ready, app:ready", () => {
        const order: string[] = [];
        const d = deps({
            startBounds: [
                [0, 0],
                [1, 1],
            ],
        });
        d._nativeMap.resize.mockImplementation(() => order.push("resize"));
        d.map.fitBounds.mockImplementation(() => order.push("fitBounds"));
        dispatchGeoLeafEvent.mockImplementation((name: string) => order.push(name));
        setupReveal(d);
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        dispatchGeoLeafEvent.mockReset();

        const steps = ["resize", "fitBounds", "geoleaf:map:ready", "geoleaf:app:ready"];
        expect(order.filter((step) => steps.includes(step))).toEqual(steps);
    });

    test("un état de permalink INTERDIT le recadrage — l'URL fait autorité", () => {
        const d = deps({
            startBounds: [
                [0, 0],
                [1, 1],
            ],
            GeoLeaf: { Permalink: { getState: () => ({ zoom: 5 }) } },
        });
        setupReveal(d);
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        vi.advanceTimersByTime(120);
        expect(d.map.fitBounds).not.toHaveBeenCalled();
    });

    test("un permalink SANS état stocké laisse le recadrage se faire", () => {
        const d = deps({
            startBounds: [
                [0, 0],
                [1, 1],
            ],
            GeoLeaf: { Permalink: { getState: () => null } },
        });
        setupReveal(d);
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        vi.advanceTimersByTime(120);
        expect(d.map.fitBounds).toHaveBeenCalledTimes(1);
    });

    test("un fitBounds qui jette est journalisé, pas propagé", () => {
        const d = deps({
            startBounds: [
                [0, 0],
                [1, 1],
            ],
        });
        d.map.fitBounds = vi.fn(() => {
            throw new Error("bornes invalides");
        });
        setupReveal(d);
        expect(() =>
            document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"))
        ).not.toThrow();
        expect(AppLog.warn).toHaveBeenCalled();
        // A framing that failed does not cost the announcement.
        expect(readyCount()).toBe(1);
    });

    test("sans bornes de profil, aucun recadrage", () => {
        const d = deps();
        setupReveal(d);
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        vi.advanceTimersByTime(120);
        expect(d.map.fitBounds).not.toHaveBeenCalled();
    });
});

describe("setupReveal — les événements de fin de boot", () => {
    test("émet `geoleaf:map:ready` puis `geoleaf:app:ready` avec la version", () => {
        setupReveal(deps());
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));

        const names = dispatchGeoLeafEvent.mock.calls.map((c) => c[0]);
        expect(names).toContain("geoleaf:map:ready");
        expect(names).toContain("geoleaf:app:ready");

        const ready = dispatchGeoLeafEvent.mock.calls.find((c) => c[0] === "geoleaf:app:ready") as [
            string,
            { version: string; timestamp: number },
        ];
        expect(ready[1].version).toBe("9.9.9");
        expect(typeof ready[1].timestamp).toBe("number");
    });

    test("la raison de la révélation est journalisée", () => {
        setupReveal(deps());
        vi.advanceTimersByTime(5000);
        expect(AppLog.info).toHaveBeenCalledWith(expect.stringContaining("safety timeout 5s"));
    });
});

describe("setupReveal — le crochet Permalink", () => {
    test("applique l'état stocké et démarre la synchro", () => {
        const permalink = { applyStoredState: vi.fn(), startSync: vi.fn(), getState: () => null };
        const d = deps({ GeoLeaf: { Permalink: permalink } });
        setupReveal(d);
        expect(permalink.applyStoredState).toHaveBeenCalledWith(d.map);
        expect(permalink.startSync).toHaveBeenCalledWith(d.map);
    });

    test("`enabled: false` désactive le crochet", () => {
        const permalink = { applyStoredState: vi.fn(), startSync: vi.fn(), getState: () => null };
        setupReveal(deps({ GeoLeaf: { Permalink: permalink }, permalinkCfg: { enabled: false } }));
        expect(permalink.applyStoredState).not.toHaveBeenCalled();
    });

    test("un crochet qui jette est journalisé et n'empêche pas la révélation", () => {
        const permalink = {
            applyStoredState: () => {
                throw new Error("état corrompu");
            },
            startSync: vi.fn(),
            getState: () => null,
        };
        setupReveal(deps({ GeoLeaf: { Permalink: permalink } }));
        expect(AppLog.warn).toHaveBeenCalled();
        document.dispatchEvent(new CustomEvent("geoleaf:theme:applied"));
        expect(readyCount()).toBe(1);
    });
});
