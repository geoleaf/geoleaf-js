/*!
 * @geoleaf/profile-kit — the menu file
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What an editor needs to compose the menu file of a profile: the functions a menu can place, the menu
 * a map shows without a file — the one to start from — and the command that writes the file.
 *
 * The functions are read from the modules' declarations by a generator: no list is kept by hand.
 */

import type { Command } from "./commands/command.js";
import { withFiles } from "./commands/command.js";
import { createFile } from "./draft.js";
import type { JsonObject, JsonValue } from "./json.js";
import { CORE_DIR } from "./paths.js";

/** The menu file of a profile. */
export const MENU_FILE = `${CORE_DIR}/menu.json`;

/** A function a menu can place. */
export interface MenuFunction {
    /** What the menu file writes: `"core.layers"`. */
    readonly id: string;
    /** Its English name. */
    readonly name: string;
    /** The key of its name in the interface's own dictionaries. */
    readonly labelKey: string;
    /** Where the default menu puts it: a tab, `main` beside them, `bottom` or `settings`. */
    readonly zone: string;
    /** `panel`, `tool`, `bottom`, `action` or `field`. */
    readonly kind: string;
    /** The package that brings it. */
    readonly package: string;
    /** When it shows, in English: a menu places a function, it does not switch it on. */
    readonly shown: string;
}

/** The tabs of the default menu, in order, with their icon. The core names them itself. */
const TAB_ICONS: ReadonlyArray<readonly [zone: string, icon: string]> = [
    ["explore", "map"],
    ["analyze", "measure"],
    ["edit", "draw"],
    ["share", "share"],
];

let pending: Promise<readonly MenuFunction[]> | null = null;

/**
 * Fetches the functions a menu can place, once, in the order of the default menu.
 *
 * @returns The functions; later calls share the first fetch.
 */
export function loadMenuFunctions(): Promise<readonly MenuFunction[]> {
    pending ??= import("./generated/menu-functions.json").then((module) => module.default);
    return pending;
}

/**
 * The menu a map shows when its profile has no menu file, written out as one.
 *
 * @param functions - The functions, from {@link loadMenuFunctions}.
 * @returns The content of the file.
 * @example
 * startMenu(await loadMenuFunctions()).defaultTab; // "explore"
 */
export function startMenu(functions: readonly MenuFunction[]): JsonObject {
    const items = (zone: string): JsonValue[] =>
        functions.filter((fn) => fn.zone === zone).map((fn) => ({ function: fn.id }));
    return {
        defaultTab: "explore",
        tabs: TAB_ICONS.map(([id, icon]) => ({ id, icon, items: items(id) })),
        main: items("main"),
        bottom: items("bottom"),
        settings: items("settings"),
    };
}

/**
 * Writes the menu file whole, or takes it away: the map then shows its default menu.
 *
 * @param menu - The content of the file, or `null` for none.
 * @returns The command.
 */
export function setMenu(menu: JsonObject | null): Command {
    return {
        labelKey: menu ? "studio.cmd.setMenu" : "studio.cmd.removeMenu",
        labelParams: {},
        apply(draft) {
            if (menu) return withFiles(draft, [createFile(MENU_FILE, menu)]);
            return draft.files.has(MENU_FILE) ? withFiles(draft, [], [MENU_FILE]) : draft;
        },
    };
}
