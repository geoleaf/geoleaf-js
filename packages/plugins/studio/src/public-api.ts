/*!
 * @geoleaf-plugins/studio — Public API facade
 * © 2026 Mattieu Pottier — MIT License
 *
 * Façade only: exposes the plugin's public surface (INV-FACADE). Methods are
 * thin wrappers that delegate to internal modules — no business logic here.
 * https://geoleaf.dev
 */

import { closeStudio, openStudio } from "./studio-api.js";

/**
 * Builds the object mounted on `GeoLeaf.Studio`.
 */
export function buildPublicApi() {
    return {
        /**
         * Opens the studio, loading it on the first call. A draft saved by an earlier visit is
         * offered back.
         *
         * @returns Resolves to `false` when the profile switched the plugin off or the studio
         *   could not be loaded or shown, `true` once its panel is open.
         */
        open(): Promise<boolean> {
            return openStudio();
        },
        /**
         * Closes the studio's panel, then writes the draft. The next opening shows the work as it
         * was left.
         *
         * @returns Resolves once the draft is written.
         */
        close(): Promise<void> {
            return closeStudio();
        },
    };
}
