/*!
 * @geoleaf-plugins/studio — the preview control of a style tab
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A button that shows the style being edited on the host map, or takes it away, and what the
 * preview does not show: the core restyles a layer with its paint and its rules, while labels,
 * scales and the legend are applied when the map loads the profile.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { ImportReport } from "./data-tab.js";
import { textEl as text } from "./dom.js";
import { button, outcomeList } from "./form-parts.js";

/** What the preview control shows. */
export interface PreviewBarView {
    /** The style file. */
    readonly path: string;
    /** Whether this style is the one shown on the map. */
    readonly active: boolean;
    /** The outcome of the last attempt, if any. */
    readonly report: ImportReport | null;
    /** Whether an attempt runs. */
    readonly busy: boolean;
}

/**
 * Renders the preview control.
 *
 * @param view - What it shows.
 * @param onToggle - Shows the style, or takes it away.
 * @returns The section.
 */
export function renderPreviewBar(view: PreviewBarView, onToggle: () => void): HTMLElement {
    const id = `gl-studio-preview-${view.path.replace(/[^a-z0-9]+/gi, "-")}`;
    const section = createEl("section", "gl-studio-preview");
    const key = view.active ? "studio.preview.hide" : "studio.preview.show";
    const toggle = button(key, view.busy, onToggle);
    toggle.setAttribute("aria-pressed", String(view.active));
    section.append(
        text("h3", "gl-studio-subtitle", tLabel("studio.preview.title")),
        toggle,
        text(
            "p",
            "gl-studio-help",
            tLabel(view.active ? "studio.preview.live" : "studio.preview.help")
        ),
        outcomeList(`${id}-outcome`, view.report)
    );
    return section;
}
