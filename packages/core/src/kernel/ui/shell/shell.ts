/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The interface around the map: started once, laid out for the width there is, taken away whole.
 *
 * It offers itself as a host of panels (`panel-panes.ts`): a capability or a plugin opens its
 * panel by its id and never learns which interface shows it.
 */
import { registerLifecycleTeardown } from "../../shared/lifecycle.js";
import { registerPaneHost } from "../panel-panes.js";
import { watchLayout } from "./layout.js";
import {
    listDrawn,
    revealDrawn,
    type DrawnFunction,
    type RevealedFunction,
} from "./reveal-function.js";
import { ShellView, type ShellOptions } from "./shell-view.js";
import type { SheetSize } from "./slide-pane.js";

let _shell: ShellView | null = null;
let _stopWatching: (() => void) | null = null;

/**
 * Starts the interface. Called again, it replaces the one there was.
 *
 * @param options - The map, its element, the menu and what the application serves.
 */
export function initShell(options: ShellOptions): void {
    destroyShell();
    const frame = options.glMain.parentElement;
    if (!frame) return;
    _stopWatching = watchLayout(frame, (layout) => {
        if (_shell) _shell.setLayout(layout);
        else _shell = new ShellView(frame, options, layout);
    });
}

/** Takes the interface away, and gives back every element it held. */
export function destroyShell(): void {
    _stopWatching?.();
    _stopWatching = null;
    _shell?.unmount();
    _shell = null;
}
registerLifecycleTeardown(destroyShell);

/**
 * Draws another menu than the profile's, to try it before it is written. Nothing is saved: the next
 * page load shows the profile's menu again.
 *
 * @param menu - A menu of the shape of the menu file, or nothing for the profile's own.
 * @returns `false` when the interface is not on the page.
 * @example
 * GeoLeaf.UI.setMenu({ tabs: [{ id: "see", label: "See", items: [{ function: "core.layers" }] }] });
 * GeoLeaf.UI.setMenu(); // the menu of the profile
 */
export function setShellMenu(menu?: unknown): boolean {
    _shell?.setMenu(menu);
    return _shell !== null;
}

/** Opens a panel, never toggling. `false` when the interface is absent or has no such panel. */
export function openShellPanel(id: string): boolean {
    return _shell?.openPanel(id) ?? false;
}

/** Closes one panel of the interface, or all of them when none is named. */
export function closeShellPanel(id?: string): void {
    _shell?.closePanel(id);
}

/** The panel the interface shows, or `null`. */
export function getOpenShellPanel(): string | null {
    return _shell?.openPanelId() ?? null;
}

/**
 * Every panel the interface shows: the side pane, the bottom one and its band may be open together.
 * The card of a feature is not one of them.
 *
 * @returns Their ids, as `openPanel()` takes them; an empty list when none is open.
 * @since 4.3.0
 * @example
 * GeoLeaf.UI.getOpenPanels(); // ["layers", "table"]
 */
export function getOpenShellPanels(): string[] {
    return _shell?.openPanelIds() ?? [];
}

/**
 * Lists the functions the interface draws, in the order of the screen, its own buttons included.
 * Nothing moves: a function behind a closed tab is listed with its tab.
 *
 * @returns The functions; an empty list without an interface.
 * @since 4.3.0
 * @example
 * const names = GeoLeaf.UI.listFunctions().map(({ label }) => label);
 */
export function listShellFunctions(): DrawnFunction[] {
    return _shell ? listDrawn(_shell.revealHost()) : [];
}

/**
 * Brings the button of a function on screen: opens its tab, its list or its pane. It answers later,
 * because a pane may have to fetch its plugin first.
 *
 * @param id - The function, as `listFunctions()` names it.
 * @returns Its element and `release()`, which puts back what was opened; `null` when it cannot be shown.
 * @since 4.3.0
 * @example
 * const shown = await GeoLeaf.UI.revealFunction("theme-toggle.switch");
 * shown?.element.focus();
 * shown?.release(); // the settings close again
 */
export async function revealShellFunction(id: string): Promise<RevealedFunction | null> {
    return _shell ? revealDrawn(_shell.revealHost(), id) : null;
}

/** Whether the interface is on the page. */
function isShellOpen(): boolean {
    return _shell !== null;
}

/** Sets the height of the open sheet. `false` when no sheet is open, as on a wide screen. */
export function setShellPaneSize(size: SheetSize): boolean {
    return _shell?.setPaneSize(size) ?? false;
}

registerPaneHost({
    id: "shell",
    priority: 0,
    isActive: isShellOpen,
    open: openShellPanel,
    close: closeShellPanel,
    sync: () => _shell?.redraw(),
    recount: () => _shell?.recount(),
});
