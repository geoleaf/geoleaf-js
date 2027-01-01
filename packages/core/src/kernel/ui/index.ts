/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description Public barrel for the kernel UI primitives consumed by capabilities.
 *
 * Mediated entry point for the `capabilities/ → kernel/` boundary (rule R.8).
 *
 * ⚠️ **Deliberately narrow.** `kernel/ui/` is the largest kernel sub-tree, and most of
 * it is internal (the interface, the menu). This barrel
 * exposes only what capabilities legitimately reuse — shared component builders and the
 * theme surface. Widening it is a decision, not a formality.
 */

export { _UIComponents } from "./components.js";
export { createPillSearchInput } from "./pill-search.js";
export { _UITheme } from "./theme.js";

// The tools and the panes of the interface: a capability declares its own here, and never learns
// which layout shows it.
export {
    closeMapTool,
    registerMapTool,
    type MapTool,
    type ToolOption,
    type ToolOptionsZone,
} from "./map-tools.js";
export { closePane, openPane, registerPanelPane, setPaneCount } from "./panel-panes.js";
export { setShellPaneSize } from "./shell/shell.js";
