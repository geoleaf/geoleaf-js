/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The icons a menu file may name — a closed list. A profile gives a name; the drawing comes from
 * here, so a menu carries neither markup nor an address.
 *
 * Each entry is the path data of a stroked 24 × 24 drawing. `profiles/schemas/menu.schema.json`
 * lists the same names (a test holds the two together). A name is part of the profile format:
 * adding one is free, renaming or removing one breaks the menus that use it.
 */
const MENU_ICONS: ReadonlyMap<string, string> = new Map([
    [
        "broadcast",
        "M12 11a1.5 1.5 0 1 0 0 .01M8 16a6 6 0 0 1 0-8.5M16 7.5a6 6 0 0 1 0 8.5M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14",
    ],
    ["clock", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2"],
    ["draw", "M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14 7l3 3"],
    ["elevation", "M3 19l5-9 4 5 3-7 6 11z"],
    ["export", "M12 15V3M8 7l4-4 4 4M4 15v5h16v-5"],
    ["filter", "M3 5h18l-7 8v6l-4 2v-8z"],
    [
        "help",
        "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 17h.01",
    ],
    ["install", "M12 3v12M8 11l4 4 4-4M4 15v5h16v-5"],
    ["keyboard", "M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10"],
    [
        "language",
        "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18",
    ],
    ["layers", "M12 3 2.5 8 12 13l9.5-5L12 3zM2.5 12.5 12 17.5l9.5-5M2.5 17 12 22l9.5-5"],
    ["legend", "M4 5h4v4H4zM4 15h4v4H4zM12 7h8M12 17h8"],
    [
        "link",
        "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
    ],
    ["list", "M4 6h.01M4 12h.01M4 18h.01M9 6h11M9 12h11M9 18h11"],
    ["map", "M9 4 3 7v13l6-3 6 3 6-3V4l-6 3zM9 4v13M15 7v13"],
    ["measure", "M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2"],
    ["moon", "M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10z"],
    ["note", "M4 5h16v11h-9l-4 4v-4H4z"],
    [
        "offline",
        "M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5A3.8 3.8 0 0 1 17.5 18M12 11v8M9 16l3 3 3-3",
    ],
    [
        "palette",
        "M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3s0-3 2-3h3a3 3 0 0 0 3-3c0-5-4-9-9-9zM8 10h.01M12 7h.01M16 10h.01",
    ],
    ["pin", "M12 21s7-6.5 7-11.5A7 7 0 0 0 5 9.5C5 14.5 12 21 12 21zM12 6.5v6M9 9.5h6"],
    ["print", "M7 9V3h10v6M7 18H4v-8h16v8h-3M7 14h10v7H7z"],
    ["radius", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"],
    [
        "route",
        "M6 19a2 2 0 1 0 0-.01M18 5a2 2 0 1 0 0 .01M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7",
    ],
    ["search", "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5"],
    ["settings", "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4"],
    [
        "share",
        "M18 5a2.5 2.5 0 1 0 0 .01M6 12a2.5 2.5 0 1 0 0 .01M18 19a2.5 2.5 0 1 0 0 .01M8.5 11l7-4.5M8.5 13.5l7 4",
    ],
    ["studio", "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7"],
    ["table", "M3 5h18v14H3zM3 10h18M9 10v9"],
    ["timeline", "M3 12h18M7 8v8M12 5v14M17 8v8"],
    ["tools", "M14.7 6.3a4 4 0 0 0 5 5L10 21a2.1 2.1 0 0 1-3-3l9.7-9.7M14.7 6.3 17.5 3.5"],
    ["trash", "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"],
    ["user", "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0"],
]);

/**
 * Tells whether a menu may name this icon.
 *
 * @param name - The value a menu file gives for `icon`, of any type.
 * @returns `true` for a name of the list.
 */
export function isMenuIcon(name: unknown): name is string {
    return typeof name === "string" && MENU_ICONS.has(name);
}

/**
 * The drawing of an icon of the list.
 *
 * @param name - Its name, when the function has one.
 * @returns The path data, or `undefined` for a name that is absent or unknown.
 */
export function menuIconPath(name: string | undefined): string | undefined {
    return name === undefined ? undefined : MENU_ICONS.get(name);
}
