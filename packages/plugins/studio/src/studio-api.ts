/*!
 * @geoleaf-plugins/studio — Domain module
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Implementation behind the public façade: opening and closing the studio.
 *
 * 🛑 **The application is reached through `import()` only, and that is the plugin's weight
 * contract.** The entry a page loads holds the button and this module; the studio —
 * panel, domain, storage, stylesheet, dictionaries — is a separate chunk fetched on the first
 * opening. A static import of `./app/studio-app.js` anywhere on the entry's side would pull it
 * all into every page that merely shows the button.
 */

import { Log } from "@geoleaf/host-runtime";

import { getPluginConfig } from "./config.js";

type StudioApp = typeof import("./app/studio-app.js");

let loading: Promise<StudioApp> | null = null;

/** Loads the application once; a failed load is forgotten so the next click retries. */
function loadApp(): Promise<StudioApp> {
    loading ??= import("./app/studio-app.js").catch((error: unknown) => {
        loading = null;
        throw error;
    });
    return loading;
}

/**
 * Opens the studio, loading it on the first call.
 *
 * @returns `false` when the profile switched the plugin off (`modules.studio.enabled: false`) or
 *   the application could not be loaded or shown; `true` once the panel is open.
 */
export async function openStudio(): Promise<boolean> {
    if (!getPluginConfig().enabled) return false;
    try {
        const app = await loadApp();
        return await app.openStudio();
    } catch (error) {
        Log.error("[GeoLeaf.Studio] the studio could not be opened:", error);
        return false;
    }
}

/**
 * Closes the panel, then writes the draft. Does nothing when it was never opened.
 *
 * @returns Resolves once the draft is written.
 */
export async function closeStudio(): Promise<void> {
    if (!loading) return;
    const app = await loading;
    await app.closeStudio();
}

/**
 * Ends the studio with the application. Does nothing when it was never opened.
 *
 * @returns Resolves once the draft is written.
 */
export async function endStudio(): Promise<void> {
    if (!loading) return;
    const app = await loading;
    await app.endStudio();
}
