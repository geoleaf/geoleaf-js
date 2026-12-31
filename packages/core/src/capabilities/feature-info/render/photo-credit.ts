/*!
 * GeoLeaf Core (feature-info capability) — The credit of a gallery photo
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A gallery entry is an address, or an object carrying the credit of that one photo. The credit
 * follows the photo shown: the panel and the viewer both read it from the `<img>` that holds the
 * photo, so an entry whose address was refused, which draws no `<img>`, cannot shift the others.
 */

import type { GalleryPhoto } from "../../../contracts/attributes.contract.js";
import { el, safeLinkUrl } from "./dom.js";

/** The credit of one photo; both empty when it has none. */
export interface PhotoCredit {
    /** The credit in words: author, date, licence. */
    readonly text: string;
    /** The address of the page the photo was published on. */
    readonly page: string;
}

/** What the credit's element is called by the viewer's `aria-describedby`. */
export const VIEWER_CREDIT_ID = "gl-poi-lightbox-credit";

/** A value of the data as trimmed text; empty for anything but a string. */
function textOf(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

/** An entry of a gallery as an object, `null` for a bare address. */
function asPhoto(entry: unknown): Partial<Record<keyof GalleryPhoto, unknown>> | null {
    return typeof entry === "object" && entry !== null ? entry : null;
}

/**
 * The candidate address of a gallery entry, bare or in an object. It is not validated here.
 *
 * @param entry - One entry of the gallery's value.
 * @returns The address as the data holds it.
 */
export function photoSource(entry: unknown): unknown {
    const photo = asPhoto(entry);
    return photo ? photo.src : entry;
}

/**
 * Lays the credit of a gallery entry on the image that shows it. An entry without a credit
 * leaves the image untouched.
 *
 * @param img - The image of the entry.
 * @param entry - The entry of the gallery's value.
 */
export function tagCredit(img: HTMLElement, entry: unknown): void {
    const photo = asPhoto(entry);
    const text = textOf(photo?.credit);
    const page = textOf(photo?.page);
    if (text) img.dataset["credit"] = text;
    if (page) img.dataset["creditPage"] = page;
}

/**
 * Reads back the credit {@link tagCredit} laid on an image.
 *
 * @param img - An image of the gallery.
 * @returns Its credit, with empty texts when it has none.
 */
export function creditOf(img: HTMLElement): PhotoCredit {
    return { text: img.dataset["credit"] ?? "", page: img.dataset["creditPage"] ?? "" };
}

/**
 * Whether an entry carries something to show under its photo.
 *
 * @param entry - One entry of the gallery's value.
 * @returns `true` when it holds a credit or a page.
 */
export function hasCredit(entry: unknown): boolean {
    const photo = asPhoto(entry);
    return textOf(photo?.credit) !== "" || textOf(photo?.page) !== "";
}

/**
 * Builds the empty line a credit is written in. It is a polite live region: changing photo is
 * silent for a screen reader otherwise, and the author of the photo now shown would not be said.
 *
 * @param className - Its class.
 * @returns The hidden element, to fill with {@link showCredit}.
 */
export function createCreditLine(className: string): HTMLElement {
    const line = el("p", className, { "aria-live": "polite" });
    line.hidden = true;
    return line;
}

/**
 * Writes the credit of the photo now shown: a link when its page is a safe address, plain text
 * otherwise. Without a credit the line is emptied and hidden, so that the credit of the previous
 * photo never stays under another one, and no dead link is left in the tab order.
 *
 * @param line - The element {@link createCreditLine} built, or `null` in a gallery without credit.
 * @param credit - The credit of the photo.
 */
export function showCredit(line: HTMLElement | null, credit: PhotoCredit): void {
    if (!line) return;
    const href = credit.page ? safeLinkUrl(credit.page) : null;
    const text = credit.text || (href ?? "");
    line.hidden = text === "";
    if (!href) {
        line.textContent = text;
        return;
    }
    const link = el("a", undefined, { href, target: "_blank", rel: "noopener noreferrer" });
    link.textContent = text;
    line.replaceChildren(link);
}
