/**
 * Tests for modal-open.ts
 *
 * Covers: modal opens, Échap closes, overlay click closes,
 * "Redéfinir" returns "redefine", checkbox change triggers recompose without
 * re-render (after its debounce), format change triggers session.resize.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";

// ---------------------------------------------------------------------------
// Module mocks (hoisted) — vi.mock factories are hoisted to the top of the
// file so all referenced variables must be created via vi.hoisted().
// ---------------------------------------------------------------------------

const { createComposedCanvasMock, prepareLegendMock, _mockSessionInstance } = vi.hoisted(() => ({
    createComposedCanvasMock: vi.fn(),
    prepareLegendMock: vi.fn(),
    _mockSessionInstance: {
        waitReady: vi.fn(),
        resize: vi.fn(),
        jumpTo: vi.fn(),
        getCanvas: vi.fn(),
        destroy: vi.fn(),
    },
}));

const { downloadBlobMock, tryServerFallbackMock, buildServerPayloadMock } = vi.hoisted(() => ({
    downloadBlobMock: vi.fn().mockResolvedValue(undefined),
    tryServerFallbackMock: vi.fn().mockResolvedValue(null),
    buildServerPayloadMock: vi.fn().mockReturnValue({}),
}));

vi.mock("../offscreen-render.js", () => ({
    // Vitest 4: `new OffscreenSession()` needs a constructable mock (class returning the fake).
    OffscreenSession: vi.fn().mockImplementation(
        class {
            constructor() {
                return _mockSessionInstance;
            }
        } as unknown as (...args: unknown[]) => unknown
    ),
}));

vi.mock("../layout-composer.js", async (importActual) => ({
    ...(await importActual<typeof import("../layout-composer.js")>()),
    createComposedCanvas: createComposedCanvasMock,
    prepareLegend: prepareLegendMock,
}));

vi.mock("../overlays/scale-overlay.js", () => ({ drawScaleOverlay: vi.fn() }));
vi.mock("../overlays/north-arrow.js", () => ({
    drawNorthArrow: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@geoleaf/host-runtime", async (importActual) => ({
    ...(await importActual<typeof import("@geoleaf/host-runtime")>()),
    downloadBlob: downloadBlobMock,
}));
vi.mock("../server-fallback.js", () => ({
    tryServerFallback: tryServerFallbackMock,
    buildServerPayload: buildServerPayloadMock,
}));

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { closeOpenModal, openModal } from "../modal-open.js";
import { OffscreenSession } from "../offscreen-render.js";
import type { EmpriseResult } from "../emprise-selector.js";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeEmpriseResult(): EmpriseResult {
    return {
        bbox: { minLng: 2.3, minLat: 48.85, maxLng: 2.4, maxLat: 48.9 },
        scaleDenominator: 25_000,
        orientation: "landscape",
        center: { lng: 2.35, lat: 48.875 },
    };
}

function flushMicrotasks(): Promise<void> {
    return new Promise((r) => setTimeout(r, 0));
}

function _mockComposedCanvas(): HTMLCanvasElement {
    return document.createElement("canvas");
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("openModal", () => {
    beforeEach(() => {
        installMockGeoLeaf();
        vi.clearAllMocks();
        _mockSessionInstance.waitReady.mockResolvedValue(undefined);
        _mockSessionInstance.resize.mockResolvedValue(undefined);
        _mockSessionInstance.getCanvas.mockImplementation(() => document.createElement("canvas"));
        createComposedCanvasMock.mockImplementation(async () => _mockComposedCanvas());
        prepareLegendMock.mockResolvedValue({ plan: () => ({ heightMm: 42, draw: vi.fn() }) });
    });

    afterEach(() => {
        uninstallMockGeoLeaf();
        // Remove any leftover modal from DOM
        document.getElementById("gl-print-modal")?.remove();
        document.body.classList.remove("gl-print-modal-open");
    });

    it("mounts the modal into document.body", async () => {
        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        expect(document.getElementById("gl-print-modal")).not.toBeNull();
    });

    it("adds gl-print-modal-open to body", async () => {
        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        expect(document.body.classList.contains("gl-print-modal-open")).toBe(true);
    });

    it("la session hors écran reçoit la carte VIVANTE", async () => {
        const live = {
            transformRequest: vi.fn((url: string) => ({
                url,
                headers: { Authorization: "Bearer live" },
            })),
        };
        const nativeMap = { getStyle: vi.fn(() => ({})), _requestManager: live };
        uninstallMockGeoLeaf();
        installMockGeoLeaf({ nativeMap });

        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        // The session reads the transform, the style and the images off the map it is given.
        expect(vi.mocked(OffscreenSession).mock.calls[0]?.[0]).toBe(nativeMap);
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });

    it("resolves null on Escape key", async () => {
        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        const result = await promise;
        expect(result).toBeNull();
    });

    it("resolves null on overlay click", async () => {
        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        const overlay = document.querySelector("#gl-print-modal") as HTMLElement;
        expect(overlay).not.toBeNull();
        overlay.click();
        const result = await promise;
        expect(result).toBeNull();
    });

    it("resolves null on close button click", async () => {
        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        const closeBtn = document.querySelector(".gl-print-modal__close") as HTMLButtonElement;
        expect(closeBtn).not.toBeNull();
        closeBtn.click();
        const result = await promise;
        expect(result).toBeNull();
    });

    it("resolves 'redefine' when redefine link is clicked", async () => {
        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        const link = document.querySelector(".gl-print-redefine") as HTMLAnchorElement;
        expect(link).not.toBeNull();
        link.click();
        const result = await promise;
        expect(result).toBe("redefine");
    });

    // The modal is a child of `<body>`: nothing of an unmounted application reaches it. The
    // teardown closes it through this function, as the close button would.
    it("🛑 closeOpenModal() closes the open modal: null, the DOM and the session released", async () => {
        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        expect(document.getElementById("gl-print-modal")).not.toBeNull();

        closeOpenModal();

        expect(await promise).toBeNull();
        expect(document.getElementById("gl-print-modal")).toBeNull();
        expect(document.body.classList.contains("gl-print-modal-open")).toBe(false);
        expect(_mockSessionInstance.destroy).toHaveBeenCalledTimes(1);
    });

    it("closeOpenModal() does nothing when no modal is open, and after one closed", async () => {
        expect(() => closeOpenModal()).not.toThrow();
        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        await promise;
        _mockSessionInstance.destroy.mockClear();

        closeOpenModal();
        expect(_mockSessionInstance.destroy).not.toHaveBeenCalled();
    });

    it("removes the modal and body class on close", async () => {
        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        await promise;
        expect(document.getElementById("gl-print-modal")).toBeNull();
        expect(document.body.classList.contains("gl-print-modal-open")).toBe(false);
    });

    it("calls createComposedCanvas on initial render (no session.resize after construction)", async () => {
        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks(); // allow initial IIFE to complete

        expect(createComposedCanvasMock).toHaveBeenCalled();
        // resize is NOT called by the constructor path (only jumpTo/waitReady)
        expect(_mockSessionInstance.resize).not.toHaveBeenCalled();
    });

    it("calls createComposedCanvas but NOT session.resize when a checkbox changes", async () => {
        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks();

        const callsBefore = createComposedCanvasMock.mock.calls.length;
        const resizeCallsBefore = _mockSessionInstance.resize.mock.calls.length;

        // Toggle the scale checkbox
        const scaleCheckbox = document.getElementById("gl-print-chk-scale") as HTMLInputElement;
        expect(scaleCheckbox).not.toBeNull();
        scaleCheckbox.checked = !scaleCheckbox.checked;
        scaleCheckbox.dispatchEvent(new Event("change", { bubbles: true }));
        // Flush the 150 ms debounce — band toggles are debounced like the format
        // selector since 2026-09-09: recomposing straight from the handler ran ~17 Mpx
        // inside the event dispatch, and the browser returned no ack until it was done.
        await new Promise((r) => setTimeout(r, 200));
        await flushMicrotasks();

        expect(createComposedCanvasMock.mock.calls.length).toBeGreaterThan(callsBefore);
        expect(_mockSessionInstance.resize.mock.calls.length).toBe(resizeCallsBefore);
    });

    it("calls createComposedCanvas but NOT session.resize when title input changes", async () => {
        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks();

        const callsBefore = createComposedCanvasMock.mock.calls.length;

        const titleInput = document.getElementById("gl-print-title") as HTMLInputElement;
        expect(titleInput).not.toBeNull();
        titleInput.value = "New title";
        titleInput.dispatchEvent(new Event("input", { bubbles: true }));
        // Flush the 150 ms debounce — `input` fires per keystroke, so an undebounced
        // handler cost one full-page composition per character typed.
        await new Promise((r) => setTimeout(r, 200));
        await flushMicrotasks();

        expect(createComposedCanvasMock.mock.calls.length).toBeGreaterThan(callsBefore);
        expect(_mockSessionInstance.resize).not.toHaveBeenCalled();
    });

    it("calls session.resize when format select changes (after debounce)", async () => {
        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks();

        const select = document.querySelector(".gl-print-format-select") as HTMLSelectElement;
        expect(select).not.toBeNull();

        // Change to A3
        select.value = "A3";
        select.dispatchEvent(new Event("change", { bubbles: true }));

        // Flush debounce (150ms)
        await new Promise((r) => setTimeout(r, 200));
        await flushMicrotasks();

        expect(_mockSessionInstance.resize).toHaveBeenCalled();
    });

    it("destroys the session on close", async () => {
        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        await promise;
        expect(_mockSessionInstance.destroy).toHaveBeenCalled();
    });

    // ------------------------------------------------------------------
    // Annotations checkbox — conditional on plugin-measure
    // ------------------------------------------------------------------

    it("does NOT render the annotations checkbox when measure plugin is absent", async () => {
        // Default mock has no GeoLeaf.plugins — measure is not loaded
        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        const annotCheckbox = document.getElementById("gl-print-chk-annot");
        expect(annotCheckbox).toBeNull();
    });

    it("renders the annotations checkbox when measure plugin is loaded", async () => {
        // Inject plugins.isLoaded returning true for "measure"
        (globalThis as any).GeoLeaf.plugins = {
            isLoaded: vi.fn((id: string) => id === "measure"),
        };

        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        const annotCheckbox = document.getElementById("gl-print-chk-annot");
        expect(annotCheckbox).not.toBeNull();
    });

    it("annotations checkbox defaults to checked (config.includeAnnotations = true by default)", async () => {
        (globalThis as any).GeoLeaf.plugins = {
            isLoaded: vi.fn((id: string) => id === "measure"),
        };

        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();

        const annotCheckbox = document.getElementById("gl-print-chk-annot") as HTMLInputElement;
        expect(annotCheckbox).not.toBeNull();
        expect(annotCheckbox.checked).toBe(true);
    });

    it("annotations checkbox change triggers recompose without session.resize", async () => {
        (globalThis as any).GeoLeaf.plugins = {
            isLoaded: vi.fn((id: string) => id === "measure"),
        };

        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks();

        const callsBefore = createComposedCanvasMock.mock.calls.length;
        const resizeBefore = _mockSessionInstance.resize.mock.calls.length;

        const annotCheckbox = document.getElementById("gl-print-chk-annot") as HTMLInputElement;
        expect(annotCheckbox).not.toBeNull();
        annotCheckbox.checked = !annotCheckbox.checked;
        annotCheckbox.dispatchEvent(new Event("change", { bubbles: true }));
        // Flush the 150 ms debounce (see the scale-checkbox test above).
        await new Promise((r) => setTimeout(r, 200));
        await flushMicrotasks();

        expect(createComposedCanvasMock.mock.calls.length).toBeGreaterThan(callsBefore);
        expect(_mockSessionInstance.resize.mock.calls.length).toBe(resizeBefore);
    });

    // ------------------------------------------------------------------
    // Spinner (geoleaf:print:render:start / geoleaf:print:render:end events)
    // ------------------------------------------------------------------

    it("spinner becomes visible on geoleaf:print:render:start event", async () => {
        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        const spinner = document.querySelector(".gl-print-spinner") as HTMLElement;
        expect(spinner).not.toBeNull();
        document.dispatchEvent(new CustomEvent("geoleaf:print:render:start"));
        expect(spinner.style.display).toBe("flex");
    });

    it("spinner is hidden on geoleaf:print:render:end event", async () => {
        openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        const spinner = document.querySelector(".gl-print-spinner") as HTMLElement;
        document.dispatchEvent(new CustomEvent("geoleaf:print:render:start"));
        document.dispatchEvent(new CustomEvent("geoleaf:print:render:end"));
        expect(spinner.style.display).toBe("none");
    });

    // ------------------------------------------------------------------
    // Export button — cachedMapCanvas guard and happy path
    // ------------------------------------------------------------------

    // A click before the map was drawn did nothing, and said nothing.
    it("🛑 the export buttons are disabled until the map of the page is drawn", async () => {
        void openModal(makeEmpriseResult(), {});
        // Not flushed: nothing is captured at this point.
        const buttons = [...document.querySelectorAll<HTMLButtonElement>(".gl-print-btn")];
        expect(buttons.map((b) => b.disabled)).toEqual([true, true]);
        buttons[0]?.click();
        expect(createComposedCanvasMock).not.toHaveBeenCalled();
        await flushMicrotasks();
        await flushMicrotasks();
        expect(buttons.map((b) => b.disabled)).toEqual([false, false]);
    });

    it("🛑 says in words that the page is being drawn, for as long as it is", async () => {
        void openModal(makeEmpriseResult(), {});
        const said = document.querySelector(".gl-print-preview-wrap [role=status]");
        expect(said?.textContent).toBe("print.spinner.rendering");
        await flushMicrotasks();
        await flushMicrotasks();
        expect(said?.textContent).toBe("");
    });

    it("export button triggers compose + downloadBlob when exporter is registered", async () => {
        (globalThis as any).GeoLeaf = {
            ...(globalThis as any).GeoLeaf,
            Print: {
                _getExporter: vi.fn(
                    () => async () => new Blob(["pdf"], { type: "application/pdf" })
                ),
            },
        };
        downloadBlobMock.mockClear();

        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks(); // initial render done, cachedMapCanvas set

        const callsBefore = createComposedCanvasMock.mock.calls.length;
        const btn = document.querySelector(".gl-print-btn--pdf") as HTMLButtonElement;
        expect(btn).not.toBeNull();
        btn.click();

        await flushMicrotasks();
        await flushMicrotasks();
        await flushMicrotasks();

        const result = await promise;
        expect(createComposedCanvasMock.mock.calls.length).toBeGreaterThan(callsBefore);
        expect(downloadBlobMock).toHaveBeenCalled();
        expect(result).toBeInstanceOf(Blob);
    });

    it("names the file after the title, as it reads", async () => {
        (globalThis as any).GeoLeaf = {
            ...(globalThis as any).GeoLeaf,
            Print: { _getExporter: () => async () => new Blob(["pdf"]) },
        };
        downloadBlobMock.mockClear();
        const promise = openModal(makeEmpriseResult(), { title: "Guyane : l'Amazonie française" });
        await flushMicrotasks();
        await flushMicrotasks();
        document.querySelector<HTMLButtonElement>(".gl-print-btn--pdf")!.click();
        await promise;
        expect(downloadBlobMock.mock.calls[0]?.[1]).toBe("Guyane - l'Amazonie française.pdf");
    });

    it("says why and STAYS OPEN when the exporter fails with a non-security error", async () => {
        // It used to close and resolve null, the failure only in the console: the window
        // vanished and no file arrived.
        (globalThis as any).GeoLeaf = {
            ...(globalThis as any).GeoLeaf,
            Print: {
                _getExporter: vi.fn(() => async () => {
                    throw new Error("jsPDF exploded");
                }),
            },
        };
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        tryServerFallbackMock.mockClear();

        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks();

        (document.querySelector(".gl-print-btn--pdf") as HTMLButtonElement).click();
        await flushMicrotasks();
        await flushMicrotasks();
        await flushMicrotasks();

        void promise;
        // A plain error is not a tainted canvas — no server round-trip.
        expect(tryServerFallbackMock).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('Exporter "pdf" failed'),
            expect.any(Error)
        );
        expect(document.querySelector(".gl-print-modal, .gl-print-btn--pdf")).not.toBeNull();
        const status = document.querySelector<HTMLElement>(".gl-print-status");
        expect(status?.hidden).toBe(false);
        expect(status?.getAttribute("role")).toBe("status");
        expect(status?.textContent).toBe("print.error.render");
        warn.mockRestore();
    });

    it("🛑 says what the exporter names, rather than blaming the drawing of the map", async () => {
        const page = globalThis as { GeoLeaf?: object };
        page.GeoLeaf = {
            ...page.GeoLeaf,
            Print: {
                _getExporter: vi.fn(() => async () => {
                    throw Object.assign(new Error("no writer"), {
                        labelKey: "print.error.pdfWriter",
                    });
                }),
            },
        };
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        void openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks();
        (document.querySelector(".gl-print-btn--pdf") as HTMLButtonElement).click();
        await flushMicrotasks();
        await flushMicrotasks();
        await flushMicrotasks();
        expect(document.querySelector(".gl-print-status")?.textContent).toBe(
            "print.error.pdfWriter"
        );
        warn.mockRestore();
    });

    it("closes with null when the requested paper format is not registered", async () => {
        const promise = openModal(makeEmpriseResult(), { defaultFormat: "NOT_A_FORMAT" });
        await flushMicrotasks();
        await flushMicrotasks();

        const result = await promise;
        expect(result).toBeNull();
        expect(document.getElementById("gl-print-modal")).toBeNull();
    });

    // ------------------------------------------------------------------
    // Tainted canvas → server fallback
    // ------------------------------------------------------------------

    /** Installs an exporter that fails the way a non-CORS tile source makes it fail. */
    function _installTaintedExporter(): void {
        (globalThis as any).GeoLeaf = {
            ...(globalThis as any).GeoLeaf,
            Print: {
                _getExporter: vi.fn(() => async () => {
                    throw new DOMException("Tainted canvas", "SecurityError");
                }),
            },
        };
    }

    it("falls back to the server when the canvas is tainted and an endpoint is configured", async () => {
        installMockGeoLeaf({ printConfig: { serverEndpoint: "https://print.example/render" } });
        _installTaintedExporter();
        const serverBlob = new Blob(["pdf"], { type: "application/pdf" });
        tryServerFallbackMock.mockResolvedValueOnce(serverBlob);
        downloadBlobMock.mockClear();

        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks();

        (document.querySelector(".gl-print-btn--pdf") as HTMLButtonElement).click();
        await flushMicrotasks();
        await flushMicrotasks();
        await flushMicrotasks();

        const result = await promise;
        expect(buildServerPayloadMock).toHaveBeenCalled();
        expect(tryServerFallbackMock).toHaveBeenCalled();
        expect(downloadBlobMock).toHaveBeenCalled();
        expect(result).toBe(serverBlob);
    });

    it("warns, says the CORS cause and stays open on a tainted canvas without endpoint", async () => {
        installMockGeoLeaf(); // no serverEndpoint
        _installTaintedExporter();
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        tryServerFallbackMock.mockClear();

        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks();

        (document.querySelector(".gl-print-btn--pdf") as HTMLButtonElement).click();
        await flushMicrotasks();
        await flushMicrotasks();
        await flushMicrotasks();

        void promise;
        expect(tryServerFallbackMock).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledWith("[GeoLeaf.Print]", expect.stringContaining("CORS"));
        expect(document.querySelector(".gl-print-status")?.textContent).toBe("print.error.tainted");
        warn.mockRestore();
    });

    it("export button says why and stays open when no exporter is registered", async () => {
        // installMockGeoLeaf does not set GeoLeaf.Print → no exporter found
        const promise = openModal(makeEmpriseResult(), {});
        await flushMicrotasks();
        await flushMicrotasks();

        const btn = document.querySelector(".gl-print-btn--pdf") as HTMLButtonElement;
        expect(btn).not.toBeNull();
        btn.click();

        await flushMicrotasks();
        await flushMicrotasks();
        await flushMicrotasks();

        void promise;
        expect(document.querySelector<HTMLElement>(".gl-print-status")?.hidden).toBe(false);
        expect(document.querySelector(".gl-print-btn--pdf")).not.toBeNull();
    });

    // ------------------------------------------------------------------
    // A render that fails says so, and a page never mixes two formats
    // ------------------------------------------------------------------

    describe("a sheet that cannot be drawn", () => {
        const statusLine = () => document.querySelector<HTMLElement>(".gl-print-status");
        /** Waits for what the modal does on its own, past its debounce. */
        const settle = async (ms = 0) => {
            await new Promise((r) => setTimeout(r, ms));
            await flushMicrotasks();
        };
        const chooseFormat = (format: string) => {
            const select = document.querySelector<HTMLSelectElement>(".gl-print-format-select")!;
            select.value = format;
            select.dispatchEvent(new Event("change", { bubbles: true }));
        };
        let error: ReturnType<typeof vi.spyOn>;

        beforeEach(() => {
            error = vi.spyOn(console, "error").mockImplementation(() => {});
        });
        afterEach(() => error.mockRestore());

        // It went to the console alone: an empty preview, and not a word.
        it("🛑 says so in the window when the first render fails", async () => {
            _mockSessionInstance.waitReady.mockRejectedValue(new Error("context lost"));
            void openModal(makeEmpriseResult(), {});
            await settle();
            expect(statusLine()?.hidden).toBe(false);
            expect(statusLine()?.textContent).toBe("print.error.render");
        });

        it("says so when the format chosen cannot be drawn, and clears it once one is", async () => {
            void openModal(makeEmpriseResult(), {});
            await settle();
            _mockSessionInstance.resize.mockRejectedValueOnce(new Error("too large"));
            chooseFormat("A3");
            await settle(200);
            expect(statusLine()?.textContent).toBe("print.error.render");
            chooseFormat("A4");
            await settle(200);
            expect(statusLine()?.hidden).toBe(true);
        });

        // A canvas past what the device holds gives an empty address, and no error.
        it("takes an empty picture for a failure", async () => {
            createComposedCanvasMock.mockImplementation(async () => {
                const canvas = _mockComposedCanvas();
                canvas.toDataURL = () => "data:,";
                return canvas;
            });
            void openModal(makeEmpriseResult(), {});
            await settle();
            expect(statusLine()?.textContent).toBe("print.error.render");
        });

        it("names the tile source when the preview cannot be read back", async () => {
            createComposedCanvasMock.mockImplementation(async () => {
                const canvas = _mockComposedCanvas();
                canvas.toDataURL = () => {
                    throw new DOMException("Tainted canvas", "SecurityError");
                };
                return canvas;
            });
            void openModal(makeEmpriseResult(), {});
            await settle();
            expect(statusLine()?.textContent).toBe("print.error.tainted");
        });

        // The render server draws the page this browser cannot read back.
        it("leaves the export to the render server when the preview cannot be read back", async () => {
            createComposedCanvasMock.mockImplementation(async () => {
                const canvas = _mockComposedCanvas();
                canvas.toDataURL = () => {
                    throw new DOMException("Tainted canvas", "SecurityError");
                };
                return canvas;
            });
            void openModal(makeEmpriseResult(), {});
            await settle();
            const pdf = document.querySelector<HTMLButtonElement>(".gl-print-btn--pdf");
            expect(pdf?.disabled).toBe(false);
        });

        it("a page that cannot be drawn is no longer said to be being drawn", async () => {
            _mockSessionInstance.waitReady.mockRejectedValue(new Error("context lost"));
            void openModal(makeEmpriseResult(), {});
            await settle();
            const said = document.querySelector(".gl-print-preview-wrap [role=status]");
            expect(said?.textContent).toBe("");
            expect(document.querySelector<HTMLButtonElement>(".gl-print-btn--pdf")?.disabled).toBe(
                true
            );
        });

        it("says so when the page of an export cannot be composed", async () => {
            void openModal(makeEmpriseResult(), {});
            await settle();
            createComposedCanvasMock.mockRejectedValueOnce(new Error("chunk not loaded"));
            document.querySelector<HTMLButtonElement>(".gl-print-btn--pdf")!.click();
            await settle();
            expect(statusLine()?.textContent).toBe("print.error.render");
        });

        // Between the choice of a format and its render, the map held is still the previous
        // format's: composed for the new page, it would be drawn at another scale.
        it("🛑 composes nothing while the map held is another format's", async () => {
            void openModal(makeEmpriseResult(), {});
            await settle();
            createComposedCanvasMock.mockClear();
            chooseFormat("A3");
            const pdf = document.querySelector<HTMLButtonElement>(".gl-print-btn--pdf")!;
            expect(pdf.disabled).toBe(true);
            pdf.click();
            await flushMicrotasks();
            expect(createComposedCanvasMock).not.toHaveBeenCalled();
            await settle(200);
            expect(createComposedCanvasMock).toHaveBeenCalledTimes(1);
            expect(pdf.disabled).toBe(false);
        });

        it("🛑 prints no page without the legend it was asked for, and tries again", async () => {
            (globalThis as any).GeoLeaf.Legend = { getAllLayers: () => new Map() };
            prepareLegendMock.mockRejectedValueOnce(new Error("chunk not loaded"));
            void openModal(makeEmpriseResult(), { includeLegend: true });
            await settle();
            expect(createComposedCanvasMock).not.toHaveBeenCalled();
            expect(statusLine()?.textContent).toBe("print.error.render");
            document
                .querySelector(".gl-print-title-input, input[type=text]")!
                .dispatchEvent(new Event("input"));
            await settle(200);
            expect(createComposedCanvasMock).toHaveBeenCalledTimes(1);
            expect(statusLine()?.hidden).toBe(true);
        });

        it("reads the legend once, and lays the page out for it", async () => {
            (globalThis as any).GeoLeaf.Legend = { getAllLayers: () => new Map() };
            void openModal(makeEmpriseResult(), { includeLegend: true });
            await settle();
            chooseFormat("A3");
            await settle(200);
            expect(prepareLegendMock).toHaveBeenCalledTimes(1);
            const heights = createComposedCanvasMock.mock.calls.map(
                ([, zones]) => zones.legend.height
            );
            expect(heights).toEqual([42, 42]);
        });

        it("leaves a render the user has already moved on from", async () => {
            void openModal(makeEmpriseResult(), {});
            await settle();
            createComposedCanvasMock.mockClear();
            let finish = () => {};
            _mockSessionInstance.resize.mockImplementationOnce(
                () => new Promise<void>((r) => (finish = r))
            );
            chooseFormat("A3");
            await settle(200);
            chooseFormat("A4");
            finish();
            await flushMicrotasks();
            expect(createComposedCanvasMock).not.toHaveBeenCalled();
            await settle(200);
            expect(createComposedCanvasMock).toHaveBeenCalledTimes(1);
        });
    });
});
