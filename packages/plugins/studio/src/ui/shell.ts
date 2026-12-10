/*!
 * @geoleaf-plugins/studio — the studio window
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The fixed frame of the studio: a header (profile, modification state, actions), the banner
 * that offers a saved draft back, the tab bars, the panel and a status line. It draws what it is
 * given and reports what the user asks for; it holds no state of its own.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import { actionButton, textEl as text } from "./dom.js";

/** The actions of the header. */
interface ShellActions {
    readonly newProfile: () => void;
    readonly openProfile: () => void;
    readonly undo: () => void;
    readonly redo: () => void;
    readonly close: () => void;
}

/** The elements the controller fills. */
export interface ShellParts {
    /** The root, `.gl-studio`. */
    readonly root: HTMLElement;
    /** The window title — the dialog's name. */
    readonly title: HTMLElement;
    readonly profile: HTMLElement;
    readonly status: HTMLElement;
    /** The "Open…" button — marked busy while a profile is read. */
    readonly open: HTMLButtonElement;
    readonly undo: HTMLButtonElement;
    readonly redo: HTMLButtonElement;
    readonly resume: HTMLElement;
    readonly tabs: HTMLElement;
    readonly panel: HTMLElement;
    readonly statusLine: HTMLElement;
}

/** The id of the tab panel, which every tab controls. */
const PANEL_ID = "gl-studio-panel";

/**
 * Builds the window into the dialog panel.
 *
 * @param host - The dialog panel the window goes into.
 * @param actions - What the header buttons do.
 * @returns The parts the controller fills.
 */
export function buildShell(host: HTMLElement, actions: ShellActions): ShellParts {
    const root = createEl("div", "gl-studio");
    const title = text("h1", "gl-studio-title", tLabel("studio.title"));
    const profile = createEl("span", "gl-studio-profile");
    const status = createEl("span", "gl-studio-status");
    const summary = createEl("p", "gl-studio-summary");
    summary.append(profile, " · ", status);
    const heading = createEl("div", "gl-studio-header__title");
    heading.append(title, summary);

    const undo = button("studio.action.undo", actions.undo, "Control+Z");
    const redo = button("studio.action.redo", actions.redo, "Control+Y");
    const nav = createEl("nav", "gl-studio-header__actions", {
        "aria-label": tLabel("studio.actions"),
    });
    const open = button("studio.action.open", actions.openProfile);
    nav.append(button("studio.action.new", actions.newProfile), open, undo, redo);
    nav.append(button("studio.action.close", actions.close));
    const header = createEl("header", "gl-studio-header");
    header.append(heading, nav);

    const resume = createEl("div", "gl-studio-banner", {
        role: "region",
        "aria-label": tLabel("studio.resume.region"),
    });
    resume.hidden = true;
    const tabs = createEl("div", "gl-studio-tabs");
    const panel = createEl("div", "gl-studio-panel", {
        id: PANEL_ID,
        role: "tabpanel",
        tabindex: "-1",
    });
    const statusLine = createEl("p", "gl-studio-statusline");

    root.append(header, resume, tabs, panel, statusLine);
    host.append(root);
    root.addEventListener("keydown", (event) => onShortcut(event, actions));
    return { root, title, profile, status, open, undo, redo, resume, tabs, panel, statusLine };
}

/**
 * Shows the offer to take a saved draft back.
 *
 * @param banner - The banner element.
 * @param profileId - The profile the saved draft is of.
 * @param choose - Told `true` to take it back, `false` to forget it.
 * @returns The button to focus.
 */
export function showResumeBanner(
    banner: HTMLElement,
    profileId: string,
    choose: (resume: boolean) => void
): HTMLButtonElement {
    const message = text("p", undefined, tLabel("studio.resume.text").replace("{id}", profileId));
    const take = button("studio.resume.take", () => choose(true));
    const forget = button("studio.resume.forget", () => choose(false));
    banner.replaceChildren(message, take, forget);
    banner.hidden = false;
    return take;
}

function onShortcut(event: KeyboardEvent, actions: ShellActions): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable='true']")) return;
    const key = event.key.toLowerCase();
    if (key === "z" && !event.shiftKey) actions.undo();
    else if (key === "y" || (key === "z" && event.shiftKey)) actions.redo();
    else return;
    event.preventDefault();
}

function button(key: string, onClick: () => void, shortcut?: string): HTMLButtonElement {
    const el = actionButton(key, onClick);
    if (shortcut) el.setAttribute("aria-keyshortcuts", shortcut);
    return el;
}
