/*!
 * GeoLeaf Core (share capability) — public API surface
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Share capability — public API surface.
 *
 * Builds the object mounted on `GeoLeaf.Share`.
 *
 * Exposes
 * the panel controls (`openShareDialog` / `closeShareDialog` / `isOpen` / `getShareUrl`)
 * plus capability read helpers (`isEnabled` / `getConfig`) for integrators / no-code
 * studio.
 */

import { buildShareUrl } from "./share-link.js";
import { closePane, openPane } from "../../../kernel/ui/index.js";
import { isSharePanelOpen, SHARE_PANE } from "./share-panel.js";
import { getShareConfig, type ShareCapabilityConfig } from "./config.js";
import type { ShareApi } from "./types.js";

/** Read helpers added to the Share facade for integrators / no-code studio. */
export interface ShareReadApi {
    /** Returns `true` when share is enabled (`modules.permalink.share.enabled !== false`). */
    isEnabled(): boolean;
    /** Returns the resolved `modules.permalink.share` config (merged over the built-in defaults). */
    getConfig(): ShareCapabilityConfig;
}

/** The object mounted on `GeoLeaf.Share` — panel controls + read helpers. */
export type SharePublicApi = ShareApi & ShareReadApi;

/**
 * Public Share facade — bound to `GeoLeaf.Share`.
 */
export const Share: SharePublicApi = {
    /** Opens the share panel (link + on-demand QR code). */
    openShareDialog(): void {
        openPane(SHARE_PANE);
    },

    /** Closes the share panel if it is open. */
    closeShareDialog(): void {
        if (isSharePanelOpen()) closePane();
    },

    /** Returns whether the share panel is currently open. */
    isOpen(): boolean {
        return isSharePanelOpen();
    },

    /** Returns the current shareable URL (no DOM side-effect). */
    getShareUrl(): string {
        return buildShareUrl();
    },

    /** Returns `true` when share is enabled (`modules.permalink.share.enabled !== false`). */
    isEnabled(): boolean {
        return getShareConfig().enabled !== false;
    },

    /** Returns the resolved `modules.permalink.share` config (merged over the built-in defaults). */
    getConfig(): ShareCapabilityConfig {
        return getShareConfig();
    },
};
