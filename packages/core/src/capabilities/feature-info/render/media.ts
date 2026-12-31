/*!
 * GeoLeaf Core (feature-info capability) — Ported renderers: media (image + gallery)
 * © 2026 Mattieu Pottier — MIT License
 *
 * Self-contained port of the pre-extraction core `MediaRenderers`. Produces the
 * exact same DOM structure and `gl-poi-*` class names as the original, but as
 * plain functions with zero dependency on core, the field-renderer package, or
 * any sibling package. URLs assigned to `img.src` are always validated through
 * {@link safeUrl}; renders are skipped when the URL is unsafe.
 * https://geoleaf.dev
 */

import { el, i18n, safeUrl } from "./dom.js";
import type { RenderField } from "./dom.js";
import {
    createCreditLine,
    creditOf,
    hasCredit,
    photoSource,
    showCredit,
    tagCredit,
} from "./photo-credit.js";

/**
 * Alternative text of the gallery image at `index` among `total`: "Image 2 of 3 — River
 * museum" in English, the position through the `aria.lightbox.counter` key of the six
 * dictionaries, then the entity the photos show. A position alone says nothing of the
 * picture (RGAA 1.3): the entity's name is the one fact every photo of the gallery shares.
 * Shared by the gallery, its thumbnails and the viewer, so the three never disagree.
 *
 * @param index Zero-based position of the image.
 * @param total Number of images in the gallery.
 * @param name The entity's name; the position alone when it is empty.
 * @returns The translated alternative.
 */
export function imagePositionLabel(index: number, total: number, name?: string): string {
    const position = i18n("aria.lightbox.counter", "Image {0} sur {1}")
        .replace("{0}", String(index + 1))
        .replace("{1}", String(total));
    const entity = name?.trim();
    return entity ? `${position} — ${entity}` : position;
}

/**
 * Builds a `<button type="button">` carrying `className` and `attrs`: a gallery image is an
 * action (open the viewer, show this photo), so it gets a native button — focusable, and
 * activated by Enter and Space without a key handler of its own.
 */
function imageButton(className: string, attrs: Record<string, string>): HTMLElement {
    return el("button", className, { type: "button", ...attrs });
}

/**
 * Renders a single image, hero or normal, matching the original
 * `gl-poi-sidepanel__photo` structure.
 *
 * The wrapper carries `gl-poi-sidepanel__photo`, plus the
 * `gl-poi-sidepanel__photo--hero` modifier when `config.variant === "hero"`.
 * The inner `<img>` is lazy-loaded and alt-labelled from `config.label`,
 * falling back to the translated `aria.feature_info.photo` (« Photo »).
 *
 * @param config Field configuration (`variant`, `label`).
 * @param value Candidate image URL (any type; only safe string URLs render).
 * @returns The photo `<div>` element, or `null` when the URL is empty/unsafe.
 */
export function renderImage(config: RenderField, value: unknown): HTMLElement | null {
    if (!value) return null;

    const url = safeUrl(value);
    if (!url) return null;

    const className =
        config.variant === "hero"
            ? "gl-poi-sidepanel__photo gl-poi-sidepanel__photo--hero"
            : "gl-poi-sidepanel__photo";

    const photoDiv = el("div", className);
    const img = el("img", undefined, {
        src: url,
        alt: config.label || i18n("aria.feature_info.photo", "Photo"),
        loading: "lazy",
    });

    photoDiv.appendChild(img);
    return photoDiv;
}

/**
 * Builds the gallery's main image container (`gl-poi-gallery__main`), a `<button>` that
 * opens the image viewer (wired by `attachGalleryEvents`).
 *
 * The container always carries `data-gallery-index="0"`; the `<img>` is only
 * appended when the URL passes {@link safeUrl}, so an unsafe first image yields
 * an empty main container, hidden and out of the tab order (a button with nothing
 * to open would be a dead tab stop).
 *
 * @param entry The gallery's first entry: a candidate URL, or an object holding it.
 * @param total Number of images in the gallery, for the position label.
 * @param name The entity's name, for the alternative.
 * @returns The main-image `<button>` element.
 */
function createMainImage(entry: unknown, total: number, name?: string): HTMLElement {
    const mainDiv = imageButton("gl-poi-gallery__main", { "data-gallery-index": "0" });

    const url = safeUrl(photoSource(entry));
    if (url) {
        const mainImg = el("img", undefined, {
            src: url,
            alt: imagePositionLabel(0, total, name),
            loading: "lazy",
        });
        tagCredit(mainImg, entry);
        mainDiv.appendChild(mainImg);
    } else {
        mainDiv.hidden = true;
    }
    return mainDiv;
}

/** What a thumbnail changes when it is chosen: the photo shown large, and its credit. */
interface GalleryStage {
    /** The main-image container: its `<img>` is the swap target, and it carries `data-gallery-index`. */
    readonly mainDiv: HTMLElement;
    /** The line under the main image, or `null` in a gallery without credit. */
    readonly creditLine: HTMLElement | null;
}

/**
 * Builds a single thumbnail (`gl-poi-gallery__thumb`), a `<button>`, and wires its
 * click to swap the gallery's main image and move the `active` class and
 * `aria-current` — the behaviour of the original `_createThumbnail`, exposed to
 * assistive technologies.
 *
 * The first thumbnail (`index === 0`) starts active. An unsafe thumbnail URL
 * yields an empty, hidden, non-interactive thumbnail (no `<img>`, no click
 * handler) rather than an unsafe `img.src` sink.
 *
 * @param entry The gallery entry: a candidate URL, or an object holding it.
 * @param index Zero-based position of the thumbnail in the gallery.
 * @param stage The photo shown large and its credit, which the thumbnail changes.
 * @param thumbsDiv The thumbnails container (used to clear sibling `active`).
 * @param total Number of images in the gallery, for the position label.
 * @param name The entity's name, for the alternative.
 * @returns The thumbnail `<button>` element.
 */
function createThumbnail(
    entry: unknown,
    index: number,
    { mainDiv, creditLine }: GalleryStage,
    thumbsDiv: HTMLElement,
    total: number,
    name?: string
): HTMLElement {
    const thumbDiv = imageButton(
        index === 0 ? "gl-poi-gallery__thumb active" : "gl-poi-gallery__thumb",
        index === 0
            ? { "data-index": index.toString(), "aria-current": "true" }
            : { "data-index": index.toString() }
    );

    // Validate the thumbnail URL once; an unsafe URL yields an empty
    // (non-interactive) thumbnail rather than an unsafe img.src sink.
    const url = safeUrl(photoSource(entry));
    if (!url) {
        thumbDiv.hidden = true;
        return thumbDiv;
    }

    const imgThumb = el("img", undefined, {
        src: url,
        alt: imagePositionLabel(index, total, name),
        loading: "lazy",
    });

    tagCredit(imgThumb, entry);
    thumbDiv.appendChild(imgThumb);

    // Click handler swaps the main image and moves the active marker.
    thumbDiv.addEventListener(
        "click",
        (e: Event) => {
            e.preventDefault();
            e.stopPropagation();

            // Remove the active marker from every thumbnail.
            const allThumbs = thumbsDiv.querySelectorAll(".gl-poi-gallery__thumb");
            allThumbs.forEach((t: Element) => {
                t.classList.remove("active");
                t.removeAttribute("aria-current");
            });

            // Mark the clicked thumbnail active.
            thumbDiv.classList.add("active");
            thumbDiv.setAttribute("aria-current", "true");

            // Swap the main image (url already validated above), and the credit with it.
            const mainImg = mainDiv.querySelector<HTMLImageElement>("img");
            if (mainImg) {
                mainImg.src = url;
                mainImg.alt = imagePositionLabel(index, total, name);
                showCredit(creditLine, creditOf(imgThumb));
            }
            mainDiv.setAttribute("data-gallery-index", index.toString());
        },
        true
    );

    return thumbDiv;
}

/**
 * Builds the thumbnails strip (`gl-poi-gallery__thumbnails`) for a gallery,
 * one thumbnail per entry, each wired to swap the main image.
 *
 * @param gallery The entries: candidate image URLs, or objects holding one.
 * @param stage The photo shown large and its credit, which each thumbnail changes.
 * @param name The entity's name, for the alternatives.
 * @returns The thumbnails `<div>` element.
 */
function createThumbnails(gallery: unknown[], stage: GalleryStage, name?: string): HTMLElement {
    const thumbsDiv = el("div", "gl-poi-gallery__thumbnails");

    gallery.forEach((entry: unknown, index: number) => {
        const thumbDiv = createThumbnail(entry, index, stage, thumbsDiv, gallery.length, name);
        thumbsDiv.appendChild(thumbDiv);
    });

    return thumbsDiv;
}

/**
 * Builds the line under the main image, filled with the credit of the photo it shows.
 *
 * @param gallery The entries of the gallery.
 * @param mainDiv The gallery's main-image container.
 * @returns The line, or `null` when no entry has a credit.
 */
function createGalleryCredit(gallery: unknown[], mainDiv: HTMLElement): HTMLElement | null {
    if (!gallery.some(hasCredit)) return null;
    const line = createCreditLine("gl-poi-gallery__credit");
    const mainImg = mainDiv.querySelector<HTMLImageElement>("img");
    if (mainImg) showCredit(line, creditOf(mainImg));
    return line;
}

/**
 * Renders an image gallery with a main image and, when more than one image is
 * present, a thumbnails strip — matching the original `gl-poi-gallery`
 * structure. Each URL is validated via {@link safeUrl}; unsafe URLs are skipped
 * at their sink.
 *
 * Every image's alternative names the entity (`name`), and the gallery carries the name in
 * `data-gallery-name` for the viewer, which reads it back ({@link attachGalleryEvents}).
 *
 * An entry is a URL, or an object `{ src, credit?, page? }`. The credit of the photo shown is
 * written under the main image and changes with it; it links to `page` when there is one. A
 * gallery in which no entry has a credit draws no line for it.
 *
 * @param _config Field configuration (unused; kept for a uniform renderer signature).
 * @param value Array of image URLs, of objects holding one, or of both.
 * @param name The entity's name; the alternatives say the position alone without it.
 * @returns The gallery `<div>` element, or `null` when the input is empty/invalid.
 */
export function renderGallery(
    _config: RenderField,
    value: unknown,
    name?: string
): HTMLElement | null {
    if (!Array.isArray(value) || value.length === 0) {
        return null;
    }

    const galleryDiv = el("div", "gl-poi-gallery");
    const entity = name?.trim();
    if (entity) galleryDiv.dataset["galleryName"] = entity;

    // Main image.
    const mainDiv = createMainImage(value[0], value.length, entity);
    galleryDiv.appendChild(mainDiv);

    const creditLine = createGalleryCredit(value, mainDiv);
    if (creditLine) galleryDiv.appendChild(creditLine);

    // Thumbnails when there is more than one image.
    if (value.length > 1) {
        const thumbsDiv = createThumbnails(value, { mainDiv, creditLine }, entity);
        galleryDiv.appendChild(thumbsDiv);
    }

    return galleryDiv;
}
