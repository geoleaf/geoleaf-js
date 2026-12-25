/*!
 * GeoLeaf Core (feature-info capability) — Public API facade
 * © 2026 Mattieu Pottier — MIT License
 *
 * Façade only: exposes the plugin's public surface (INV-FACADE). All methods
 * delegate to internal modules — no business logic here.
 * https://geoleaf.dev
 */
import { closePopup, getPopupFeature, handleClick, wouldOpen } from "./surfaces/popup.js";
import { openSidePanel, closeSidePanel, getSidePanelFeature } from "./surfaces/sidepanel.js";
import { getLayerBinding } from "./convert.js";
import { getFeatureInfoConfig } from "./config.js";
import type { FeatureInfoLayerBinding, FeatureInfoPublicApi } from "./types.js";

/** Builds the object mounted on `GeoLeaf.FeatureInfo`. */
export function buildPublicApi(): FeatureInfoPublicApi {
    return {
        isEnabled(): boolean {
            return getFeatureInfoConfig().enabled;
        },

        /** Closes both the popup and the side-panel if open. */
        close(): void {
            closePopup();
            closeSidePanel();
        },

        openPopup(detail, layout, options): void {
            if (!getFeatureInfoConfig().enabled) return;
            handleClick(detail, layout, options);
        },

        openSidePanel(detail, layout, options): void {
            if (!getFeatureInfoConfig().enabled) return;
            openSidePanel(detail, layout, options);
        },

        getConfig(layerId): FeatureInfoLayerBinding | null {
            return getLayerBinding(layerId);
        },

        canOpen(layerId, properties): boolean {
            return getFeatureInfoConfig().enabled && wouldOpen(layerId, properties);
        },

        getOpenFeature() {
            // The panel first: « see more » opens it over a popup that may linger.
            return getSidePanelFeature() ?? getPopupFeature();
        },
    };
}
