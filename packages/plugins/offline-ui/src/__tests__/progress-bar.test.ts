/**
 * Unit tests — the progress bar outlives the hiding scheduled by the gesture before it.
 *
 * 🛑 The bar carries « Stop ». Four endings hide it later (success, failure, clear, stop), and a
 * new gesture started meanwhile lost its bar, hence its only way to be stopped.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";
import { confirmDialog } from "@geoleaf/host-runtime";

import { DownloadHandler } from "../cache/download-handler.js";
import { handleCancelled } from "../cache/cache-control-state.js";
import type { CacheControlState } from "../cache/cache-control-types.js";
import { LayerSelectorCore } from "../cache/layer-selector/core.js";

/** A gesture that never ends: the bar must stay for as long as it runs. */
const pending = () => new Promise<never>(() => {});

// The global the plugin reads, typed loosely: these doubles stand in for the core's facades.
const G = globalThis as unknown as { GeoLeaf?: any };
const confirm = vi.mocked(confirmDialog);

let bar: HTMLElement;
let fill: HTMLElement;
let stop: HTMLElement;
let cacheProfile: ReturnType<typeof vi.fn>;
let clearCache: ReturnType<typeof vi.fn>;

beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(LayerSelectorCore, "refreshCacheIcons").mockResolvedValue(undefined);
    confirm.mockReset();
    confirm.mockResolvedValue(true);
    cacheProfile = vi.fn();
    clearCache = vi.fn(async () => 1);
    const config: Record<string, unknown> = {
        "data.activeProfile": "prof-1",
        "modules.offline.enabled": true,
        "modules.pwa.enabled": true,
    };
    G.GeoLeaf = {
        Config: { get: (key: string, fallback: unknown) => config[key] ?? fallback },
        _UINotifications: { error() {}, success() {}, warning() {}, info() {} },
        Storage: {
            isPluginLoaded: () => true,
            isAvailable: () => true,
            CacheManager: { cacheProfile, clearCache },
            Cache: {
                Storage: {
                    loadLayerSelection: async () => ({ layers: ["a"], totalEstimatedSize: 1 }),
                },
            },
        },
    };
    bar = document.createElement("div");
    fill = document.createElement("div");
    stop = document.createElement("button");
    stop.className = "gl-cache-btn-stop";
    bar.appendChild(stop);
    DownloadHandler.init(
        {},
        {
            progressEl: bar,
            progressFill: fill,
            progressText: document.createElement("div"),
            downloadBtn: document.createElement("button"),
            clearBtn: document.createElement("button"),
        }
    );
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

/** The four endings that hide the bar later. */
const ENDINGS: Record<string, () => Promise<void>> = {
    "un succès": async () => {
        cacheProfile.mockResolvedValueOnce({ total: 1 });
        void DownloadHandler.handleDownload();
        await vi.advanceTimersByTimeAsync(600);
    },
    "un échec": async () => {
        cacheProfile.mockRejectedValueOnce(new Error("net"));
        void DownloadHandler.handleDownload();
        await vi.advanceTimersByTimeAsync(600);
    },
    "un vidage": async () => {
        void DownloadHandler.handleClear();
        await vi.advanceTimersByTimeAsync(600);
    },
    "un arrêt": async () => {
        bar.style.display = "block";
        handleCancelled({
            _progressEl: bar,
            _progressFill: fill,
            _progressText: null,
            _downloadBtn: null,
            _updateStatus: async () => {},
        } as unknown as CacheControlState);
        await vi.advanceTimersByTimeAsync(600);
    },
};

describe.each(Object.entries(ENDINGS))("la barre après %s", (_name, end) => {
    test("se masque toute seule quand rien ne suit", async () => {
        await end();
        expect(bar.style.display).toBe("block");
        await vi.advanceTimersByTimeAsync(5000);
        expect(bar.style.display).toBe("none");
        expect(fill.style.width).toBe("0%");
        expect(fill.style.backgroundColor).toBe("");
    });

    test("🛑 « Arrêter » part dès la fin, sans attendre la barre", async () => {
        await end();
        expect(bar.style.display, "la barre reste lisible").toBe("block");
        expect(stop.style.display, "« Arrêter » offert sur un geste fini").toBe("none");
    });

    test("« Arrêter » revient au geste suivant", async () => {
        await end();
        cacheProfile.mockImplementationOnce(pending);
        void DownloadHandler.handleDownload();
        await vi.advanceTimersByTimeAsync(600);
        expect(stop.style.display).toBe("");
    });

    test("reste pendant un téléchargement lancé aussitôt", async () => {
        await end();
        cacheProfile.mockImplementationOnce(pending);
        void DownloadHandler.handleDownload();
        await vi.advanceTimersByTimeAsync(5000);
        expect(cacheProfile).toHaveBeenLastCalledWith("prof-1", expect.any(Object));
        expect(bar.style.display, "« Arrêter » a disparu avec la barre").toBe("block");
        expect(fill.style.backgroundColor, "la barre garde le rouge de l'arrêt").toBe("");
    });

    test("reste pendant un vidage lancé aussitôt", async () => {
        await end();
        clearCache.mockImplementationOnce(pending);
        void DownloadHandler.handleClear();
        await vi.advanceTimersByTimeAsync(5000);
        expect(bar.style.display).toBe("block");
    });
});

test("une fenêtre rouverte n'est pas masquée par la minuterie de la précédente", async () => {
    await ENDINGS["un succès"]!();
    const reopened = document.createElement("div");
    reopened.style.display = "block";
    DownloadHandler._progressEl = reopened;
    await vi.advanceTimersByTimeAsync(5000);
    expect(reopened.style.display).toBe("block");
    expect(bar.style.display).toBe("none");
});
