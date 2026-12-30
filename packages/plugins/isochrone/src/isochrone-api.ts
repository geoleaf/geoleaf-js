/*!
 * @geoleaf-plugins/isochrone — Domain module
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Implementation behind the public façade of `@geoleaf-plugins/isochrone`.
 *
 * `public-api.ts` only delegates here (INV-FACADE): the behaviour, and the tests that hold
 * it, live in this module. It reads the plugin's configuration through `getPluginConfig()`
 * and through nothing else.
 */

import { isToolRunning, startTool, stopTool } from "@geoleaf/host-runtime";
import { getPluginConfig } from "./config.js";
import { destroyController } from "./controller.js";
import { registerIsochroneTool, resetTool, TOOL } from "./isochrone-tool.js";
import { destroyZones } from "./zones-list.js";

/** Declares the tool to the interface. */
export function registerIsochrone(): void {
    registerIsochroneTool();
}

/**
 * Starts the tool: its options show, and the map waits for the point.
 *
 * @returns `false` when the profile switched the plugin off, or when the page has no interface to
 *   show the options. `computeIsochrone()` needs neither.
 */
export function openIsochrone(): boolean {
    return getPluginConfig().enabled && startTool(TOOL);
}

/**
 * Leaves the tool, and the picking with it. The zones stay on the map, and a computation under
 * way still lands. Does nothing when the tool does not run.
 */
export function closeIsochrone(): void {
    stopTool(TOOL);
}

/** Starts or leaves the tool: what its button does. */
export function toggleIsochrone(): void {
    if (isToolRunning(TOOL)) closeIsochrone();
    else openIsochrone();
}

/**
 * The plugin's teardown, called when the application is unmounted, while the map is still
 * there: cancels the computation running, removes the zones, their markers and the credit,
 * then leaves the tool.
 *
 * What `configure()` set and the providers registered survive — they belong to the page. It
 * tolerates being called twice, and leaves the plugin able to start again on the next map.
 */
export function destroyIsochrone(): void {
    destroyController();
    closeIsochrone();
    destroyZones();
    resetTool();
}
