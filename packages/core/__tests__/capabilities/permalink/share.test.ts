/**
 * @vitest-environment happy-dom
 *
 * Share module.
 * Covers: buildShareUrl, openShareModal, copy flow, lazy QR loading.
 *
 * Uses happy-dom instead of jsdom because tsx@4.21.0 + webidl-conversions@8
 * + Node 18 trigger a require() failure in jsdom's URL module — same
 * workaround as @geoleaf-plugins/print.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";
vi.mock("../../../src/utils/log/index.js", () => ({
    Log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

// Mock the dynamic QR import — must return a factory matching the real
// qrcode-generator API surface used by share-qr.ts.
const mockMake = vi.hoisted(() => vi.fn());
const mockAddData = vi.hoisted(() => vi.fn());
const mockCreateSvgTag = vi.hoisted(() => vi.fn(() => "<svg><rect/></svg>"));
vi.mock("qrcode-generator", () => ({
    default: vi.fn(() => ({
        addData: mockAddData,
        make: mockMake,
        createSvgTag: mockCreateSvgTag,
    })),
}));

import { buildShareUrl } from "../../../src/capabilities/permalink/share/share-link.ts";
import {
    openShareModal,
    closeShareModal,
    isShareModalOpen,
} from "../../../src/capabilities/permalink/share/share-modal.ts";
import {
    generateQrSvg,
    _resetQrLoaderForTests,
} from "../../../src/capabilities/permalink/share/share-qr.ts";
import { Share } from "../../../src/capabilities/permalink/share/public-api.ts";

/** Narrow a value the test relies on; throws, like the untyped access it replaces. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing: ${what}`);
    return value;
}

// ─── buildShareUrl ──────────────────────────────────────────────────────────
describe("buildShareUrl", () => {
    test("returns window.location.href when available", () => {
        // happy-dom default href
        expect(typeof buildShareUrl()).toBe("string");
        expect(buildShareUrl()).toBe(window.location.href);
    });
});

// ─── share-modal ────────────────────────────────────────────────────────────
describe("share-modal", () => {
    afterEach(() => {
        closeShareModal();
    });

    test("openShareModal injects a dialog into the DOM", () => {
        openShareModal();
        expect(isShareModalOpen()).toBe(true);
        const overlay = document.getElementById("gl-share-modal");
        expect(overlay).toBeTruthy();
        expect(must(overlay, "overlay").getAttribute("role")).toBe("dialog");
        expect(must(overlay, "overlay").getAttribute("aria-modal")).toBe("true");
    });

    test("URL input value matches buildShareUrl()", () => {
        openShareModal();
        const input = document.querySelector<HTMLInputElement>(".gl-share-modal__link");
        expect(input).toBeTruthy();
        expect(must(input, "input").value).toBe(buildShareUrl());
        expect(must(input, "input").readOnly).toBe(true);
    });

    test("calling openShareModal twice is idempotent", () => {
        openShareModal();
        openShareModal();
        const overlays = document.querySelectorAll("#gl-share-modal");
        expect(overlays.length).toBe(1);
    });

    test("ESC key closes the modal", () => {
        openShareModal();
        const e = new KeyboardEvent("keydown", { key: "Escape", bubbles: true });
        document.dispatchEvent(e);
        expect(isShareModalOpen()).toBe(false);
    });

    test("clicking the close button closes the modal", () => {
        openShareModal();
        const close = must(
            document.querySelector<HTMLElement>(".gl-share-modal__close"),
            "close button"
        );
        close.click();
        expect(isShareModalOpen()).toBe(false);
    });

    test("showing the QR code keeps the focus IN the dialog — on the copy button", async () => {
        // The QR button, focused by the keyboard, was disabled then hidden: the focus fell to
        // <body> and the next tabs walked the page behind the modal.
        openShareModal();
        const qrBtn = must(
            document.querySelector<HTMLElement>(".gl-share-modal__qr-btn"),
            "QR button"
        );
        qrBtn.focus();
        qrBtn.click();
        await vi.waitFor(() =>
            expect(document.querySelector(".gl-share-modal__qr-container svg")).not.toBeNull()
        );
        expect(document.activeElement).toBe(document.querySelector(".gl-share-modal__copy"));
    });

    // The drawn code landed in an `aria-live` container: a screen reader read the raw SVG
    // markup or nothing, and the code itself had no name. « Copied » changed the button's
    // text only, which a screen reader does not re-read on its own.
    test("the QR code is ONE named image, outside any live region", async () => {
        openShareModal();
        must(document.querySelector<HTMLElement>(".gl-share-modal__qr-btn"), "QR button").click();
        await vi.waitFor(() =>
            expect(document.querySelector(".gl-share-modal__qr-container svg")).not.toBeNull()
        );
        const container = document.querySelector(".gl-share-modal__qr-container");
        expect(must(container, "QR container").hasAttribute("aria-live")).toBe(false);
        expect(must(container, "QR container").getAttribute("role")).toBe("img");
        expect(must(container, "QR container").getAttribute("aria-label")).toBeTruthy();
    });

    test("the copy outcome is announced, not only written on the button", async () => {
        Object.defineProperty(navigator, "clipboard", {
            value: { writeText: vi.fn(() => Promise.resolve()) },
            configurable: true,
        });
        openShareModal();
        const copyBtn = must(
            document.querySelector<HTMLElement>(".gl-share-modal__copy"),
            "copy button"
        );
        copyBtn.click();
        await vi.waitFor(() => expect(copyBtn.classList.contains("gl-is-success")).toBe(true));
        const said = document.querySelector<HTMLElement>("[data-gl-key='share:copy']");
        expect(said?.dataset.glText).toBe(copyBtn.textContent);
    });

    test("copy button calls navigator.clipboard.writeText", async () => {
        const writeText = vi.fn(() => Promise.resolve());
        Object.defineProperty(navigator, "clipboard", {
            value: { writeText },
            configurable: true,
        });
        openShareModal();
        const copyBtn = must(
            document.querySelector<HTMLElement>(".gl-share-modal__copy"),
            "copy button"
        );
        copyBtn.click();
        await Promise.resolve();
        await Promise.resolve();
        expect(writeText).toHaveBeenCalledWith(buildShareUrl());
    });
});

// ─── share-qr ───────────────────────────────────────────────────────────────
describe("share-qr (lazy)", () => {
    beforeEach(() => {
        _resetQrLoaderForTests();
        mockAddData.mockClear();
        mockMake.mockClear();
        mockCreateSvgTag.mockClear();
    });

    test("does NOT load qrcode-generator at import time", () => {
        // Initial import should not trigger the lazy chunk. The mock factory is
        // only called when generateQrSvg() runs.
        expect(mockAddData).not.toHaveBeenCalled();
        expect(mockMake).not.toHaveBeenCalled();
    });

    test("generateQrSvg loads qrcode-generator on first call and returns SVG", async () => {
        const url = "https://example.com/?gl_lat=48&gl_lng=2&gl_zoom=10";
        const svg = await generateQrSvg(url);
        expect(svg).toContain("<svg");
        expect(mockAddData).toHaveBeenCalledWith(url);
        expect(mockMake).toHaveBeenCalled();
        expect(mockCreateSvgTag).toHaveBeenCalled();
    });

    test("subsequent calls reuse the cached factory (no second import)", async () => {
        await generateQrSvg("a");
        await generateQrSvg("b");
        // addData was called once per URL, but the factory itself is memoised.
        expect(mockAddData).toHaveBeenCalledTimes(2);
    });
});

// ─── Share facade ───────────────────────────────────────────────────────────
describe("Share facade", () => {
    afterEach(() => Share.closeShareDialog());

    test("exposes openShareDialog / closeShareDialog / getShareUrl / isOpen", () => {
        expect(typeof Share.openShareDialog).toBe("function");
        expect(typeof Share.closeShareDialog).toBe("function");
        expect(typeof Share.getShareUrl).toBe("function");
        expect(typeof Share.isOpen).toBe("function");
    });

    test("Share.getShareUrl returns the same value as buildShareUrl", () => {
        expect(Share.getShareUrl()).toBe(buildShareUrl());
    });

    test("Share.openShareDialog opens the modal", () => {
        Share.openShareDialog();
        expect(Share.isOpen()).toBe(true);
    });
});
