/**
 * The side-panel gallery is reachable from the keyboard.
 *
 * The main image and the thumbnails used to be `<div>`s with click listeners only: no tab
 * stop, no role, so the image viewer could never be opened without a mouse, and the viewer's
 * focus restitution fell back on whatever held focus at click time. Each image now sits in a
 * real `<button>`: Tab reaches it, Enter and Space activate it natively, and closing the
 * viewer hands focus back to the button that opened it. The alternative texts go through
 * the dictionaries instead of a hard-coded English « Image n ».
 */
import { describe, it, expect, afterEach } from "vitest";
import { renderGallery } from "../../../src/capabilities/feature-info/render/media.js";
import {
    LightboxManager,
    attachGalleryEvents,
} from "../../../src/capabilities/feature-info/render/lightbox.js";

const URLS = ["https://e.test/1.jpg", "https://e.test/2.jpg", "https://e.test/3.jpg"];

afterEach(() => {
    document.querySelectorAll(".gl-poi-lightbox-global").forEach((n) => n.remove());
    document.body.innerHTML = "";
});

function mount(urls: string[]): { wrap: HTMLElement; viewer: LightboxManager } {
    const gallery = renderGallery({ field: "photos" } as never, urls);
    const wrap = document.createElement("div");
    if (gallery) wrap.appendChild(gallery);
    document.body.appendChild(wrap);
    const viewer = new LightboxManager();
    attachGalleryEvents(wrap, viewer);
    return { wrap, viewer };
}

function main(wrap: HTMLElement): HTMLElement {
    const node = wrap.querySelector<HTMLElement>(".gl-poi-gallery__main");
    if (!node) throw new Error("no main image container");
    return node;
}

function thumbs(wrap: HTMLElement): HTMLElement[] {
    return Array.from(wrap.querySelectorAll<HTMLElement>(".gl-poi-gallery__thumb"));
}

describe("galerie de la fiche au clavier", () => {
    it("l'image principale et chaque vignette sont des boutons", () => {
        const { wrap } = mount(URLS);
        expect(main(wrap).tagName).toBe("BUTTON");
        expect(main(wrap).getAttribute("type")).toBe("button");
        for (const thumb of thumbs(wrap)) {
            expect(thumb.tagName).toBe("BUTTON");
            expect(thumb.getAttribute("type")).toBe("button");
        }
    });

    it("la vignette active est exposée, et seulement elle", () => {
        const { wrap } = mount(URLS);
        const [first, second] = thumbs(wrap);
        expect(first?.getAttribute("aria-current")).toBe("true");
        expect(second?.hasAttribute("aria-current")).toBe(false);
        second?.click();
        expect(first?.hasAttribute("aria-current")).toBe(false);
        expect(second?.getAttribute("aria-current")).toBe("true");
    });

    it("les textes alternatifs disent la position, sans « Image 1 » en dur", () => {
        const { wrap } = mount(URLS);
        const mainImg = main(wrap).querySelector("img");
        expect(mainImg?.alt).toBe("Image 1 sur 3");
        expect(thumbs(wrap)[2]?.querySelector("img")?.alt).toBe("Image 3 sur 3");
        thumbs(wrap)[1]?.click();
        expect(mainImg?.alt).toBe("Image 2 sur 3");
    });

    it("activer l'image principale ouvre la visionneuse, et la fermer rend le focus", () => {
        const { wrap, viewer } = mount(URLS);
        const button = main(wrap);
        button.focus();
        // A keyboard Enter on a <button> dispatches `click` on the button itself.
        button.click();
        expect(viewer.isOpen()).toBe(true);
        const img = document.querySelector<HTMLImageElement>(".gl-poi-lightbox-global img");
        expect(img?.alt).toBe("Image 1 sur 3");
        viewer.close();
        expect(document.activeElement).toBe(button);
    });

    it("une seule photo : le bouton ouvre la visionneuse, et la fermer rend le focus", () => {
        const { wrap, viewer } = mount([URLS[0] as string]);
        const button = main(wrap);
        button.focus();
        button.click();
        expect(viewer.isOpen()).toBe(true);
        viewer.close();
        expect(document.activeElement).toBe(button);
    });
});
