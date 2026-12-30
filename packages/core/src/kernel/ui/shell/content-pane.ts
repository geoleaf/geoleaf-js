/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What a pane of the shell shows: one content at a time, under its name. The contents are built by
 * the capabilities and the plugins; each is kept in a holder of its own, so changing content
 * neither rebuilds a panel nor loses what was typed in it.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import type { Adopter } from "./adopter.js";
import { SHELL_ICONS, shellBlock, shellButton } from "./shell-dom.js";
import type { SlidePane } from "./slide-pane.js";

/** One content to show. */
export interface PaneContent {
    readonly id: string;
    readonly title: string;
    readonly selector: string;
}

/** The contents of one pane. */
export interface ContentPane {
    /** What holds the contents. */
    readonly body: HTMLElement;
    /** What takes the focus when a button opens the pane: its title, or its content without one. */
    entry(): HTMLElement;
    /** The content shown, or `null` when the pane is closed. */
    current(): string | null;
    show(content: PaneContent, isInstant?: boolean): void;
    /** Shows an element of the interface's own, used together with the map. `current()` is `null`. */
    showOwn(title: string, element: HTMLElement): void;
    close(): void;
}

/**
 * Keeps each content in a holder of its own, one of them shown.
 *
 * @param parent - Takes the holders.
 * @param adopter - Takes the contents in.
 * @returns `show`, which puts a content in place of the one before; `showOwn`, the same for an
 *   element that belongs to the interface.
 */
export function createHolders(
    parent: HTMLElement,
    adopter: Adopter
): { show(content: PaneContent): void; showOwn(element: HTMLElement): void } {
    const holders = new Map<string, HTMLElement>();
    let own: HTMLElement | null = null;
    return {
        showOwn(element) {
            own = element;
            if (element.parentElement !== parent) parent.append(element);
            for (const holder of holders.values()) holder.hidden = true;
            element.hidden = false;
        },
        show({ id, selector }) {
            const holder = holders.get(id) ?? shellBlock("gl-shell__content");
            if (!holders.has(id)) {
                holders.set(id, holder);
                parent.append(holder);
            }
            adopter.adopt(selector, holder);
            for (const other of holders.values()) other.hidden = other !== holder;
            if (own) own.hidden = true;
        },
    };
}

/**
 * Fills a pane.
 *
 * @param pane - The pane.
 * @param adopter - Takes the contents in.
 * @param options - `head`: what stands beside the title, in its place where there is room for it.
 *   `onClose`: the close button.
 * @returns What drives the contents.
 */
export function createContentPane(
    pane: SlidePane,
    adopter: Adopter,
    options: { readonly head?: HTMLElement; onClose(): void }
): ContentPane {
    const header = shellBlock("gl-shell__pane-head");
    const title = document.createElement("h2");
    title.className = "gl-shell__pane-title";
    title.tabIndex = -1;
    const body = shellBlock("gl-shell__pane-body");
    body.setAttribute("role", "group");
    body.tabIndex = -1;
    header.append(
        title,
        ...(options.head ? [options.head] : []),
        shellButton({
            label: getLabel("common.close"),
            look: "icon",
            fnId: "shell.close",
            path: SHELL_ICONS.close,
            onClick: options.onClose,
        })
    );
    pane.el.append(header, body);

    const holders = createHolders(body, adopter);
    let shown: string | null = null;

    const name = (text: string): void => {
        title.textContent = text;
        body.setAttribute("aria-label", text);
    };

    return {
        body,
        entry: () => (getComputedStyle(title).display === "none" ? body : title),
        current: () => shown,
        show(content, isInstant) {
            shown = content.id;
            name(content.title);
            holders.show(content);
            pane.open(isInstant);
        },
        showOwn(text, element) {
            shown = null;
            name(text);
            holders.showOwn(element);
            pane.open(false, true);
        },
        close() {
            shown = null;
            pane.close();
        },
    };
}
