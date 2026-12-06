/**
 * The print flow from the keyboard.
 *
 * ## The defect this pins
 *
 * The extent was drawn with a pointer and nothing else: the overlay held the map, and a keyboard
 * user could only leave it with Escape. When the core's map-access capability is there, the
 * overlay now offers a button that hands the choice to it — the current view first, or two
 * designated corners — and the extent chosen opens the preview like a drawn one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    getNativeMap: vi.fn<() => unknown>(() => null),
    openModal: vi.fn(),
    closeOpenModal: vi.fn(),
    pickExtent: vi.fn(),
}));

vi.mock("../internal.js", () => ({ _getNativeMap: mocks.getNativeMap }));
vi.mock("../modal-open.js", () => ({
    openModal: mocks.openModal,
    closeOpenModal: mocks.closeOpenModal,
}));

import { closePrintFlows, openPrintFlow } from "../flow.js";

type Carrier = { GeoLeaf?: Record<string, unknown> };
const carrier = globalThis as Carrier;

let container: HTMLElement;
let opener: HTMLButtonElement;

function keyboardButton(): HTMLButtonElement | null {
    return container.querySelector<HTMLButtonElement>(".gl-emprise-keyboard");
}

function overlayShown(): boolean {
    const overlay = container.querySelector<HTMLElement>(".gl-emprise-overlay");
    return !!overlay && overlay.style.display !== "none";
}

function tick(): Promise<void> {
    return new Promise((r) => setTimeout(r, 0));
}

beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
    container = document.createElement("div");
    container.getBoundingClientRect = () =>
        ({ left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300 }) as DOMRect;
    opener = document.createElement("button");
    document.body.append(opener, container);
    opener.focus();
    mocks.getNativeMap.mockReturnValue({
        getContainer: () => container,
        unproject: () => ({ lng: 2.35, lat: 48.85 }),
        project: ([lng, lat]: [number, number]) => ({ x: lng * 100, y: -lat * 100 }),
    });
    mocks.openModal.mockImplementation(() => new Promise(() => undefined));
    carrier.GeoLeaf = {
        MapAccess: {
            isEnabled: () => true,
            openFeature: vi.fn(),
            pickPoint: vi.fn(),
            startPointSession: vi.fn(),
            pickExtent: mocks.pickExtent,
        },
        I18n: { getLabel: (k: string) => k },
    };
});

afterEach(() => {
    closePrintFlows();
    delete carrier.GeoLeaf;
});

describe("print flow — choosing the extent from the keyboard", () => {
    it("offers the keyboard a way in, and puts the focus on it", () => {
        void openPrintFlow();
        expect(keyboardButton()).not.toBeNull();
        expect(document.activeElement).toBe(keyboardButton());
    });

    it("opens the preview on the extent the capability returns", async () => {
        mocks.pickExtent.mockResolvedValue({ north: 49, south: 48, east: 4, west: 2 });
        void openPrintFlow();
        keyboardButton()!.click();
        expect(overlayShown()).toBe(false);
        await tick();
        expect(mocks.pickExtent).toHaveBeenCalledWith({ prompt: "print.emprise.prompt" });
        const [result, , returnFocusTo] = mocks.openModal.mock.calls[0]!;
        expect(result).toMatchObject({
            bbox: { minLng: 2, maxLng: 4, minLat: 48, maxLat: 49 },
            orientation: "landscape",
        });
        expect(returnFocusTo).toBe(opener);
    });

    it("returns to the selector when the choice is cancelled", async () => {
        mocks.pickExtent.mockResolvedValue(null);
        void openPrintFlow();
        keyboardButton()!.click();
        await tick();
        expect(mocks.openModal).not.toHaveBeenCalled();
        expect(overlayShown()).toBe(true);
    });

    it("offers nothing more without the capability: the pointer way stays as it was", () => {
        delete carrier.GeoLeaf;
        void openPrintFlow();
        expect(overlayShown()).toBe(true);
        expect(keyboardButton()).toBeNull();
    });
});
