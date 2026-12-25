/**
 * CacheControl — view layer: DOM, state, events.
 *
 * ## Where this file comes from
 *
 * It replaces `packages/core/__tests__/ui/cache-button.test.js` (725 l., 30
 * tests), since deleted. That file lived in the **core** and tested a control
 * that lives in **this package**; it imported no module and redefined in each
 * test the function it claimed to verify:
 *
 * ```js
 * const openCacheModal = () => { const m = document.getElementById("gl-cache-modal");
 *                                if (m) m.style.display = "flex"; };
 * openCacheModal();
 * expect(modal.style.display).toBe("flex");   // verifies the 3 lines above
 * ```
 *
 * Thirty green tests, zero production line covered. The scenarios, however, were
 * right — it was indeed `CacheControl`'s behaviour they described. They are
 * replayed here against the real code: `gl-cache-control__header`,
 * `gl-cache-control__body` and `_updateStatus` are no longer simulated, they are
 * exercised.
 *
 * ## What is targeted, and why these three modules
 *
 * `cache-control-dom.ts`, `cache-control-state.ts` and `cache-control-events.ts`
 * were at **0%** coverage (~600 l.), while `modal-manager.ts` — which the core's
 * test also simulated — is already at 91.66% via `cache-button.test.ts`. The
 * hole was here.
 *
 * ⚠️ **We do NOT import `../cache/cache-control.js`**: `vitest.config.ts`
 * aliases it to `__mocks__/empty-module.js`
 * (`^(\.\.\/)+sync\/cache-control\.(js|ts)$`), and an import from
 * `src/__tests__/` matches that pattern. The assembler is thus not testable from
 * here; its three sub-modules are, and they carry all the logic.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";
("use strict");

import { buildStructure } from "../cache/cache-control-dom.js";
import {
    updateStatus,
    updateProgress,
    updatePullProgress,
    updateClearProgress,
    handleCancelled,
} from "../cache/cache-control-state.js";
import {
    attachEventListeners,
    handleLayersToggle,
    handleStatusToggle,
    toggleCollapsed,
    cleanup,
} from "../cache/cache-control-events.js";
import type { CacheControlOptions, CacheControlState } from "../cache/cache-control-types.js";

// The plugin's global, viewed loosely: the tests plant doubles, not the core's facades.
const G = globalThis as { GeoLeaf?: { [K in keyof GeoLeafGlobal]?: unknown } };

/** The planted global — failing loudly where the original dereference would have thrown. */
function gl() {
    if (!G.GeoLeaf) throw new Error("the GeoLeaf global is not planted");
    return G.GeoLeaf;
}

/** A built element — failing loudly where the original dereference would have thrown. */
function el<T>(x: T | null | undefined): T {
    if (x === null || x === undefined) throw new Error("element not built");
    return x;
}

/** `getElementById` that fails loudly where the original dereference would have thrown. */
function byId(id: string): HTMLElement {
    return el(document.getElementById(id));
}

/** `querySelector` that fails loudly where the original dereference would have thrown. */
function $(selector: string, root: ParentNode): HTMLElement {
    return el(root.querySelector<HTMLElement>(selector));
}

/** The control's state as the assembler builds it — its container always exists. */
type SelfDouble = CacheControlState & { _container: HTMLElement };
/** The delegations `makeSelf` plants after building the fields. */
type Delegations =
    | "_updateStatus"
    | "_populateLayerSelection"
    | "_attachEventListeners"
    | "_handleDownload"
    | "_handleClear"
    | "_handleStop"
    | "_handleLayersToggle"
    | "_handleStatusToggle"
    | "_handleCancelled"
    | "_toggleCollapsed"
    | "_updateProgress"
    | "_updatePullProgress"
    | "_updateClearProgress"
    | "_cleanup";

// 🛑 THE ENGLISH DICTIONARY IS PLANTED, for the whole file. Every label of this view goes
// through the plugin's catalogue: without a dictionary each key echoes back, and an assertion
// on a label would hold against a view that shows keys. The view used to write its labels as
// English literals — a French application displayed them in English — and these assertions
// then froze those literals. They now read what the catalogue says.
let _fileI18n: unknown;
beforeEach(async () => {
    const dict: Record<string, string> = (await import("../lang/lang-en.js")).default;
    G.GeoLeaf = G.GeoLeaf ?? {};
    _fileI18n = G.GeoLeaf.I18n;
    G.GeoLeaf.I18n = { getLabel: (key: string) => dict[key] ?? key };
});
afterEach(() => {
    if (G.GeoLeaf) G.GeoLeaf.I18n = _fileI18n;
});

// The tests plant `GeoLeaf.Storage` the way PRODUCTION does. They used to drive
// `StorageContract.init()`, i.e. a SECOND instance of the singleton the bundle
// embedded and nothing initialised: they validated a dead channel.
function _installGeoLeafStorage(api: Record<string, unknown> | null | undefined) {
    G.GeoLeaf = G.GeoLeaf ?? {};
    // The helper reproduces what `StorageContract.init()` provided, because the
    // core's facade provides it too: `isPluginLoaded()` = "an engine registered",
    // and `isAvailable()` = "and its database is open". The plugin's adapter
    // DELEGATES these two methods — it does not recompute them — so a planted
    // object not carrying them would return `false` where the test expects
    // `true`. A caller providing them keeps the hand.
    G.GeoLeaf.Storage =
        api === null || api === undefined
            ? null
            : {
                  isPluginLoaded: () => true,
                  isAvailable: () => !!api.DB,
                  ...api,
              };
    return api;
}

// ─── State factory ──────────────────────────────────────────────────────────────
//
// Reproduces what `createCacheControl()` builds in `cache-control.ts`: the
// delegations are spies, which makes WHO calls WHAT observable without loading
// the assembler (unreachable, cf. the header warning).

function makeSelf(options: CacheControlOptions = {}): SelfDouble {
    // The fields first, the delegations after — `_buildStructure` is never planted.
    const self: Omit<SelfDouble, Delegations | "_buildStructure"> &
        Partial<Pick<SelfDouble, Delegations>> = {
        options: {
            position: options.position || "topright",
            collapsed: options.collapsed || false,
            collapsible: options.collapsible !== false,
        },
        _eventCleanups: [],
        _map: null,
        _container: document.createElement("div"),
        _bodyEl: null,
        _toggleBtn: null,
        _layersContent: null,
        _layersToggleBtn: null,
        _statusToggleBtn: null,
        _downloadBtn: null,
        _clearBtn: null,
        _stopBtn: null,
        _progressEl: null,
        _progressFill: null,
        _progressText: null,
    };
    self._container.className = "gl-cache-control";
    self._updateStatus = vi.fn().mockResolvedValue(undefined);
    self._populateLayerSelection = vi.fn().mockResolvedValue(undefined);
    self._attachEventListeners = vi.fn();
    // `cache-control-types.ts` declares _handleDownload and _handleClear as
    // `Promise<void>` and _handleStop as `void`. The doubles must honour that: a bare
    // vi.fn() returns undefined, and the caller attaches .catch() to the two async ones.
    // Faithfulness matters here — an unfaithful double is what let a floating promise
    // live in attachEventListeners unnoticed until Q1.4 posed the rule.
    self._handleDownload = vi.fn(() => Promise.resolve());
    self._handleClear = vi.fn(() => Promise.resolve());
    self._handleStop = vi.fn();
    self._handleLayersToggle = vi.fn();
    self._handleStatusToggle = vi.fn();
    self._handleCancelled = vi.fn();
    self._toggleCollapsed = vi.fn();
    self._updateProgress = vi.fn();
    self._updatePullProgress = vi.fn();
    self._updateClearProgress = vi.fn();
    self._cleanup = vi.fn();
    return self as SelfDouble;
}

/** Mounts the structure in the document — `updateStatus` reads via `getElementById`. */
function mount(self: SelfDouble) {
    document.body.appendChild(self._container);
    buildStructure(self);
    return self;
}

beforeEach(() => {
    document.body.innerHTML = "";
    vi.clearAllMocks();
});

// ─── Structure DOM ──────────────────────────────────────────────────────────────

describe("buildStructure — squelette", () => {
    test("construit wrapper, en-tête et corps", () => {
        const self = mount(makeSelf());

        expect(self._container.querySelector(".gl-cache-control__wrapper")).not.toBeNull();
        expect(self._container.querySelector(".gl-cache-control__header")).not.toBeNull();
        expect(self._bodyEl).not.toBeNull();
        expect(el(self._bodyEl).className).toBe("gl-cache-control__body");
    });

    test("le titre porte l'icône et le libellé", () => {
        const self = mount(makeSelf());
        const title = $(".gl-cache-control__title", self._container);

        expect(title.querySelector(".gl-cache-control__icon")).not.toBeNull();
        expect(title.textContent).toContain("Offline cache");
    });

    test("un clic sur l'en-tête ne remonte pas jusqu'à la carte", () => {
        const self = mount(makeSelf());
        const onMap = vi.fn();
        document.body.addEventListener("click", onMap);

        $(".gl-cache-control__header", self._container).click();

        expect(onMap).not.toHaveBeenCalled();
        document.body.removeEventListener("click", onMap);
    });

    test("collapsible:true pose le bouton de repli", () => {
        const self = mount(makeSelf({ collapsible: true }));

        expect(self._toggleBtn).not.toBeNull();
        expect(el(self._toggleBtn).type).toBe("button");
        expect(el(self._toggleBtn).getAttribute("aria-label")).toBe("Offline cache");
    });

    test("collapsible:false ne le pose pas", () => {
        const self = mount(makeSelf({ collapsible: false }));

        expect(self._toggleBtn).toBeNull();
        expect(self._container.querySelector(".gl-cache-control__toggle")).toBeNull();
    });

    test("le bouton de repli délègue à _toggleCollapsed sans remonter", () => {
        const self = mount(makeSelf());
        const onMap = vi.fn();
        document.body.addEventListener("click", onMap);

        el(self._toggleBtn).click();

        expect(self._toggleCollapsed).toHaveBeenCalledTimes(1);
        expect(onMap).not.toHaveBeenCalled();
        document.body.removeEventListener("click", onMap);
    });

    test("collapsed:true marque le conteneur dès la construction", () => {
        const self = mount(makeSelf({ collapsed: true }));

        expect(self._container.classList.contains("gl-cache-control--collapsed")).toBe(true);
    });

    test("collapsed:false ne le marque pas", () => {
        const self = mount(makeSelf({ collapsed: false }));

        expect(self._container.classList.contains("gl-cache-control--collapsed")).toBe(false);
    });

    test("branche les écouteurs en fin de construction", () => {
        const self = mount(makeSelf());

        expect(self._attachEventListeners).toHaveBeenCalledTimes(1);
    });

    test("réclame un premier statut en différé", async () => {
        vi.useFakeTimers();
        try {
            const self = makeSelf();
            document.body.appendChild(self._container);
            buildStructure(self);

            expect(self._updateStatus).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(100);
            expect(self._updateStatus).toHaveBeenCalledTimes(1);
        } finally {
            vi.useRealTimers();
        }
    });

    test("un premier statut en échec n'abat pas la construction", async () => {
        vi.useFakeTimers();
        try {
            const self = makeSelf();
            self._updateStatus = vi.fn().mockRejectedValue(new Error("CacheManager absent"));
            document.body.appendChild(self._container);

            expect(() => buildStructure(self)).not.toThrow();
            await expect(vi.advanceTimersByTimeAsync(100)).resolves.not.toThrow();
        } finally {
            vi.useRealTimers();
        }
    });
});

// ─── Section STATUT ─────────────────────────────────────────────────────────────

describe("buildStructure — section STATUT", () => {
    test("pose les 4 lignes de statut avec leurs valeurs par défaut", () => {
        mount(makeSelf());

        expect(byId("gl-cache-profile").textContent).toBe("-");
        expect(byId("gl-cache-state").textContent).toBe("Not downloaded");
        expect(byId("gl-cache-size").textContent).toBe("0 o");
        expect(byId("gl-cache-quota").textContent).toBe("-");
    });

    test("le bloc de statut est ouvert par défaut", () => {
        const self = mount(makeSelf());
        const info = $(".gl-cache-status__info", el(self._bodyEl));

        expect(info.style.display).toBe("block");
    });

    test("le bouton de repli du statut est accessible", () => {
        const self = mount(makeSelf());

        expect(el(self._statusToggleBtn).getAttribute("aria-label")).toBe("STATUS");
        expect(el(self._statusToggleBtn).textContent).toBe("▼");
    });
});

// ─── Sections CONFIG / ZONE / actions / progression ─────────────────────────────

describe("buildStructure — sections et actions", () => {
    test("pose l'accordéon CONFIG, ouvert, avec son remplissage d'attente", () => {
        const self = mount(makeSelf());

        expect(el(self._layersContent).style.display).toBe("block");
        expect($(".gl-cache-layers__loading", el(self._layersContent)).textContent).toBe(
            "Loading..."
        );
        expect(el(self._layersToggleBtn).getAttribute("aria-label")).toBe("CONFIG");
    });

    test("pose l'accordéon ZONE", () => {
        const self = mount(makeSelf());

        expect(el(self._bodyEl).querySelector(".gl-cache-zone")).not.toBeNull();
        expect(self._zoneToggleBtn).not.toBeNull();
        expect(self._zoneSummaryEl).not.toBeNull();
    });

    test("l'avertissement est posé masqué", () => {
        mount(makeSelf());
        const warning = document.getElementById("gl-cache-warning");

        expect(warning).not.toBeNull();
        if (!warning) throw new Error("no #gl-cache-warning");
        expect(warning.style.display).toBe("none");
    });

    test("pose les boutons Télécharger et Vider, ce dernier désactivé", () => {
        const self = mount(makeSelf());

        expect(el(self._downloadBtn).id).toBe("gl-cache-download");
        expect($(".gl-btn__text", el(self._downloadBtn)).textContent).toBe("Download profile");
        expect(el(self._clearBtn).id).toBe("gl-cache-clear");
        expect(el(self._clearBtn).disabled).toBe(true);
    });

    test("pose la progression masquée, avec sa barre et son bouton d'arrêt", () => {
        const self = mount(makeSelf());

        expect(el(self._progressEl).style.display).toBe("none");
        expect(el(self._progressFill).id).toBe("gl-cache-progress-fill");
        expect(el(self._progressText).textContent).toBe("Downloading...");
        expect(el(self._stopBtn).id).toBe("gl-cache-stop");
    });
});

// ─── updateStatus ───────────────────────────────────────────────────────────────

describe("updateStatus", () => {
    afterEach(() => {
        // `init(null)` resets the contract to "plugin not loaded": its only write
        // method, and returning it to the singleton avoids leaking onto the next
        // files.
        _installGeoLeafStorage(null);
    });

    /**
     * Wires a CacheManager onto the contract **through its real API**, as
     * `geoleaf.storage.js` would at boot — rather than spying on the getter. A
     * spy on `CacheManager` would test the spy; `init()` exercises the real
     * indirection.
     */
    function withCacheManager(cacheManager: unknown) {
        _installGeoLeafStorage({ CacheManager: cacheManager });
    }

    test("ne touche à rien quand le plugin n'est pas chargé", async () => {
        _installGeoLeafStorage(null);
        const self = mount(makeSelf());

        await updateStatus(self);

        expect(byId("gl-cache-state").textContent).toBe("Not downloaded");
    });

    test("profil téléchargé : état vert, taille en Mo, bouton Vider réactivé", async () => {
        withCacheManager({
            getCacheStatus: vi
                .fn()
                .mockResolvedValue({ resourcesCount: 12, size: 5 * 1024 * 1024 }),
            getStorageQuota: vi.fn().mockResolvedValue({
                usage: 10 * 1024 * 1024,
                quota: 100 * 1024 * 1024,
                percentage: 10,
            }),
        });
        const self = mount(makeSelf());

        await updateStatus(self);

        const state = byId("gl-cache-state");
        expect(state.textContent).toContain("Cached");
        expect(state.classList.contains("gl-cache-state--ok")).toBe(true);
        expect(byId("gl-cache-size").textContent).toBe("5 Mo");
        expect(el(self._clearBtn).disabled).toBe(false);
    });

    test("aucune ressource : état rouge, taille remise à zéro, bouton Vider désactivé", async () => {
        withCacheManager({
            getCacheStatus: vi.fn().mockResolvedValue({ resourcesCount: 0, size: 0 }),
            getStorageQuota: vi
                .fn()
                .mockResolvedValue({ usage: 0, quota: 100 * 1024 * 1024, percentage: 0 }),
        });
        const self = mount(makeSelf());
        el(self._clearBtn).disabled = false;

        await updateStatus(self);

        const state = byId("gl-cache-state");
        expect(state.textContent).toContain("Not downloaded");
        expect(state.classList.contains("gl-cache-state--missing")).toBe(true);
        expect(byId("gl-cache-size").textContent).toBe("0 o");
        expect(el(self._clearBtn).disabled).toBe(true);
    });

    // A browser that cannot estimate its storage (no `navigator.storage.estimate`, as measured
    // under WebKit) gets zeros from the core's reader: the view said « 0 o / 0 o (0 %) », a
    // full-looking quota that was only an unknown one. A quota of zero bytes is never a reading.
    test("quota inconnu (zéro octet accordé) : « Unknown », jamais 0 o / 0 o", async () => {
        withCacheManager({
            getCacheStatus: vi.fn().mockResolvedValue({ resourcesCount: 0, size: 0 }),
            getStorageQuota: vi.fn().mockResolvedValue({ usage: 0, quota: 0, percentage: 0 }),
        });
        const self = mount(makeSelf());

        await updateStatus(self);

        expect(byId("gl-cache-quota").textContent).toBe("Unknown");
    });

    test("un statut null est traité comme « rien en cache »", async () => {
        withCacheManager({
            getCacheStatus: vi.fn().mockResolvedValue(null),
            getStorageQuota: vi
                .fn()
                .mockResolvedValue({ usage: 0, quota: 1024 * 1024, percentage: 0 }),
        });
        const self = mount(makeSelf());

        await updateStatus(self);

        expect(byId("gl-cache-state").textContent).toContain("Not downloaded");
    });

    test("le quota est rendu en Mo utilisés / total (pourcentage)", async () => {
        withCacheManager({
            getCacheStatus: vi.fn().mockResolvedValue(null),
            getStorageQuota: vi.fn().mockResolvedValue({
                usage: 25 * 1024 * 1024,
                quota: 200 * 1024 * 1024,
                percentage: 12.5,
            }),
        });
        const self = mount(makeSelf());

        await updateStatus(self);

        expect(byId("gl-cache-quota").textContent).toBe("25 Mo / 200 Mo (12,5 %)");
    });

    test("un CacheManager qui jette ne propage pas l'erreur", async () => {
        withCacheManager({
            getCacheStatus: vi.fn().mockRejectedValue(new Error("IndexedDB indisponible")),
            getStorageQuota: vi.fn().mockResolvedValue({ usage: 0, quota: 1, percentage: 0 }),
        });
        const self = mount(makeSelf());

        await expect(updateStatus(self)).resolves.toBeUndefined();
    });
});

// ─── updatePullProgress — R9, the download's second phase ───────────────────────
//
// 🛑 THE BAR HAD ONE PHASE AND THE DOWNLOAD HAS TWO. `updateProgress` reads BYTES over a
// set of resources whose size was estimated beforehand; a feature pull counts ENTITIES and
// may have no denominator at all. Feeding one into the other printed "3000 / 1 files".

describe("updatePullProgress", () => {
    // ⚠️ **The dictionary is PLANTED, not stubbed with a copy.** `tLabel` resolves through
    // `GeoLeaf.I18n.getLabel`, which is absent under test, so every key echoes back and a
    // message assertion would be true against a broken renderer. Planting the real French
    // dictionary is what makes the interpolation observable — and keeps the assertion from
    // freezing a second copy of a string the dictionary owns.
    let _i18n: unknown;
    beforeEach(async () => {
        const dict: Record<string, string> = (await import("../lang/lang-fr.js")).default;
        G.GeoLeaf = G.GeoLeaf ?? {};
        _i18n = G.GeoLeaf.I18n;
        G.GeoLeaf.I18n = { getLabel: (key: string) => dict[key] ?? key };
    });
    afterEach(() => {
        gl().I18n = _i18n;
    });

    test("ne fait rien quand la barre n'est pas construite", () => {
        expect(() =>
            updatePullProgress(makeSelf(), { layerId: "sites", current: 1, total: 2 })
        ).not.toThrow();
    });

    test("déplace la barre et COMPTE quand la source a donné son total", () => {
        const self = mount(makeSelf());

        updatePullProgress(self, {
            layerId: "sites_rosario",
            current: 3000,
            total: 30000,
            totalIsKnown: true,
            percentage: 10,
        });

        // The percentage is displayed, never recomputed: the emitter already scaled it.
        expect(el(self._progressFill).style.width).toBe("10%");
        expect(el(self._progressText).textContent).toContain("sites_rosario");
        expect(el(self._progressText).textContent).toContain("3000");
        expect(el(self._progressText).textContent).toContain("30000");
    });

    test("une couche d'une seule entité se dit au singulier", () => {
        const self = mount(makeSelf());
        const pull = { layerId: "sites", current: 1, total: 1, percentage: 100 };
        updatePullProgress(self, { ...pull, totalIsKnown: true });
        expect(el(self._progressText).textContent).toMatch(/1 \/ 1 entité$/);
        updatePullProgress(self, { ...pull, totalIsKnown: false });
        expect(el(self._progressText).textContent).toMatch(/1 \/ … entités$/);
    });

    test("NE BOUGE PAS la barre quand le serveur n'a servi aucun total", () => {
        const self = mount(makeSelf());
        el(self._progressFill).style.width = "42%";

        updatePullProgress(self, {
            layerId: "sites",
            current: 1000,
            total: 1000,
            totalIsKnown: false,
            percentage: 100,
        });

        // 🛑 Without `numberMatched`, `total` equals `current`: a ratio of 1 that would
        // slam the bar to 100 % at the first page and hold it there, once per page. The
        // text still counts — counting is true — but the bar keeps what the resource
        // phase left it.
        expect(el(self._progressFill).style.width).toBe("42%");
        expect(el(self._progressText).textContent).toContain("1000");
        expect(el(self._progressText).textContent).not.toContain("100%");
    });
});

// ─── updateProgress / updateClearProgress ───────────────────────────────────────

describe("updateProgress", () => {
    test("ne fait rien sans détail de progression", () => {
        const self = mount(makeSelf());

        // Absent on purpose: the guard under test is the one the type rules out.
        expect(() => updateProgress(self, null as never)).not.toThrow();
        expect(el(self._progressFill).style.width).toBe("");
    });

    test("ne fait rien quand la barre n'est pas construite", () => {
        const self = makeSelf();

        expect(() => updateProgress(self, { current: 1, total: 2 })).not.toThrow();
    });

    test("calcule le pourcentage sur le compte de fichiers par défaut", () => {
        const self = mount(makeSelf());

        updateProgress(self, { current: 3, total: 4 });

        expect(el(self._progressFill).style.width).toBe("75%");
        expect(el(self._progressText).textContent).toBe("3 / 4 resources");
    });

    test("préfère les octets au compte de fichiers quand les deux sont fournis", () => {
        const self = mount(makeSelf());

        updateProgress(self, {
            current: 1,
            total: 10,
            downloadedSize: 5 * 1024 * 1024,
            totalSize: 10 * 1024 * 1024,
        });

        // 1/10 files = 10%, but 5/10 MB = 50%: the byte is what decides.
        expect(el(self._progressFill).style.width).toBe("50%");
        // In the active language's unit: a bare « MB » was written in every language.
        expect(el(self._progressText).textContent).toMatch(/5\s?Mo\/10\s?Mo/u);
    });

    test("retombe sur le compte de fichiers si totalSize vaut zéro", () => {
        const self = mount(makeSelf());

        updateProgress(self, { current: 1, total: 4, downloadedSize: 100, totalSize: 0 });

        expect(el(self._progressFill).style.width).toBe("25%");
    });

    test("affiche la vitesse instantanée quand elle est connue", () => {
        const self = mount(makeSelf());

        updateProgress(self, { current: 1, total: 2, speed: 2 * 1024 * 1024 });

        expect(el(self._progressText).textContent).toContain("2 Mo/s");
    });

    test("des compteurs absents valent 0 sur 1", () => {
        const self = mount(makeSelf());

        updateProgress(self, {});

        expect(el(self._progressFill).style.width).toBe("0%");
        expect(el(self._progressText).textContent).toBe("0 / 1 resources");
    });
});

describe("updateClearProgress", () => {
    test("affiche le pourcentage tant que la purge n'est pas finie", () => {
        const self = mount(makeSelf());

        updateClearProgress(self, { current: 1, total: 4 });

        expect(el(self._progressFill).style.width).toBe("25.0%");
        expect(el(self._progressText).textContent).toBe("Deleting... 1 / 4 resources (25%)");
    });

    test("bascule sur un message de fin à 100 %", () => {
        const self = mount(makeSelf());

        updateClearProgress(self, { current: 4, total: 4 });

        expect(el(self._progressFill).style.width).toBe("100.0%");
        expect(el(self._progressText).textContent).toContain("Cache cleared");
    });

    test("ne fait rien quand la barre n'est pas construite", () => {
        const self = makeSelf();

        expect(() => updateClearProgress(self, { current: 1, total: 2 })).not.toThrow();
    });
});

// ─── handleCancelled ────────────────────────────────────────────────────────────

describe("handleCancelled", () => {
    test("marque l'arrêt, réactive le téléchargement et redemande le statut", () => {
        const self = mount(makeSelf());
        el(self._downloadBtn).disabled = true;

        handleCancelled(self);

        expect(el(self._progressText).textContent).toContain("Download stopped");
        expect(el(self._progressFill).style.backgroundColor).toBe(
            "var(--gl-color-danger, #b91c1c)"
        );
        expect(el(self._downloadBtn).disabled).toBe(false);
        expect($(".gl-btn__text", el(self._downloadBtn)).textContent).toBe("Download profile");
        expect(self._updateStatus).toHaveBeenCalled();
    });

    test("remet la barre à zéro et la masque après le délai de courtoisie", () => {
        vi.useFakeTimers();
        try {
            const self = mount(makeSelf());
            el(self._progressEl).style.display = "block";

            handleCancelled(self);
            expect(el(self._progressEl).style.display).toBe("block");

            vi.advanceTimersByTime(3000);

            expect(el(self._progressEl).style.display).toBe("none");
            expect(el(self._progressFill).style.width).toBe("0%");
            expect(el(self._progressFill).style.backgroundColor).toBe("");
        } finally {
            vi.useRealTimers();
        }
    });
});

// ─── Events and accordions ──────────────────────────────────────────────────────

describe("attachEventListeners", () => {
    test("chaque bouton appelle sa commande", () => {
        const self = mount(makeSelf());
        attachEventListeners(self);
        // `buildContent` sets Clear as `disabled`; `updateStatus` is what frees
        // it when a cache exists. Without this gesture the click below would not
        // fire — see the next test, whose subject it is.
        el(self._clearBtn).disabled = false;

        el(self._downloadBtn).click();
        el(self._clearBtn).click();
        el(self._stopBtn).click();
        el(self._layersToggleBtn).click();
        el(self._statusToggleBtn).click();

        expect(self._handleDownload).toHaveBeenCalledTimes(1);
        expect(self._handleClear).toHaveBeenCalledTimes(1);
        expect(self._handleStop).toHaveBeenCalledTimes(1);
        expect(self._handleLayersToggle).toHaveBeenCalledTimes(1);
        expect(self._handleStatusToggle).toHaveBeenCalledTimes(1);
    });

    test("Vider reste inerte tant qu'aucun cache n'existe", () => {
        const self = mount(makeSelf());
        attachEventListeners(self);

        // No `disabled = false` here: it is `buildContent`'s exit state.
        expect(el(self._clearBtn).disabled).toBe(true);
        el(self._clearBtn).click();

        expect(self._handleClear).not.toHaveBeenCalled();
    });

    test("un état sans boutons ne fait pas tomber le branchement", () => {
        const self = makeSelf();

        expect(() => attachEventListeners(self)).not.toThrow();
    });

    test("le cache terminé et le cache vidé redemandent le statut", () => {
        const self = mount(makeSelf());
        attachEventListeners(self);

        document.dispatchEvent(new CustomEvent("geoleaf:cache:completed"));
        document.dispatchEvent(new CustomEvent("geoleaf:cache:cleared"));

        expect(self._updateStatus).toHaveBeenCalledTimes(2);
    });

    test("l'annulation délègue à _handleCancelled", () => {
        const self = mount(makeSelf());
        attachEventListeners(self);

        document.dispatchEvent(new CustomEvent("geoleaf:cache:cancelled"));

        expect(self._handleCancelled).toHaveBeenCalledTimes(1);
    });

    test("un profil chargé redemande le statut ET la liste des couches", () => {
        const self = mount(makeSelf());
        attachEventListeners(self);

        document.dispatchEvent(new CustomEvent("geoleaf:profile:loaded"));

        expect(self._updateStatus).toHaveBeenCalledTimes(1);
        expect(self._populateLayerSelection).toHaveBeenCalledTimes(1);
    });

    test("la progression transporte son détail jusqu'à _updateProgress", () => {
        const self = mount(makeSelf());
        attachEventListeners(self);

        const detail = { current: 2, total: 5 };
        document.dispatchEvent(new CustomEvent("geoleaf:cache:progress", { detail }));

        expect(self._updateProgress).toHaveBeenCalledWith(detail);
    });

    test("la progression du RAPATRIEMENT a son propre canal (R9)", () => {
        // 🛑 A listener that is not attached is a silence, and a silence passes every
        // other test in this file. The core dispatches this event on `document` whether a
        // plugin listens or not — on `deploy-core` nothing does, deliberately — so the
        // only thing that proves the bar is fed is this dispatch.
        const self = mount(makeSelf());
        attachEventListeners(self);

        const detail = { layerId: "sites_rosario", current: 10, total: 30, totalIsKnown: true };
        document.dispatchEvent(new CustomEvent("geoleaf:offline:pull-progress", { detail }));

        // ⚠️ And it must reach `_updatePullProgress`, NOT `_updateProgress`: the byte
        // renderer would print "10 / 30 files" for a count of entities.
        expect(self._updatePullProgress).toHaveBeenCalledWith(detail);
        expect(self._updateProgress).not.toHaveBeenCalled();
    });

    test("la progression de purge a son propre canal", () => {
        const self = mount(makeSelf());
        attachEventListeners(self);

        const detail = { current: 1, total: 3 };
        document.dispatchEvent(new CustomEvent("geoleaf:cache:clear-progress", { detail }));

        expect(self._updateClearProgress).toHaveBeenCalledWith(detail);
    });
});

// ─── Listener failure paths ─────────────────────────────────────────────────────
//
// `attachEventListeners` wires six asynchronous commands. Before the fix, their
// rejections were caught by nobody: the promise floated, the error was
// swallowed, and on an ordered-boot base that is a silent defect. The
// `.catch()`es placed there are shipped code like any other — unexercised, they
// prove nothing.
//
// Each test below makes the command REJECT and verifies nothing escapes: it is
// the property that matters (the listener does not break the page), and also
// what distinguishes a real `.catch()` from a complacency `void`.

describe("attachEventListeners — rejets des commandes asynchrones", () => {
    /** Lets the .catch() microtask run before asserting. */
    const flush = () => new Promise((r) => setTimeout(r, 0));

    test("un _handleDownload qui rejette n'échappe pas au clic", async () => {
        const self = mount(makeSelf());
        self._handleDownload = vi.fn(() => Promise.reject(new Error("download boom")));
        attachEventListeners(self);

        expect(() => el(self._downloadBtn).click()).not.toThrow();
        await flush();

        expect(self._handleDownload).toHaveBeenCalledTimes(1);
    });

    test("un _handleClear qui rejette n'échappe pas au clic", async () => {
        const self = mount(makeSelf());
        el(self._clearBtn).disabled = false;
        self._handleClear = vi.fn(() => Promise.reject(new Error("clear boom")));
        attachEventListeners(self);

        expect(() => el(self._clearBtn).click()).not.toThrow();
        await flush();

        expect(self._handleClear).toHaveBeenCalledTimes(1);
    });

    test("un _updateStatus qui rejette n'échappe ni à cache:completed ni à cache:cleared", async () => {
        const self = mount(makeSelf());
        self._updateStatus = vi.fn(() => Promise.reject(new Error("status boom")));
        attachEventListeners(self);

        expect(() => {
            document.dispatchEvent(new CustomEvent("geoleaf:cache:completed"));
            document.dispatchEvent(new CustomEvent("geoleaf:cache:cleared"));
        }).not.toThrow();
        await flush();

        expect(self._updateStatus).toHaveBeenCalledTimes(2);
    });

    test("profile:loaded survit au rejet de SES DEUX commandes", async () => {
        const self = mount(makeSelf());
        self._updateStatus = vi.fn(() => Promise.reject(new Error("status boom")));
        self._populateLayerSelection = vi.fn(() => Promise.reject(new Error("layers boom")));
        attachEventListeners(self);

        expect(() => {
            document.dispatchEvent(new CustomEvent("geoleaf:profile:loaded"));
        }).not.toThrow();
        await flush();

        // Both fire: the first one's rejection must not short-circuit the second.
        expect(self._updateStatus).toHaveBeenCalledTimes(1);
        expect(self._populateLayerSelection).toHaveBeenCalledTimes(1);
    });
});

describe("accordéons", () => {
    test("handleLayersToggle replie puis déplie, et retourne le chevron", () => {
        const self = mount(makeSelf());

        handleLayersToggle(self);
        expect(el(self._layersContent).classList.contains("gl-cache-collapsible--collapsed")).toBe(
            true
        );
        expect(el(self._layersToggleBtn).textContent).toBe("▲");

        handleLayersToggle(self);
        expect(el(self._layersContent).classList.contains("gl-cache-collapsible--collapsed")).toBe(
            false
        );
        expect(el(self._layersToggleBtn).textContent).toBe("▼");
    });

    test("handleLayersToggle ne fait rien sans contenu", () => {
        const self = makeSelf();

        expect(() => handleLayersToggle(self)).not.toThrow();
    });

    test("handleStatusToggle replie le bloc de statut", () => {
        const self = mount(makeSelf());
        const info = $(".gl-cache-status__info", el(self._bodyEl));

        handleStatusToggle(self);

        expect(info.classList.contains("gl-cache-collapsible--collapsed")).toBe(true);
        expect(el(self._statusToggleBtn).textContent).toBe("▲");
    });

    test("handleStatusToggle ne fait rien sans corps construit", () => {
        const self = makeSelf();

        expect(() => handleStatusToggle(self)).not.toThrow();
    });

    test("toggleCollapsed bascule la classe ET l'option", () => {
        const self = mount(makeSelf({ collapsed: false }));

        toggleCollapsed(self);
        expect(self._container.classList.contains("gl-cache-control--collapsed")).toBe(true);
        expect(self.options.collapsed).toBe(true);

        toggleCollapsed(self);
        expect(self.options.collapsed).toBe(false);
    });

    test("toggleCollapsed ne fait rien sans conteneur", () => {
        const self = makeSelf();
        // Absent on purpose: the guard under test is the one the double's type rules out.
        self._container = null as never;

        expect(() => toggleCollapsed(self)).not.toThrow();
    });
});

describe("cleanup", () => {
    test("appelle les désabonnements de type fonction et vide la liste", () => {
        const self = mount(makeSelf());
        const off = vi.fn();
        self._eventCleanups = [off];

        cleanup(self);

        expect(off).toHaveBeenCalledTimes(1);
        expect(self._eventCleanups).toEqual([]);
    });

    test("une liste vide est un no-op", () => {
        const self = mount(makeSelf());

        expect(() => cleanup(self)).not.toThrow();
    });
});
