/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The menu to draw: the one the profile wrote, or the default one, with the functions the modules
 * really offer.
 *
 * The menu arranges, it never switches on. A function whose conditions fail leaves no hole: its
 * button goes, then the lines that separated it from nothing, then its tab when nothing is left
 * in it. An active function the profile did not place is named, never added.
 *
 * The default menu is not written anywhere: it follows from the zone and the rank each function
 * declares, so that a module added tomorrow finds its place without a line here.
 */
import type { MenuFunctionZone } from "../../../contracts/core-module.contract.ts";
import type { CatalogFunction } from "./function-catalog.js";
import { readMenu, type MenuItem, type MenuSeparator, type MenuTab } from "./read-menu.js";

/** A function in its place. `label` and `icon` are the profile's when it gave them. */
export interface PlacedFunction extends CatalogFunction {
    /** Name written by the profile. Absent: the text of `labelKey`, in the interface language. */
    readonly label?: string;
}

/** One entry to draw. */
export type PlacedItem = PlacedFunction | MenuSeparator;

/** One tab to draw, never empty. Its name is `label`, or the text of `labelKey`. */
export interface PlacedTab {
    readonly id: string;
    readonly label?: string;
    readonly labelKey?: string;
    readonly icon?: string;
    readonly items: readonly PlacedItem[];
}

/** The menu to draw. Every function in it may be shown. */
export interface ResolvedMenu {
    /** The tab open at start-up; absent only when there is no tab at all. */
    readonly defaultTab?: string;
    readonly tabs: readonly PlacedTab[];
    /** The functions beside the tabs. */
    readonly main: readonly PlacedItem[];
    readonly bottom: readonly PlacedItem[];
    readonly settings: readonly PlacedItem[];
}

type Functions = ReadonlyMap<string, CatalogFunction>;

/** The tabs of the default menu, in order, with their icon. */
const DEFAULT_TABS: readonly (readonly [MenuFunctionZone, string])[] = [
    ["explore", "map"],
    ["analyze", "measure"],
    ["edit", "draw"],
    ["share", "share"],
];

const SEPARATOR: MenuSeparator = { separator: true };

function isSeparator(item: PlacedItem | undefined): item is MenuSeparator {
    return item !== undefined && "separator" in item;
}

/** Drops the lines that separate nothing: the first, the last, and one of two in a row. */
export function trimSeparators(items: readonly PlacedItem[]): PlacedItem[] {
    const kept: PlacedItem[] = [];
    for (const item of items) {
        if (isSeparator(item) && (kept.length === 0 || isSeparator(kept.at(-1)))) continue;
        kept.push(item);
    }
    if (isSeparator(kept.at(-1))) kept.pop();
    return kept;
}

/** The entries of a list whose function may be shown, under the profile's names and icons. */
function place(items: readonly MenuItem[], functions: Functions): PlacedItem[] {
    return trimSeparators(
        items.flatMap((item): PlacedItem[] => {
            if ("separator" in item) return [item];
            const known = functions.get(item.function);
            if (!known?.isActive) return [];
            if (item.icon === undefined) return [{ ...known, ...labelOf(item) }];
            // The icon the profile chose also replaces the drawing of an older declaration.
            const { iconMarkup: _replaced, ...rest } = known;
            return [{ ...rest, ...labelOf(item), icon: item.icon }];
        })
    );
}

/** The name an entry or a tab carries, when it carries one. */
function labelOf({ label }: { readonly label?: string }): { label?: string } {
    return label === undefined ? {} : { label };
}

/** The active functions of a zone, by rank; without a rank, last, in declaration order. */
function zoneItems(zone: MenuFunctionZone, functions: Functions): PlacedItem[] {
    const rank = ({ order = Infinity }: CatalogFunction): number => order;
    const found = [...functions.values()]
        .filter((fn) => fn.isActive && fn.zone === zone)
        .sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
    // A line between the tools and what follows: a tool holds the pointer, the rest does not.
    return found.flatMap((fn, i) =>
        found[i - 1]?.kind === "tool" && fn.kind !== "tool" ? [SEPARATOR, fn] : [fn]
    );
}

/** Closes a menu: no empty tab, and a start-up tab that exists. */
function close(
    tabs: readonly PlacedTab[],
    rest: Pick<ResolvedMenu, "main" | "bottom" | "settings">,
    wanted?: string
): ResolvedMenu {
    const shown = tabs.filter((tab) => tab.items.length > 0);
    const first = shown.find((tab) => tab.id === wanted) ?? shown[0];
    return { ...(first && { defaultTab: first.id }), tabs: shown, ...rest };
}

/** The menu of a profile that wrote none. */
function defaultMenu(functions: Functions): ResolvedMenu {
    return close(
        DEFAULT_TABS.map(([zone, icon]) => ({
            id: zone,
            labelKey: `ui.menu.tab.${zone}`,
            icon,
            items: zoneItems(zone, functions),
        })),
        {
            main: zoneItems("main", functions),
            bottom: zoneItems("bottom", functions),
            settings: zoneItems("settings", functions),
        }
    );
}

/**
 * Resolves the menu to draw from the profile's file and the functions the modules offer.
 *
 * The default menu takes over when the profile brings no file, and when its file leaves no tab
 * to show — a file whose every function is switched off included.
 *
 * @param raw - The parsed menu file, of any shape. `undefined` when the profile declares none.
 * @param functions - The functions the modules declare, from `readFunctionCatalog()`.
 * @returns The menu to draw, and one message per fault of the file.
 * @example
 * const { menu, faults } = resolveMenu(config.menu, readFunctionCatalog().functions);
 * // menu.tabs holds no empty tab, and menu.defaultTab names one of them
 */
export function resolveMenu(
    raw: unknown,
    functions: Functions
): { readonly menu: ResolvedMenu; readonly faults: readonly string[] } {
    const activity = new Map([...functions].map(([id, fn]) => [id, fn.isActive]));
    const reading = readMenu(raw, activity);
    const faults = reading.faults.map((fault) => fault.message);
    const written = reading.menu;
    if (!written) return { menu: defaultMenu(functions), faults };

    const menu = close(
        written.tabs.map(({ items, ...tab }: MenuTab) => ({
            ...tab,
            items: place(items, functions),
        })),
        {
            main: place(written.main, functions),
            bottom: place(written.bottom, functions),
            settings: place(written.settings, functions),
        },
        written.defaultTab
    );
    if (menu.tabs.length > 0) return { menu, faults };
    return {
        menu: defaultMenu(functions),
        faults: [...faults, "The menu has no tab left to show: the default menu is used."],
    };
}
