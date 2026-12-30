/**
 * The share panel: declared to the interface, filled when it opens, up to date with the map.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/capabilities/permalink/share/share-qr.ts", () => ({
    generateQrSvg: vi.fn(() => Promise.resolve("<svg><rect/></svg>")),
}));
const get = vi.hoisted(() => vi.fn((): unknown => ({})));
vi.mock("../../../src/kernel/config/config-primitives.js", () => ({ Config: { get } }));

const { getShareConfig } = await import("../../../src/capabilities/permalink/share/config.ts");
const { buildShareUrl } = await import("../../../src/capabilities/permalink/share/share-link.ts");
const { mountSharePanel, unmountSharePanel } =
    await import("../../../src/capabilities/permalink/share/share-panel.ts");
const { Share } = await import("../../../src/capabilities/permalink/share/public-api.ts");
const { clearPanelPanes, preparePane, registerPaneHost, settlePane } =
    await import("../../../src/kernel/ui/panel-panes.ts");

const listeners = new Set<() => void>();
const map = {
    on: (_event: string, fn: () => void) => void listeners.add(fn),
    off: (_event: string, fn: () => void) => void listeners.delete(fn),
};

/** The least an interface does: it shows the pane it is asked for. */
let shown: string | null = null;
registerPaneHost({
    id: "test",
    isActive: () => true,
    open(id) {
        preparePane(id);
        shown = id;
        return true;
    },
    close() {
        if (shown) settlePane(shown);
        shown = null;
    },
});

function find<T extends HTMLElement>(selector: string): T {
    const found = document.querySelector<T>(selector);
    if (!found) throw new Error(`missing: ${selector}`);
    return found;
}

function goTo(search: string): void {
    window.history.replaceState(null, "", search);
}

beforeEach(() => {
    get.mockReturnValue({});
    mountSharePanel(map as never);
});

afterEach(() => {
    Share.closeShareDialog();
    unmountSharePanel();
    clearPanelPanes();
    goTo("/");
    vi.useRealTimers();
});

describe("the share panel", () => {
    it("opens by its façade, with the link of the view", () => {
        Share.openShareDialog();
        expect(shown).toBe("share");
        expect(Share.isOpen()).toBe(true);
        expect(find<HTMLInputElement>(".gl-share__link").value).toBe(buildShareUrl());
        Share.closeShareDialog();
        expect(Share.isOpen()).toBe(false);
    });

    it("gives the new link once the map has stopped, and listens to it only while open", () => {
        vi.useFakeTimers();
        Share.openShareDialog();
        goTo("/?gl_zoom=9");
        for (const tell of listeners) tell();
        vi.advanceTimersByTime(500);
        expect(find<HTMLInputElement>(".gl-share__link").value).toContain("gl_zoom=9");
        Share.closeShareDialog();
        expect(listeners.size).toBe(0);
    });

    it("leaves alone a link the user is selecting", () => {
        vi.useFakeTimers();
        Share.openShareDialog();
        const link = find<HTMLInputElement>(".gl-share__link");
        link.focus();
        goTo("/?gl_zoom=9");
        for (const tell of listeners) tell();
        vi.advanceTimersByTime(500);
        expect(link.isConnected).toBe(true);
        expect(link.value).not.toContain("gl_zoom=9");
    });

    it("copies the link, and says so to a screen reader", async () => {
        const writeText = vi.fn(() => Promise.resolve());
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
        Share.openShareDialog();
        const copy = find(".gl-share__copy");
        copy.click();
        await vi.waitFor(() => expect(copy.classList.contains("gl-is-success")).toBe(true));
        expect(writeText).toHaveBeenCalledWith(buildShareUrl());
        expect(find("[data-gl-key='share:copy']").dataset["glText"]).toBe(copy.textContent);
    });

    it("draws the QR code as one named image, and hands the focus to the copy button", async () => {
        Share.openShareDialog();
        const button = find(".gl-share__qr-btn");
        button.focus();
        button.click();
        await vi.waitFor(() => find(".gl-share__qr-container svg"));
        const image = find(".gl-share__qr-container");
        expect(image.getAttribute("role")).toBe("img");
        expect(image.getAttribute("aria-label")).toBeTruthy();
        expect(document.activeElement).toBe(find(".gl-share__copy"));
    });

    it("leaves nothing in the page once taken away", () => {
        Share.openShareDialog();
        unmountSharePanel();
        expect(document.querySelector(".gl-share")).toBeNull();
        expect(listeners.size).toBe(0);
    });
});

describe("the `modules.permalink.share` block", () => {
    it("is on unless the profile says otherwise, and the façade says the same", () => {
        expect(getShareConfig()).toEqual({ enabled: true });
        expect(Share.isEnabled()).toBe(true);
        get.mockReturnValue({ enabled: false });
        expect(Share.isEnabled()).toBe(false);
        expect(Share.getConfig()).toEqual({ enabled: false });
        expect(get).toHaveBeenCalledWith("modules.permalink.share", {});
    });
});
