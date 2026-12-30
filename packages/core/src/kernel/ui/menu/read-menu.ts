/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Reads the menu file of a profile: the tabs of the interface, the functions each one holds, those
 * that stand beside the tabs, the bottom panel and the settings menu.
 *
 * A wrong menu never stops the map. What cannot be used is left out, the rest is kept, and each
 * fault is named with its tab and its function. A file with no usable tab gives no menu at all:
 * the interface then shows its default one.
 *
 * Names are single strings, in the language of the profile. A name written as one text per
 * language is refused: a profile has one language, and the functions it does not rename follow
 * the language of the interface on their own.
 */
import { asObject } from "../../../utils/general/type-guards.js";
import { isMenuIcon } from "./menu-icons.js";

/** A function placed in the menu, with the name and the icon that replace the module's own. */
interface MenuFunction {
    readonly function: string;
    readonly label?: string;
    readonly icon?: string;
}

/** A line between two groups of functions. */
export interface MenuSeparator {
    readonly separator: true;
}

/** One entry of a tab, of the bottom panel or of the settings menu. */
export type MenuItem = MenuFunction | MenuSeparator;

/**
 * The tabs the core names itself, in the language of the interface: a profile that uses one of these
 * identifiers has no name to write. Their texts are `ui.menu.tab.<id>`.
 */
const KNOWN_TABS: ReadonlySet<string> = new Set([
    "explore",
    "observe",
    "map",
    "analyze",
    "access",
    "edit",
    "capture",
    "workshop",
    "field",
    "tools",
    "share",
]);

/** One tab, always with a name: its own, or the core's. */
export interface MenuTab {
    readonly id: string;
    readonly label?: string;
    readonly labelKey?: string;
    readonly icon?: string;
    readonly items: readonly MenuItem[];
}

/** A menu whose every entry is usable. */
interface Menu {
    readonly defaultTab?: string;
    readonly tabs: readonly MenuTab[];
    /** The functions beside the tabs, one press away whichever tab is open. */
    readonly main: readonly MenuItem[];
    readonly bottom: readonly MenuItem[];
    readonly settings: readonly MenuItem[];
}

/** What is wrong in a menu file. */
type MenuFaultCode =
    | "no-tab"
    | "tab-refused"
    | "tab-unnamed"
    | "default-tab"
    | "list"
    | "item"
    | "name"
    | "icon"
    | "duplicate"
    | "unknown"
    | "unplaced";

/** One fault, in words that name the tab and the function. */
interface MenuFault {
    readonly code: MenuFaultCode;
    readonly message: string;
}

/** The functions the modules declare, by identifier, and whether each one is active. */
type MenuFunctions = ReadonlyMap<string, boolean>;

/** The outcome of a reading: `menu` is `null` when no tab can be shown. */
interface MenuReading {
    readonly menu: Menu | null;
    readonly faults: readonly MenuFault[];
}

const TAB_ID = /^[a-z0-9][a-z0-9-]*$/;
const FUNCTION_ID = /^[A-Za-z0-9_-]+\.[a-z][a-z0-9-]*$/;

/**
 * Whether a value can name a function: an owner, a dot, then lowercase letters, digits, hyphens.
 *
 * @param value - The value to judge, of any type.
 * @returns `true` when a menu file could cite it.
 */
export function isFunctionId(value: unknown): value is string {
    return typeof value === "string" && FUNCTION_ID.test(value);
}

/** Longest value quoted in a message: a menu is a file anyone may have written. */
const MAX_QUOTED = 60;

/** What one reading gathers as it goes. */
interface Reading {
    readonly functions: MenuFunctions | undefined;
    readonly placed: Set<string>;
    readonly say: (code: MenuFaultCode, message: string) => void;
}

/** A place a function can go to: its name in the messages, and the functions already there. */
interface Area {
    readonly where: string;
    readonly here: Set<string>;
}

/** The fields read, by their name; what each of them holds is still to be judged. */
interface RawItem {
    readonly separator?: unknown;
    readonly function?: unknown;
    readonly label?: unknown;
    readonly icon?: unknown;
}
interface RawTab {
    readonly id?: unknown;
    readonly label?: unknown;
    readonly icon?: unknown;
    readonly items?: unknown;
}
interface RawMenu {
    readonly tabs?: unknown;
    readonly defaultTab?: unknown;
    readonly main?: unknown;
    readonly bottom?: unknown;
    readonly settings?: unknown;
}

/**
 * A value as a message quotes it: short, and on one line.
 *
 * @param value - The value met, of any type.
 * @returns The text in quotes, cut when it is long; the type of anything else.
 */
export function quote(value: unknown): string {
    if (typeof value !== "string")
        return value === null ? "null" : `a value of type ${typeof value}`;
    return JSON.stringify(value.length > MAX_QUOTED ? `${value.slice(0, MAX_QUOTED)}…` : value);
}

/** A character that shows: neither a space, nor a control, invisible or unpaired one. */
const VISIBLE = /[^\p{C}\p{Z}\s]/u;

/** The name when it is a text with something to see in it, `undefined` otherwise. */
function nameOf(value: unknown): string | undefined {
    return typeof value === "string" && VISIBLE.test(value) ? value.trim() : undefined;
}

/** The icon when the list has it. Another one is named, and left to the default. */
function iconOf(value: unknown, where: string, reading: Reading): { icon?: string } {
    if (value === undefined) return {};
    if (isMenuIcon(value)) return { icon: value };
    reading.say("icon", `${where}: icon ${quote(value)} is not in the list, ignored.`);
    return {};
}

/** The entry's function when it can be placed here, `null` otherwise — the reason is named. */
function placeFunction(id: unknown, { where, here }: Area, reading: Reading): string | null {
    if (!isFunctionId(id)) {
        const seen =
            id === undefined ? "an entry names no function" : `${quote(id)} is not a function`;
        reading.say("item", `${where}: ${seen}, ignored.`);
        return null;
    }
    if (reading.functions && !reading.functions.has(id)) {
        reading.say(
            "unknown",
            `${where}: no module of this application offers the function ${quote(id)}, ignored. Check its name, or that its plugin is delivered and loaded.`
        );
        return null;
    }
    if (here.has(id)) {
        reading.say(
            "duplicate",
            `${where}: the function ${quote(id)} already has a place, this one is ignored.`
        );
        return null;
    }
    here.add(id);
    reading.placed.add(id);
    return id;
}

/** One entry of a list, or `null` when it cannot be used. */
function readItem(raw: unknown, area: Area, reading: Reading): MenuItem | null {
    const { where } = area;
    const entry: RawItem | null = asObject(raw);
    if (entry?.separator === true && entry.function === undefined) return { separator: true };
    const id = placeFunction(entry?.function, area, reading);
    if (!entry || id === null) return null;
    const label = nameOf(entry.label);
    if (label === undefined && entry.label !== undefined) {
        reading.say(
            "name",
            `${where}: the name of ${quote(id)} must be one text, in the language of the profile. The module's name is kept.`
        );
    }
    return {
        function: id,
        ...(label !== undefined && { label }),
        ...iconOf(entry.icon, `${where}, ${quote(id)}`, reading),
    };
}

/** A list of entries. */
function readItems(raw: unknown, area: Area, reading: Reading): MenuItem[] {
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) {
        reading.say("list", `${area.where}: a list of functions is expected, not ${quote(raw)}.`);
        return [];
    }
    return raw
        .map((entry: unknown) => readItem(entry, area, reading))
        .filter((item): item is MenuItem => item !== null);
}

/** The name to show for a tab: its own, else the core's, else its identifier. */
function tabName(tab: RawTab, id: string, reading: Reading): Pick<MenuTab, "label" | "labelKey"> {
    const label = nameOf(tab.label);
    if (label !== undefined) return { label };
    const known = KNOWN_TABS.has(id) ? { labelKey: `ui.menu.tab.${id}` } : null;
    if (known && tab.label === undefined) return known;
    const why =
        tab.label === undefined
            ? "it has no name, and it is not one the core names"
            : "its name must be one text, in the language of the profile";
    const shown = known ? "The core's name" : "Its identifier";
    reading.say("tab-unnamed", `Tab ${quote(id)}: ${why}. ${shown} is shown instead.`);
    return known ?? { label: id };
}

/** The tabs that can be shown, in order. Functions count once across all of them. */
function readTabs(raw: readonly unknown[], here: Set<string>, reading: Reading): MenuTab[] {
    const tabs = new Map<string, MenuTab>();
    raw.forEach((value, index) => {
        const entry: RawTab | null = asObject(value);
        const id = entry?.id;
        if (!entry || typeof id !== "string" || !TAB_ID.test(id) || tabs.has(id)) {
            const why =
                typeof id === "string" && tabs.has(id)
                    ? `the identifier ${quote(id)} is already taken`
                    : "an identifier in lowercase letters, digits and hyphens is expected";
            reading.say("tab-refused", `Tab ${index + 1}: ${why}. The tab is ignored.`);
            return;
        }
        const where = `Tab ${quote(id)}`;
        tabs.set(id, {
            id,
            ...tabName(entry, id, reading),
            ...iconOf(entry.icon, where, reading),
            items: readItems(entry.items, { where, here }, reading),
        });
    });
    return [...tabs.values()];
}

/** The start-up tab when the menu has it. */
function readDefaultTab(
    raw: unknown,
    tabs: readonly MenuTab[],
    reading: Reading
): { defaultTab?: string } {
    if (raw === undefined) return {};
    const tab = tabs.find((t) => t.id === raw);
    if (tab) return { defaultTab: tab.id };
    reading.say("default-tab", `"defaultTab": no tab is named ${quote(raw)}, the first one opens.`);
    return {};
}

/**
 * Reads the content of a menu file.
 *
 * @param raw - The parsed file, of any shape. `undefined` when the profile declares none.
 * @param functions - The functions the modules declare. Without it, a function nobody declares
 *   and an active function the menu leaves out cannot be told, and are not reported.
 * @returns The menu, `null` when no tab can be shown, and every fault met on the way.
 * @example
 * readMenu({ tabs: [{ id: "data", items: [{ function: "core.layers" }] }] });
 * // menu.tabs[0].label === "data", and one fault: the core has no name for this tab
 */
export function readMenu(raw: unknown, functions?: MenuFunctions): MenuReading {
    if (raw === undefined) return { menu: null, faults: [] };
    const faults: MenuFault[] = [];
    const reading: Reading = {
        functions,
        placed: new Set(),
        say: (code, message) => faults.push({ code, message }),
    };
    const file: RawMenu | null = asObject(raw);
    const list = file?.tabs;
    // The tabs and the functions beside them share the ribbon: a function has one place there.
    const here = new Set<string>();
    const tabs = Array.isArray(list) ? readTabs(list, here, reading) : [];
    if (!file || tabs.length === 0) {
        reading.say("no-tab", "The menu has no usable tab: the default menu is used.");
        return { menu: null, faults };
    }
    const menu: Menu = {
        ...readDefaultTab(file.defaultTab, tabs, reading),
        tabs,
        main: readItems(file.main, { where: "Main menu", here }, reading),
        bottom: readItems(file.bottom, { where: "Bottom panel", here: new Set() }, reading),
        settings: readItems(file.settings, { where: "Settings", here: new Set() }, reading),
    };
    for (const [id, isActive] of functions ?? []) {
        if (isActive && !reading.placed.has(id)) {
            reading.say(
                "unplaced",
                `The function ${quote(id)} is active and the menu gives it no place: it is not shown.`
            );
        }
    }
    return { menu, faults };
}
