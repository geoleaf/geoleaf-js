/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What every part of the shell is drawn with: its buttons and its icons.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import { DOMSecurity } from "../../security/index.js";
import { menuIconPath } from "../menu/menu-icons.js";
import { UI_SLOT_SVG_TAGS, hideSlotIcons } from "../ui-slot-builder.js";

/** The drawings of the shell's own buttons, 24 × 24, stroked like the menu's. */
export const SHELL_ICONS = {
    left: "M3 5h18v14H3zM9 5v14",
    right: "M3 5h18v14H3zM15 5v14",
    bottom: "M3 5h18v14H3zM3 14h18",
    close: "M6 6l12 12M18 6 6 18",
    more: "M5 12h.01M12 12h.01M19 12h.01",
    chevron: "M6 9l6 6 6-6",
    fullscreen: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
    hide: "M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 9 7 9 7a16 16 0 0 1-2.4 3.4M6.5 6.7A16 16 0 0 0 3 12s3 7 9 7a9 9 0 0 0 4.3-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2",
    show: "M3 12s3-7 9-7 9 7 9 7-3 7-9 7-9-7-9-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    zoomIn: "M12 5v14M5 12h14",
    zoomOut: "M5 12h14",
    position: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4M12 18v4M2 12h4M18 12h4",
} as const;

/** Drawn when a function names no icon the list knows: a plain dot in a circle. */
const NEUTRAL_ICON = "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11.5a.5.5 0 1 0 0 1 .5.5 0 0 0 0-1z";

/** An icon: the path of a drawing, a name of the menu's list, or SVG markup to sanitise. */
export interface IconSource {
    readonly path?: string;
    readonly icon?: string;
    readonly iconMarkup?: string;
}

/** Draws an icon. Decorative: what holds it carries a name, in text or as `aria-label`. */
export function shellIcon({ path, icon, iconMarkup }: IconSource): Element {
    if (iconMarkup && !path && !icon) {
        const holder = document.createElement("span");
        holder.className = "gl-shell__icon";
        // @security Markup given by a module: same sanitising route as the menu entries.
        DOMSecurity.setSafeHTML(holder, iconMarkup, UI_SLOT_SVG_TAGS);
        hideSlotIcons(holder);
        return holder;
    }
    const svg = DOMSecurity.createSVGIcon(20, 20, path ?? menuIconPath(icon) ?? NEUTRAL_ICON, {
        stroke: "currentColor",
        strokeWidth: "2",
        fill: "none",
    });
    svg.classList.add("gl-shell__icon");
    svg.setAttribute("aria-hidden", "true");
    return svg;
}

/** The class of each look. Written out: a class built from pieces is invisible to the tools. */
const LOOKS = {
    icon: "gl-shell__icon-button",
    text: "gl-shell__text",
    row: "gl-shell__row",
} as const;

/** What a shell button is made of. */
interface ShellButton extends IconSource {
    readonly label: string;
    /** What it runs, on `data-gl-function`: a style sheet or a test aims at it in any language. */
    readonly fnId?: string;
    /** `icon` shows the drawing alone, the others the name beside it. */
    readonly look: keyof typeof LOOKS;
    onClick(button: HTMLButtonElement, event: MouseEvent): void;
}

/** Builds one button of the shell. Its name is always there, as text or as `aria-label`. */
export function shellButton({
    label,
    look,
    fnId,
    onClick,
    ...icon
}: ShellButton): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = LOOKS[look];
    button.title = label;
    if (fnId !== undefined) button.dataset.glFunction = fnId;
    if (icon.path || icon.icon || icon.iconMarkup) button.append(shellIcon(icon));
    if (look === "icon") button.setAttribute("aria-label", label);
    else button.append(shellText(label));
    button.addEventListener("click", (e) => onClick(button, e));
    return button;
}

/**
 * Puts what `next` shows on `kept`, the button already in the page: a row drawn again must lose
 * neither the focus nor a press, nor the button a pane gives the focus back to.
 */
export function takeOver(kept: HTMLElement, next: HTMLElement): void {
    kept.replaceChildren(...next.childNodes);
    for (const name of ["title", "aria-label", "aria-pressed", "aria-selected", "disabled"]) {
        const value = next.getAttribute(name);
        if (value === null) kept.removeAttribute(name);
        else kept.setAttribute(name, value);
    }
}

/** A name in a button: text, never markup, cut with an ellipsis when it does not fit. */
export function shellText(text: string): HTMLSpanElement {
    const span = document.createElement("span");
    span.className = "gl-shell__name";
    span.textContent = text;
    return span;
}

/** An empty block of the shell. */
export function shellBlock(
    className: string,
    tag: "div" | "header" | "footer" | "nav" | "section" | "h3" = "div"
): HTMLElement {
    const block = document.createElement(tag);
    block.className = className;
    return block;
}

/** The name of a function: the profile's when it gave one, else its own, in the active language. */
export function functionName(fn: { readonly label?: string; readonly labelKey?: string }): string {
    return fn.label ?? getLabel(fn.labelKey ?? "");
}
