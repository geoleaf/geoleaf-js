/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * panel-resize.ts
 *
 * The table's resize handle: the shared one of `@geoleaf/host-runtime`, under the table's own
 * classes, label and bounds.
 */

import { createPanelResizeHandle, tLabel } from "@geoleaf/host-runtime";
import type { TableConfig } from "./types.js";
import type { EventCleanup } from "./event-cleanups.js";

/**
 * Creates the resize handle.
 * @param {HTMLElement} container - Table container
 * @param {Object} config - Configuration: `minHeight` and `maxHeight` bound the panel
 * @param {EventCleanup[]} cleanups - Event cleanup callbacks array; receives one teardown
 * @returns {HTMLElement}
 */
export function createResizeHandle(
    container: HTMLElement,
    config: TableConfig,
    cleanups: EventCleanup[]
): HTMLElement {
    const { element, dispose } = createPanelResizeHandle(container, {
        label: tLabel("aria.table.resize"),
        minHeight: config.minHeight || "20%",
        maxHeight: config.maxHeight || "80%",
    });
    element.classList.add("gl-table-panel__resize-handle");
    element.firstElementChild?.classList.add("gl-table-panel__resize-bar");
    cleanups.push(dispose);
    return element;
}
