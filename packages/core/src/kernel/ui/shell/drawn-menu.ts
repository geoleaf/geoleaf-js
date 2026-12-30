/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * What the interface can draw of the menu: the functions that do something here, and the
 * panel each one opens.
 */
import type { MenuFieldChoice } from "../../../contracts/core-module.contract.ts";
import { readFunctionCatalog, type CatalogFunction } from "../menu/function-catalog.js";
import {
    resolveMenu,
    trimSeparators,
    type PlacedFunction,
    type PlacedItem,
    type ResolvedMenu,
} from "../menu/resolve-menu.js";
import { isMapTool } from "../map-tools.js";
import { getPanelPane } from "../panel-panes.js";

/** The three panels the kernel has always known, by the id `openPanel()` takes. */
const BUILT_IN_PANELS: ReadonlyMap<string, string> = new Map([
    ["layers", ".gl-layer-manager"],
    ["filters", "#gl-filter-panel"],
    ["legend", ".gl-map-legend"],
]);

/** The selector of a panel's element, or `undefined` when nobody has declared this panel. */
export function panelSelector(id: string): string | undefined {
    return getPanelPane(id)?.selector ?? BUILT_IN_PANELS.get(id);
}

/**
 * The panel a function opens: the one it names; the one that bears its own identifier, which a
 * plugin declares once loaded; else the one its action asks its owner to open.
 */
export function panelOf(fn: CatalogFunction): string | undefined {
    return fn.opens ?? (panelSelector(fn.id) === undefined ? fn.action : fn.id);
}

/** Whether a function has a panel this interface can show. */
export function hasPanel(fn: CatalogFunction): boolean {
    const id = panelOf(fn);
    return id !== undefined && panelSelector(id) !== undefined;
}

/** Tells a function from a line between two groups. */
export function isFunction(item: PlacedItem): item is PlacedFunction {
    return !("separator" in item);
}

/** Whether a function is a control its module builds itself: a field to type in. */
export function hasOwnElement(item: PlacedItem): item is PlacedFunction {
    return isFunction(item) && item.control?.type === "element";
}

/** Whether a function can do something here. One that cannot is not drawn: no dead button. */
function isUsable(fn: CatalogFunction): boolean {
    if (fn.control?.type === "choice") return fn.control.getOptions().length > 1;
    if (fn.control?.type === "button") return fn.control.isAvailable();
    return Boolean(fn.control ?? fn.action) || isMapTool(fn.id) || hasPanel(fn);
}

/** A choice the header shows by itself. */
export interface HeaderChoice {
    readonly fn: PlacedFunction;
    readonly control: MenuFieldChoice;
}

/** The settings, shared between the header and the list its button opens. */
export interface SharedSettings {
    /** `null` where the header has no room for them. */
    readonly choices: readonly HeaderChoice[] | null;
    readonly rest: readonly PlacedItem[];
}

/** Hands the header the choices that ask for it. */
export function shareSettings(settings: readonly PlacedItem[]): SharedSettings {
    const choices: HeaderChoice[] = [];
    const rest = settings.filter((item) => {
        const control = isFunction(item) ? item.control : undefined;
        if (!isFunction(item) || control?.type !== "choice" || !control.isInHeader) return true;
        choices.push({ fn: item, control });
        return false;
    });
    return { choices, rest: trimSeparators(rest) };
}

/** The catalogue and the menu, reduced to what this interface can serve. */
export interface DrawnMenu {
    /** Every function that does something here, with or without a place. */
    readonly usable: readonly CatalogFunction[];
    readonly menu: ResolvedMenu;
}

/** Reads both again: a plugin loaded meanwhile may have declared a function, a panel or a tool. */
export function readDrawnMenu(raw: unknown): DrawnMenu {
    const functions = new Map(
        [...readFunctionCatalog().functions].map(([id, fn]) => [
            id,
            { ...fn, isActive: fn.isActive && isUsable(fn) },
        ])
    );
    return { usable: [...functions.values()], menu: resolveMenu(raw, functions).menu };
}
