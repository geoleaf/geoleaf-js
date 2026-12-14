/*!
 * @geoleaf-plugins/studio — what a data file holds, shown
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The inspector's summary as a table: the number of features, their extent and geometry types,
 * then one row per attribute — its type, how many features carry it, its first distinct values.
 * Attribute names and values come from the data file, so they are text and nothing else.
 */

import { createEl } from "@geoleaf/host-runtime";

import { type FieldSummary, readSummary } from "../domain/inspect.js";
import type { JsonObject } from "../domain/json.js";

import { labelWith, textEl as text } from "./dom.js";

/** Distinct values listed per attribute in the table — the summary keeps more. */
const SHOWN_VALUES = 8;

/**
 * Renders a stored summary.
 *
 * @param stored - The summary kept with the data file.
 * @returns The inspector section; a summary of an unexpected shape shows as unavailable.
 */
export function renderInspector(stored: JsonObject): HTMLElement {
    const section = createEl("section", "gl-studio-inspector");
    section.append(text("h3", "gl-studio-subtitle", labelWith("studio.inspect.title")));
    const summary = readSummary(stored);
    if (!summary) {
        section.append(text("p", "gl-studio-help", labelWith("studio.inspect.none")));
        return section;
    }
    const types = Object.entries(summary.geometryTypes)
        .map(([type, n]) => `${type} ${String(n)}`)
        .join(", ");
    section.append(
        text(
            "p",
            "gl-studio-help",
            labelWith("studio.inspect.count", { n: String(summary.count) })
        ),
        text("p", "gl-studio-help", labelWith("studio.inspect.geometries", { types }))
    );
    if (summary.bbox) {
        const bbox = summary.bbox.map((v) => String(Math.round(v * 1e5) / 1e5)).join(", ");
        section.append(text("p", "gl-studio-help", labelWith("studio.inspect.bbox", { bbox })));
    }
    section.append(scrollRegion(fieldTable(summary.fields)));
    if (summary.fieldsOmitted > 0) {
        const n = String(summary.fieldsOmitted);
        section.append(text("p", "gl-studio-help", labelWith("studio.inspect.omitted", { n })));
    }
    return section;
}

/**
 * Wraps the table in the region that scrolls it sideways on a narrow panel. The region takes the
 * keyboard's focus and is named after the table: a scrolling box with nothing focusable inside
 * cannot be scrolled without a pointer (WCAG 2.1.1).
 */
function scrollRegion(table: HTMLElement): HTMLElement {
    const region = createEl("div", "gl-studio-table-scroll");
    region.tabIndex = 0;
    region.setAttribute("role", "region");
    region.setAttribute("aria-label", labelWith("studio.inspect.fields"));
    region.append(table);
    return region;
}

function fieldTable(fields: readonly FieldSummary[]): HTMLElement {
    const table = createEl("table", "gl-studio-table");
    table.append(text("caption", undefined, labelWith("studio.inspect.fields")));
    const head = createEl("tr");
    for (const key of ["name", "type", "present", "values"]) {
        const th = text("th", undefined, labelWith(`studio.inspect.col.${key}`));
        th.setAttribute("scope", "col");
        head.append(th);
    }
    const body = createEl("tbody");
    for (const field of fields) {
        const values = field.values.slice(0, SHOWN_VALUES);
        const more = field.distinct > values.length ? " …" : "";
        const row = createEl("tr");
        const name = text("th", undefined, field.name);
        name.setAttribute("scope", "row");
        row.append(
            name,
            text("td", undefined, labelWith(`studio.inspect.type.${String(field.type)}`)),
            text("td", undefined, String(field.present)),
            text("td", undefined, values.map(String).join(", ") + more)
        );
        body.append(row);
    }
    table.append(createEl("thead"), body);
    table.querySelector("thead")?.append(head);
    return table;
}
