/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * bottom-drawer.ts
 *
 * The table's container as the shared bottom panel of `@geoleaf/host-runtime`: which controller
 * goes with which container, and the height the table publishes under its own name.
 */

import { createBottomPanel, tLabel } from "@geoleaf/host-runtime";
import { TableContract } from "./table-seam.js";

/**
 * What the table asks of its drawer. Declared here and not imported: the type reaches the published
 * declarations, and `@geoleaf/host-runtime` is not on the registry.
 */
interface TableDrawer {
    /** Shows the drawer, after asking any other bottom panel to close. */
    open(): void;
    /** Hides the drawer. */
    close(): void;
    /** Hides the drawer and releases its listeners. */
    destroy(): void;
}

let _held: { container: HTMLElement; panel: TableDrawer } | null = null;

/**
 * Publishes the drawer's real height on the body as `--gl-table-panel-height`, the name a page
 * may already read; removed when it closes.
 */
function _publishHeight(heightPx: number | null): void {
    if (heightPx === null) document.body.style.removeProperty("--gl-table-panel-height");
    else document.body.style.setProperty("--gl-table-panel-height", `${heightPx}px`);
}

/**
 * The controller of the table's container, built at the first call for that container.
 *
 * @param container - The table's panel element.
 * @returns Its bottom-panel controller; the same one for the same container.
 */
export function drawerOf(container: HTMLElement): TableDrawer {
    if (_held?.container === container) return _held.panel;
    releaseDrawer();
    const panel = createBottomPanel(container, {
        label: tLabel("aria.table.panel"),
        // Escape, or another bottom panel opening: the table's own close, which resets its
        // buttons, drops the highlight and fires `geoleaf:table:closed`.
        onRequestClose: () => TableContract.hide(),
        onHeightChange: _publishHeight,
    });
    _held = { container, panel };
    return panel;
}

/** Closes and forgets the controller. The container itself is the caller's to remove. */
export function releaseDrawer(): void {
    _held?.panel.destroy();
    _held = null;
}
