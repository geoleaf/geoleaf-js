/**
 * The alternative of a gallery photo names the entity it shows.
 *
 * Each photo was « Image 1 sur 2 », in the panel, its thumbnails and the viewer alike: a
 * position, which says nothing of the picture (RGAA 1.3). The entity's name is the one fact
 * every photo of the gallery shares, so it follows the position: « Image 1 sur 2 — Musée ».
 * The dispatch table reads it from the layer's title field; a layer without one keeps the
 * position alone.
 */
import { describe, it, expect, afterEach, vi } from "vitest";

vi.mock("../../../src/capabilities/feature-info/convert.js", () => ({
    resolveTitleField: (layerId: string) => (layerId === "sites" ? "name" : null),
}));

import { renderGallery } from "../../../src/capabilities/feature-info/render/media.js";
import {
    LightboxManager,
    attachGalleryEvents,
} from "../../../src/capabilities/feature-info/render/lightbox.js";
import { renderFieldNode } from "../../../src/capabilities/feature-info/render/widget-dispatch.js";

const URLS = ["https://e.test/1.jpg", "https://e.test/2.jpg"];

afterEach(() => {
    document.querySelectorAll(".gl-poi-lightbox-global").forEach((n) => n.remove());
    document.body.innerHTML = "";
});

function alts(root: ParentNode): string[] {
    return [...root.querySelectorAll("img")].map((img) => img.alt);
}

describe("gallery alternatives — the entity named", () => {
    it("the main image and every thumbnail name the entity after the position", () => {
        const gallery = renderGallery({ field: "photos" } as never, URLS, "Musée du fleuve")!;
        expect(alts(gallery)).toEqual([
            "Image 1 sur 2 — Musée du fleuve",
            "Image 1 sur 2 — Musée du fleuve",
            "Image 2 sur 2 — Musée du fleuve",
        ]);
    });

    it("the viewer says it too, on opening and after a step", () => {
        const gallery = renderGallery({ field: "photos" } as never, URLS, "Musée du fleuve")!;
        const wrap = document.createElement("div");
        wrap.appendChild(gallery);
        document.body.appendChild(wrap);
        const viewer = new LightboxManager();
        attachGalleryEvents(wrap, viewer);

        wrap.querySelector<HTMLElement>(".gl-poi-gallery__main")!.click();
        const img = () => document.querySelector<HTMLImageElement>(".gl-poi-lightbox-global img");
        expect(img()?.alt).toBe("Image 1 sur 2 — Musée du fleuve");
        document.querySelector<HTMLElement>(".gl-poi-lightbox__next")!.click();
        expect(img()?.alt).toBe("Image 2 sur 2 — Musée du fleuve");
        viewer.close();
    });

    it("the dispatch table takes the name from the layer's title field", () => {
        const field = { field: "photos", type: "gallery" } as never;
        const node = renderFieldNode(field, URLS, { layerId: "sites" }, "sidepanel", {
            name: "Musée du fleuve",
            photos: URLS,
        })!;
        expect(alts(node)[0]).toBe("Image 1 sur 2 — Musée du fleuve");
    });

    it("a layer without a title field keeps the position alone", () => {
        const field = { field: "photos", type: "gallery" } as never;
        const node = renderFieldNode(field, URLS, { layerId: "other" }, "sidepanel", {
            photos: URLS,
        })!;
        expect(alts(node)[0]).toBe("Image 1 sur 2");
    });
});
