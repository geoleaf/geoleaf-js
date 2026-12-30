/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
/**
 * @description Facade public of the UI module.
 * Exposes {@link UI} — the main UI orchestrator that coordinates theme management,
 * notifications, the interface around the map (tabs, panels, tools) and event delegation.
 *
 * ⚠️ The **filter panel is NOT here**: it is owned by the in-core `filter` capability,
 * which mounts it on `geoleaf:app:ready`. Reach it through `GeoLeaf.Filter`, never through
 * this façade.
 *
 * @see `kernel/ui/ui-api.ts` for the full implementation
 *
 * @example
 * ```ts
 * GeoLeaf.UI.init({ map, config: profileConfig });
 * GeoLeaf.UI.applyTheme("dark");
 * ```
 */

export { UI } from "../kernel/ui/ui-api.js";
