/*!
 * @geoleaf/host-runtime — interface seam
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * How a plugin shows something: a panel, or a tool of the map. The interface decides where it
 * stands — a side pane, the bottom pane, a sheet on a phone — and the
 * plugin never learns it.
 *
 * Every member of `GeoLeaf.UI` is optional here: a page may run the map without its interface.
 */
import { getGeoLeaf } from "./host.js";

/** A panel of a plugin. The interface MOVES the element `selector` names, and gives it back. */
export interface PluginPane {
    /** The id its menu function `opens`. */
    readonly id: string;
    /** i18n key of its title. */
    readonly labelKey: string;
    readonly selector: string;
    /** Stays on screen whatever the panes show, at the foot of the bottom pane. */
    readonly isBand?: boolean;
    /** Called each time the panel is about to be shown: the place to build it. Idempotent. */
    onOpen?(): void;
    /** Called once it is no longer shown. */
    onClose?(): void;
    /** Whether the panel may be offered, read each time. */
    isAvailable?(): boolean;
}

/** One option of a running tool: a choice or a gesture, a title, a text, or an element. */
export type PluginToolOption =
    | {
          readonly label: string;
          /** A name of the menu's icon set. */
          readonly icon?: string;
          /** Or a drawing of the plugin's: path data on 24 × 24, stroked. */
          readonly iconPath?: string;
          /** The full name, when `label` is an abbreviation. It contains `label`. */
          readonly description?: string;
          readonly isPressed?: boolean;
          /** Offered, but of no use now. */
          readonly isDisabled?: boolean;
          /** `isFromKeyboard`: no pointer pressed it. */
          run(isFromKeyboard: boolean): void;
      }
    /** The title of the options that follow it. */
    | { readonly heading: string }
    | { readonly text: string }
    | { readonly element: HTMLElement };

/** Where a running tool shows its options. */
export interface PluginToolZone {
    /** Replaces what is shown. */
    show(options: readonly PluginToolOption[]): void;
}

/** A tool of the map: one runs at a time. */
export interface PluginTool {
    /** The id of its menu function. */
    readonly id: string;
    /** i18n key of its title, for a tool no function of the menu starts. */
    readonly labelKey?: string;
    start(zone: PluginToolZone): void;
    stop(): void;
    /** `true` while stopping would lose an input: the user is asked first. */
    hasUnsavedInput?(): boolean;
}

/** The slice of `GeoLeaf.UI` the plugins drive. */
interface InterfaceFacade {
    registerPanelPane?(pane: PluginPane): void;
    openPane?(paneId: string): boolean;
    closePane?(paneId?: string): void;
    getOpenPanel?(): string | null;
    setPaneSize?(size: "peek" | "half" | "full"): Promise<boolean> | boolean;
    registerMapTool?(tool: PluginTool): void;
    openMapTool?(id: string): boolean;
    closeMapTool?(id?: string): void;
    getOpenMapTool?(): string | null;
}

function ui(): InterfaceFacade | undefined {
    return getGeoLeaf()?.UI;
}

/** Holds what waits for the interface: in the page, so that it can be found, and out of sight. */
let parking: HTMLElement | null = null;

/**
 * Puts the elements a plugin has just built where the interface finds them, unseen until it takes
 * them. Without an interface they stay there.
 *
 * @param elements - The elements named by a pane's or a field's `selector`.
 */
export function parkElements(...elements: readonly HTMLElement[]): void {
    if (!parking?.isConnected) {
        parking = document.createElement("div");
        parking.hidden = true;
        document.body.append(parking);
    }
    parking.append(...elements);
}

/** Declares a panel. `false` when the page has no interface to show it. */
export function registerPane(pane: PluginPane): boolean {
    const facade = ui();
    facade?.registerPanelPane?.(pane);
    return typeof facade?.registerPanelPane === "function";
}

/** Shows a declared panel. `false` when no interface could. */
export function showPane(paneId: string): boolean {
    return ui()?.openPane?.(paneId) === true;
}

/**
 * Whether the interface is showing this panel in a side pane or a sheet.
 *
 * @param paneId - The panel.
 */
export function isPaneShown(paneId: string): boolean {
    return ui()?.getOpenPanel?.() === paneId;
}

/** Closes this panel. Does nothing when another one is shown. */
export function hidePane(paneId: string): void {
    ui()?.closePane?.(paneId);
}

/**
 * Lowers the open sheet of a phone to its header, so that the map can be used.
 *
 * @returns `true` once the sheet has settled there, the moment to measure what still covers the map;
 *          `false` when no sheet is open. Never rejects.
 */
export async function lowerSheet(): Promise<boolean> {
    try {
        return (await ui()?.setPaneSize?.("peek")) === true;
    } catch {
        return false;
    }
}

/** Raises it back to the height it opens at. */
export async function raiseSheet(): Promise<void> {
    try {
        await ui()?.setPaneSize?.("half");
    } catch {
        // The sheet stays where it is: its handle moves it.
    }
}

/** Gives an open sheet the whole screen of a phone: a panel that is worked in, not read. */
export async function enlargeSheet(): Promise<void> {
    try {
        await ui()?.setPaneSize?.("full");
    } catch {
        // The sheet stays where it is: its handle moves it.
    }
}

/** Declares a tool. `false` when the page has no interface to serve it. */
export function registerTool(tool: PluginTool): boolean {
    const facade = ui();
    facade?.registerMapTool?.(tool);
    return typeof facade?.registerMapTool === "function";
}

/** Starts a tool, after the one that runs has been stopped. */
export function startTool(id: string): boolean {
    return ui()?.openMapTool?.(id) === true;
}

/** Stops this tool. Does nothing when another one runs. */
export function stopTool(id: string): void {
    ui()?.closeMapTool?.(id);
}

/** Whether this tool runs. */
export function isToolRunning(id: string): boolean {
    return ui()?.getOpenMapTool?.() === id;
}
