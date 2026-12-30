/*!
 * @geoleaf-plugins/studio — the tabs, derived from the profile tree
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * One tab per folder, one sub-tab per file, read off the draft at every render: adding a layer
 * adds its tab, removing a module removes its own. Nothing here is a fixed list of tabs except
 * the top level, which is the fixed shape of a profile folder.
 *
 * A route is the list of tab ids from the top level down (`["layers", "sites", "config"]`).
 */

import {
    CORE_DIR,
    coreFileNames,
    layerConfigPath,
    layerIds,
    LAYERS_DIR,
    MENU_FILE,
    moduleFilePath,
    moduleIds,
    PLUGINS_DIR,
    PROFILE_FILE,
    type ProfileDraft,
} from "@geoleaf/profile-kit";

/** What a tab shows as its title: a translated text, or a file or folder name as it is. */
export type TabLabel = { readonly key: string } | { readonly text: string };

/** One tab. */
export interface TabNode {
    /** Unique among its siblings — one step of a route. */
    readonly id: string;
    /** Its title. */
    readonly label: TabLabel;
    /** The file it edits, or the folder (ending in `/`) it groups; `""` for none. */
    readonly path: string;
    /** The tab at the end of a growing list, whose panel adds an item. */
    readonly add?: true;
}

/** Id of the tab that adds an item; an identifier cannot start with `_`, so no clash. */
export const ADD_TAB = "_add";
/** Id of the tab that lists all the items of a folder. */
export const OVERVIEW_TAB = "_all";
/** Id of the validation tab; a top-level id that names no file of the profile. */
export const VALIDATION_TAB = "_validation";
/** Id of the export tab. */
export const EXPORT_TAB = "_export";

const TOP_LEVEL: readonly TabNode[] = [
    { id: "profile", label: { key: "studio.tab.profile" }, path: PROFILE_FILE },
    { id: "core", label: { text: "core" }, path: `${CORE_DIR}/` },
    { id: "plugins", label: { text: "plugins" }, path: `${PLUGINS_DIR}/` },
    { id: "layers", label: { text: "layers" }, path: `${LAYERS_DIR}/` },
    { id: "icons", label: { text: "icons" }, path: "icons/" },
    // The two tabs that look at the whole profile, after the profile's own.
    { id: VALIDATION_TAB, label: { key: "studio.tab.validation" }, path: "" },
    { id: EXPORT_TAB, label: { key: "studio.tab.export" }, path: "" },
];

/**
 * The tabs under a route prefix.
 *
 * @param draft - The draft.
 * @param prefix - Tab ids from the top level; `[]` for the top level itself.
 * @returns The tabs, in display order; `[]` when the prefix is a leaf or does not exist.
 * @example
 * childrenOf(createEmptyDraft("p"), ["core"]).map((t) => t.id);
 * // ["basemaps", "features", "layers", "themes", "ui", "menu"]
 */
export function childrenOf(draft: ProfileDraft, prefix: readonly string[]): TabNode[] {
    const [top, second, third] = prefix;
    if (prefix.length === 0) return [...TOP_LEVEL];
    if (prefix.length === 1 && top === "core") return coreTabs(draft);
    if (prefix.length === 1 && top === "plugins") return moduleTabs(draft);
    if (prefix.length === 1 && top === "layers") return layerTabs(draft);
    if (top !== "layers" || !second || !layerIds(draft).includes(second)) return [];
    if (prefix.length === 2) return layerParts(second);
    if (prefix.length === 3 && third === "styles") return styleTabs(draft, second);
    return [];
}

/**
 * Completes a route down to a leaf, keeping each step that still exists and taking the first
 * tab wherever a step is missing or gone (a layer removed by undo, for instance).
 *
 * @param draft - The draft.
 * @param route - The wanted route, possibly stale or partial.
 * @returns A route whose every step exists.
 */
export function normalizeRoute(draft: ProfileDraft, route: readonly string[]): string[] {
    const out: string[] = [];
    for (;;) {
        const tabs = childrenOf(draft, out);
        const first = tabs[0];
        if (!first) return out;
        const wanted = route[out.length];
        out.push(tabs.some((t) => t.id === wanted) ? (wanted as string) : first.id);
    }
}

/**
 * The route of the tab that edits a file — or, for a file no tab edits (a data file), of the
 * folder tab that holds it.
 *
 * @param draft - The draft.
 * @param path - The file, by profile-relative path.
 * @returns The route, or `null` when no tab leads to the file.
 */
export function routeOf(draft: ProfileDraft, path: string): string[] | null {
    let folder: string[] | null = null;
    const walk = (prefix: string[]): string[] | null => {
        for (const tab of childrenOf(draft, prefix)) {
            const route = [...prefix, tab.id];
            if (tab.path === path) return route;
            if (!tab.path.endsWith("/") || !path.startsWith(tab.path)) continue;
            folder = route;
            const found = walk(route);
            if (found) return found;
        }
        return null;
    };
    return walk([]) ?? folder;
}

function coreTabs(draft: ProfileDraft): TabNode[] {
    const names = coreFileNames(draft);
    // Always there: a profile without a menu file shows a default menu, and one can be composed.
    if (!draft.files.has(MENU_FILE)) names.push("menu");
    return names.map((name) => ({
        id: name,
        label: { text: `${name}.json` },
        path: `${CORE_DIR}/${name}.json`,
    }));
}

function moduleTabs(draft: ProfileDraft): TabNode[] {
    const tabs: TabNode[] = moduleIds(draft).map((id) => ({
        id,
        label: { text: `${id}.json` },
        path: moduleFilePath(id),
    }));
    return [...tabs, { id: ADD_TAB, label: { key: "studio.tab.addModule" }, path: "", add: true }];
}

function layerTabs(draft: ProfileDraft): TabNode[] {
    const tabs: TabNode[] = layerIds(draft).map((id) => ({
        id,
        label: { text: id },
        path: `${LAYERS_DIR}/${id}/`,
    }));
    return [
        { id: OVERVIEW_TAB, label: { key: "studio.tab.allLayers" }, path: "" },
        ...tabs,
        { id: ADD_TAB, label: { key: "studio.tab.addLayer" }, path: "", add: true },
    ];
}

function layerParts(id: string): TabNode[] {
    const dir = `${LAYERS_DIR}/${id}`;
    return [
        { id: "config", label: { key: "studio.tab.layerConfig" }, path: layerConfigPath(id) },
        { id: "data", label: { key: "studio.tab.layerData" }, path: `${dir}/data/` },
        { id: "styles", label: { key: "studio.tab.layerStyles" }, path: `${dir}/styles/` },
    ];
}

function styleTabs(draft: ProfileDraft, layerId: string): TabNode[] {
    const prefix = `${LAYERS_DIR}/${layerId}/styles/`;
    const tabs: TabNode[] = [];
    for (const path of draft.files.keys()) {
        if (!path.startsWith(prefix) || !path.endsWith(".json")) continue;
        const name = path.slice(prefix.length);
        if (!name.includes("/")) tabs.push({ id: name.slice(0, -5), label: { text: name }, path });
    }
    return [
        { id: OVERVIEW_TAB, label: { key: "studio.tab.allStyles" }, path: "" },
        ...tabs,
        { id: ADD_TAB, label: { key: "studio.tab.addStyle" }, path: "", add: true },
    ];
}
