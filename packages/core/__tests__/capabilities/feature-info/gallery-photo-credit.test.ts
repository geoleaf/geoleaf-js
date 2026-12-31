/**
 * A gallery photo carries its credit, and the credit follows the photo shown.
 *
 * An entry is a bare address or `{ src, credit?, page? }`. The credit under the main image and
 * the one in the viewer change with the photo, never stay under a photo that has none, and are
 * not shifted by an entry whose address was refused. A gallery of bare addresses draws nothing
 * more than before.
 */
import { afterEach, describe, expect, it } from "vitest";
import { renderGallery } from "../../../src/capabilities/feature-info/render/media.js";
import {
    LightboxManager,
    attachGalleryEvents,
} from "../../../src/capabilities/feature-info/render/lightbox.js";

const FORT = {
    src: "https://e.test/1.jpg",
    credit: "A. Martin, CC BY 4.0",
    page: "https://e.test/p1",
};
const BARE = "https://e.test/2.jpg";
const PORT = { src: "https://e.test/3.jpg", credit: "B. Le Goff, CC0" };

let viewer: LightboxManager | null = null;

afterEach(() => {
    viewer?.close();
    document.body.innerHTML = "";
});

function mount(entries: unknown[]): HTMLElement {
    const wrap = document.createElement("div");
    const gallery = renderGallery({ field: "photos" } as never, entries);
    if (gallery) wrap.appendChild(gallery);
    document.body.appendChild(wrap);
    viewer = new LightboxManager();
    attachGalleryEvents(wrap, viewer);
    return wrap;
}

const line = (): HTMLElement | null => document.querySelector(".gl-poi-gallery__credit");
const shown = (): HTMLElement | null => document.querySelector(".gl-poi-lightbox__credit");
const thumb = (i: number): HTMLElement =>
    document.querySelectorAll<HTMLElement>(".gl-poi-gallery__thumb")[i]!;
const openViewer = (): void =>
    document.querySelector<HTMLElement>(".gl-poi-gallery__main")!.click();
const press = (key: string): void => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
};

describe("gallery — the credit of each photo", () => {
    it("a gallery of bare addresses draws no credit, in the panel nor in the viewer", () => {
        const wrap = mount([BARE, "https://e.test/4.jpg"]);
        expect(line()).toBeNull();
        expect(wrap.innerHTML).not.toContain("credit");
        openViewer();
        expect(shown()).toBeNull();
        expect(document.querySelector("[role=dialog]")?.hasAttribute("aria-describedby")).toBe(
            false
        );
    });

    it("an object draws its photo, and its credit links to its page", () => {
        mount([FORT]);
        expect(document.querySelector("img")?.src).toBe(FORT.src);
        const link = line()?.querySelector("a");
        expect(link?.textContent).toBe(FORT.credit);
        expect(link?.href).toBe(FORT.page);
        expect(link?.rel).toContain("noopener");
    });

    it("the credit follows the thumbnail chosen, and leaves a photo without one", () => {
        mount([FORT, BARE, PORT]);
        thumb(1).click();
        expect(line()?.hidden).toBe(true);
        expect(line()?.textContent).toBe("");
        thumb(2).click();
        expect(line()?.hidden).toBe(false);
        expect(line()?.textContent).toBe(PORT.credit);
        expect(line()?.querySelector("a")).toBeNull();
    });

    it("the viewer shows the credit of its photo, and keeps the panel in step", () => {
        mount([FORT, BARE, PORT]);
        openViewer();
        expect(shown()?.textContent).toBe(FORT.credit);
        press("ArrowRight");
        expect(shown()?.hidden).toBe(true);
        expect(line()?.hidden).toBe(true);
        press("ArrowRight");
        expect(shown()?.textContent).toBe(PORT.credit);
        expect(line()?.textContent).toBe(PORT.credit);
    });

    it("the viewer opens on the credit of the thumbnail chosen", () => {
        mount([FORT, BARE, PORT]);
        thumb(2).click();
        openViewer();
        expect(shown()?.textContent).toBe(PORT.credit);
    });

    it("a one-photo gallery credits its photo in the viewer too", () => {
        mount([FORT]);
        openViewer();
        expect(shown()?.querySelector("a")?.href).toBe(FORT.page);
    });

    it("an entry whose address is refused does not shift the credits", () => {
        mount([FORT, { src: "javascript:alert(1)", credit: "nobody" }, PORT]);
        openViewer();
        press("ArrowRight");
        expect(document.querySelector<HTMLImageElement>(".gl-poi-lightbox__image")?.src).toBe(
            PORT.src
        );
        expect(shown()?.textContent).toBe(PORT.credit);
    });

    it("an unsafe page leaves the credit as text, and markup stays text", () => {
        mount([{ src: BARE, credit: "<b>x</b>", page: "javascript:alert(1)" }]);
        expect(line()?.querySelector("a, b")).toBeNull();
        expect(line()?.textContent).toBe("<b>x</b>");
    });

    it("a page without a credit is its own link; other types are ignored", () => {
        mount([{ src: BARE, page: FORT.page }, { src: PORT.src, credit: 12 }, null]);
        expect(line()?.textContent).toBe(FORT.page);
        thumb(1).click();
        expect(line()?.hidden).toBe(true);
    });
});

describe("gallery credit — keyboard and screen reader", () => {
    it("a change of photo is said, and the dialog is described by the first credit", () => {
        mount([FORT, PORT]);
        openViewer();
        const dialog = document.querySelector("[role=dialog]")!;
        expect(dialog.getAttribute("aria-describedby")).toBe(shown()?.id);
        expect(shown()?.getAttribute("aria-live")).toBe("polite");
        expect(line()?.getAttribute("aria-live")).toBe("polite");
    });

    it("Tab reaches the credit's link inside the viewer and does not leave it", () => {
        mount([FORT, PORT]);
        openViewer();
        const link = shown()!.querySelector("a")!;
        link.focus();
        expect(document.activeElement).toBe(link);
        press("Tab");
        expect(document.querySelector("[role=dialog]")?.contains(document.activeElement)).toBe(
            true
        );
    });
});
