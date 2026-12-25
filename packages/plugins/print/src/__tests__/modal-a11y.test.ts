/**
 * The print preview modal, read as an assistive technology reads it.
 *
 * ## The defects this pins
 *
 * The modal was a bare `div` over the page: no dialog role, no name, no focus trap — Tab left
 * it for the page underneath — and the focus fell to `<body>` when it closed. Its close button
 * said "Fermer" in every language, its options were four loose checkboxes with no group, its
 * preview an image with an empty `alt`, and "redefine the extent" a link to `#` posing as a
 * button.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";

const { sessionMock, composeMock } = vi.hoisted(() => ({
    composeMock: vi.fn(),
    sessionMock: {
        waitReady: vi.fn(),
        resize: vi.fn(),
        getCanvas: vi.fn(),
        destroy: vi.fn(),
    },
}));

vi.mock("../offscreen-render.js", () => ({
    OffscreenSession: vi.fn().mockImplementation(
        class {
            constructor() {
                return sessionMock;
            }
        } as unknown as (...args: unknown[]) => unknown
    ),
}));
vi.mock("../layout-composer.js", async (importActual) => ({
    ...(await importActual<typeof import("../layout-composer.js")>()),
    createComposedCanvas: composeMock,
}));

import { openModal } from "../modal-open.js";
import { empriseFromBounds } from "../emprise-result.js";
import type { EmpriseResult } from "../emprise-selector.js";

const LABELS: Record<string, string> = {
    "print.modal.title": "Print / Export",
    "print.modal.close": "Close",
    "print.modal.options": "Page elements",
    "print.modal.previewAlt": "Preview of the {format} page, scale 1:{scale}",
};

function emprise(): EmpriseResult {
    return {
        bbox: { minLng: 2.3, minLat: 48.85, maxLng: 2.4, maxLat: 48.9 },
        scaleDenominator: 25_000,
        orientation: "landscape",
        center: { lng: 2.35, lat: 48.875 },
    };
}

function tick(): Promise<void> {
    return new Promise((r) => setTimeout(r, 0));
}

function dialog(): HTMLElement {
    return document.querySelector<HTMLElement>('[role="dialog"]')!;
}

beforeEach(() => {
    const gl = installMockGeoLeaf() as unknown as Record<string, unknown>;
    gl.I18n = { getLabel: (k: string) => LABELS[k] ?? k };
    vi.clearAllMocks();
    sessionMock.waitReady.mockResolvedValue(undefined);
    sessionMock.resize.mockResolvedValue(undefined);
    sessionMock.getCanvas.mockImplementation(() => document.createElement("canvas"));
    composeMock.mockImplementation(async () => document.createElement("canvas"));
});

afterEach(() => {
    document.querySelector<HTMLButtonElement>(".gl-print-modal__close")?.click();
    uninstallMockGeoLeaf();
    document.body.innerHTML = "";
});

describe("print modal — a dialog", () => {
    it("is a modal dialog named by its heading", async () => {
        void openModal(emprise(), {});
        await tick();
        const box = dialog();
        expect(box).not.toBeNull();
        expect(box.getAttribute("aria-modal")).toBe("true");
        const heading = document.getElementById(box.getAttribute("aria-labelledby") ?? "");
        expect(heading?.textContent).toBe("Print / Export");
    });

    it("keeps the focus inside: Tab from the last control goes back to the first", async () => {
        void openModal(emprise(), {});
        await tick();
        const focusables = [
            ...dialog().querySelectorAll<HTMLElement>("button, input, select, textarea"),
        ].filter((el) => !el.closest("[hidden]"));
        focusables.at(-1)!.focus();
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
        expect(document.activeElement).toBe(focusables[0]);
    });

    it("gives the focus back to the control that opened the flow", async () => {
        const opener = document.createElement("button");
        document.body.appendChild(opener);
        const done = openModal(emprise(), {}, opener);
        await tick();
        expect(dialog().contains(document.activeElement)).toBe(true);
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(await done).toBeNull();
        expect(document.activeElement).toBe(opener);
    });

    it("names its close button in the active language", async () => {
        void openModal(emprise(), {});
        await tick();
        const close = document.querySelector(".gl-print-modal__close");
        expect(close?.getAttribute("aria-label")).toBe("Close");
    });
});

describe("print modal — its content", () => {
    it("groups the page elements under one legend", async () => {
        void openModal(emprise(), {});
        await tick();
        const group = document.getElementById("gl-print-chk-scale")?.closest("fieldset");
        expect(group?.querySelector("legend")?.textContent).toBe("Page elements");
        expect(group?.contains(document.getElementById("gl-print-chk-north"))).toBe(true);
    });

    it("lays no image without `src` while the preview is composed, then shows it", async () => {
        void openModal(emprise(), { defaultFormat: "A4" });
        // Before the first composition: invalid HTML if an `<img>` stood there without `src`.
        expect(document.querySelectorAll("img:not([src])")).toHaveLength(0);
        await tick();
        await tick();
        const img = document.querySelector<HTMLImageElement>(".gl-print-preview-img");
        expect(img?.getAttribute("src")).toBeTruthy();
        expect(img?.nextElementSibling?.classList.contains("gl-print-spinner")).toBe(true);
    });

    it("says which page the preview shows", async () => {
        void openModal(emprise(), { defaultFormat: "A4" });
        await tick();
        await tick();
        const img = document.querySelector<HTMLImageElement>(".gl-print-preview-img")!;
        expect(img.alt).toMatch(/^Preview of the A4 page, scale 1:25.000$/);
    });

    it("offers « redefine the extent » as a real button, which redefines", async () => {
        const done = openModal(emprise(), {});
        await tick();
        const redefine = document.querySelector(".gl-print-redefine")!;
        expect(redefine.tagName).toBe("BUTTON");
        expect(redefine.getAttribute("type")).toBe("button");
        (redefine as HTMLButtonElement).click();
        expect(await done).toBe("redefine");
    });
});

describe("empriseFromBounds — an extent chosen from the keyboard", () => {
    const map = {
        // 100 px per degree of longitude, 200 per degree of latitude, y downwards.
        project: ([lng, lat]: [number, number]) => ({ x: lng * 100, y: -lat * 200 }),
        unproject: ([x, y]: [number, number]) => ({ lng: x / 100, lat: -y / 200 }),
    };

    it("centres the print on what the screen shows, not on the middle of the degrees", () => {
        // Measured on a map pitched at 60°: the current view's bounds reach the horizon, and
        // their east edge is the far corner's, so the box's south-east corner projects to
        // x = 3407 on a 1440 × 900 screen. The print centres on the middle of the box as the
        // screen shows it — clipped to the screen —, which is the map's centre.
        const corners: Record<string, { x: number; y: number }> = {
            "-120.3,25.8": { x: 0, y: 0 },
            "-6.7,25.8": { x: 1440, y: 0 },
            "-120.3,-53.3": { x: -1967, y: 900 },
            "-6.7,-53.3": { x: 3407, y: 900 },
        };
        const pitched = {
            project: ([lng, lat]: [number, number]) => corners[`${lng},${lat}`]!,
            unproject: ([x, y]: [number, number]) =>
                x === 720 && y === 450 ? { lng: -63.5, lat: -40.4 } : { lng: NaN, lat: NaN },
            getContainer: () => ({ clientWidth: 1440, clientHeight: 900 }),
        };
        const result = empriseFromBounds(pitched, {
            north: 25.8,
            south: -53.3,
            east: -6.7,
            west: -120.3,
        });
        expect(result.center).toEqual({ lng: -63.5, lat: -40.4 });
        expect(result.orientation).toBe("landscape");
    });

    it("keeps the box, its centre and the scale of the map", () => {
        const gl = (globalThis as { GeoLeaf?: Record<string, unknown> }).GeoLeaf!;
        gl.Utils = { ScaleUtils: { calculateMapScale: () => 50_000 } };
        const result = empriseFromBounds(map, { north: 49, south: 48, east: 3, west: 2 });
        expect(result.bbox).toEqual({ minLng: 2, maxLng: 3, minLat: 48, maxLat: 49 });
        expect(result.center).toEqual({ lng: 2.5, lat: 48.5 });
        expect(result.scaleDenominator).toBe(50_000);
    });

    it("lays the page out by the extent's shape on screen", () => {
        // 1° × 1°: 100 px wide, 200 px tall on this map — a portrait page.
        expect(empriseFromBounds(map, { north: 49, south: 48, east: 3, west: 2 }).orientation).toBe(
            "portrait"
        );
        expect(empriseFromBounds(map, { north: 49, south: 48, east: 5, west: 2 }).orientation).toBe(
            "landscape"
        );
    });
});
