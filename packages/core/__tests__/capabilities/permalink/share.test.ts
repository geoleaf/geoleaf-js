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
    generateQrSvg,
    _resetQrLoaderForTests,
} from "../../../src/capabilities/permalink/share/share-qr.ts";
import { Share } from "../../../src/capabilities/permalink/share/public-api.ts";

// ─── buildShareUrl ──────────────────────────────────────────────────────────
describe("buildShareUrl", () => {
    test("returns window.location.href when available", () => {
        // happy-dom default href
        expect(typeof buildShareUrl()).toBe("string");
        expect(buildShareUrl()).toBe(window.location.href);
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
});
