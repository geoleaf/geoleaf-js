/*!
 * @geoleaf-plugins/studio — the assistants of a style tab
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Two assistants above a style's form. The categorized one writes one rule per value of an
 * attribute the inspector read; the graduated one writes a `classes` block, which the map
 * classifies when it loads — and, once written, can be frozen into the rules it would draw. Each
 * replaces the way the style is drawn in one step of the history. Attribute names and values come
 * from imported data: they are shown as text, never as markup.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { FieldSummary } from "../domain/inspect.js";
import {
    CATEGORY_COLORS,
    CLASS_COUNT,
    CLASS_METHODS,
    type ClassesRequest,
} from "../domain/style-rules.js";

import type { ImportReport } from "./data-tab.js";
import { textEl as text } from "./dom.js";
import { button, field, outcomeList, select, translated } from "./form-parts.js";
import "../css/geoleaf-studio-layers.css";

/** Colour stops a graduated style starts from: light to dark red. */
const DEFAULT_STOPS = ["#fee5d9", "#a50f15"] as const;

/** What the assistants of a style show. */
export interface StyleAssistView {
    /** The style file. */
    readonly path: string;
    /** The attributes of the layer's imported data, or `null` when it has none to read. */
    readonly fields: readonly FieldSummary[] | null;
    /** Whether the style holds a `classes` block. */
    readonly graduated: boolean;
    /** Whether this host classifies — whether the join capability is installed. */
    readonly classification: boolean;
    /** The last outcome, if any. */
    readonly report: ImportReport | null;
    /** Whether a freeze runs. */
    readonly busy: boolean;
}

/** What the assistants ask for. */
export interface StyleAssistIntents {
    readonly categorize: (field: string) => void;
    readonly graduate: (request: ClassesRequest) => void;
    readonly freeze: () => void;
}

/**
 * Renders the assistants of a style.
 *
 * @param view - What they show.
 * @param intents - What their buttons ask for.
 * @returns The section.
 */
export function renderStyleAssist(view: StyleAssistView, intents: StyleAssistIntents): HTMLElement {
    const id = `gl-studio-assist-${view.path.replace(/[^a-z0-9]+/gi, "-")}`;
    const section = createEl("section", "gl-studio-assist");
    section.append(
        text("h3", "gl-studio-subtitle", tLabel("studio.assist.title")),
        text("p", "gl-studio-help", tLabel("studio.assist.help")),
        categorized(id, view, intents),
        graduated(id, view, intents),
        outcomeList(`${id}-outcome`, view.report)
    );
    return section;
}

function group(legendKey: string): HTMLFieldSetElement {
    const box = createEl("fieldset", "gl-studio-fieldset");
    box.append(text("legend", undefined, tLabel(legendKey)));
    return box;
}

function categorized(id: string, view: StyleAssistView, intents: StyleAssistIntents): HTMLElement {
    const box = group("studio.assist.categorized");
    const fields = (view.fields ?? []).filter((f) => f.values.length > 0);
    if (!fields.length) {
        const key = view.fields ? "studio.assist.noValues" : "studio.assist.noSummary";
        box.append(text("p", "gl-studio-help", tLabel(key)));
        return box;
    }
    const pick = select(
        `${id}-cat-field`,
        "studio.assist.field",
        fields.map((f) => [f.name, f.name] as const)
    );
    // An identifier, one value per feature, would make a rule per feature: the field offered first
    // is the first whose values the palette can tell apart.
    const fit = fields.find(
        (f) => !f.distinctCapped && f.distinct >= 2 && f.distinct <= CATEGORY_COLORS
    );
    if (fit) pick.input.value = fit.name;
    box.append(
        pick.row,
        button("studio.assist.categorize", view.busy, () => intents.categorize(pick.input.value))
    );
    return box;
}

function graduated(id: string, view: StyleAssistView, intents: StyleAssistIntents): HTMLElement {
    const box = group("studio.assist.graduated");
    const numeric = (view.fields ?? []).filter((f) => f.type === "number");
    const name = numeric.length
        ? select(
              `${id}-grad-field`,
              "studio.assist.field",
              numeric.map((f) => [f.name, f.name] as const)
          )
        : field(`${id}-grad-field`, "studio.assist.field", "text");
    const method = select(
        `${id}-grad-method`,
        "studio.assist.method",
        translated(CLASS_METHODS, "studio.assist.method.")
    );
    const count = field(`${id}-grad-count`, "studio.assist.count", "number");
    count.input.min = String(CLASS_COUNT.min);
    count.input.max = String(CLASS_COUNT.max);
    if (!count.input.value) count.input.value = "5";
    const from = field(`${id}-grad-from`, "studio.assist.colorFrom", "color");
    const to = field(`${id}-grad-to`, "studio.assist.colorTo", "color");
    from.input.value = DEFAULT_STOPS[0];
    to.input.value = DEFAULT_STOPS[1];
    const write = button("studio.assist.graduate", view.busy, () =>
        intents.graduate({
            field: name.input.value,
            method: method.input.value as ClassesRequest["method"],
            // An empty field is no count — `Number("")` would read it as 0.
            count: count.input.value.trim() ? Number(count.input.value) : Number.NaN,
            colors: [from.input.value, to.input.value],
        })
    );
    const joinKey = view.classification ? "studio.assist.joinHere" : "studio.assist.joinMissing";
    box.append(name.row, method.row, count.row, from.row, to.row, write);
    box.append(text("p", "gl-studio-help", tLabel(joinKey)));
    if (view.graduated) box.append(...freezeControls(view, intents));
    return box;
}

function freezeControls(view: StyleAssistView, intents: StyleAssistIntents): HTMLElement[] {
    const why = !view.fields
        ? "studio.assist.freeze.noData"
        : !view.classification
          ? "studio.assist.freeze.noJoin"
          : null;
    const freeze = button("studio.assist.freeze", view.busy || why !== null, intents.freeze);
    return why
        ? [freeze, text("p", "gl-studio-help", tLabel(why))]
        : [freeze, text("p", "gl-studio-help", tLabel("studio.assist.freezeHelp"))];
}
