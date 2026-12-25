/*!
 * @geoleaf-plugins/studio — the small parts the data forms are made of
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A labelled field, a labelled list, a button, and the list of outcomes tied to the field it is
 * about. Every text goes through `textContent`: a layer title read from a service is shown as it
 * is, never as markup.
 */

import { createEl } from "@geoleaf/host-runtime";

import { checkUrl } from "@geoleaf/profile-kit";
import type { Notice } from "../services/import.js";

import type { ImportReport } from "./data-tab.js";
import { labelWith, textEl as text } from "./dom.js";

/** Marks a field whose value outlives a redraw, with the report that emptied it, if any. */
const KEEP = "data-keep";

/** The report mark of a kept field; `""` when no report emptied it. */
function keepMark(el: HTMLElement): string {
    return el.getAttribute(KEEP) ?? "";
}

/** A labelled input and the row that holds both. */
export interface Field {
    readonly row: HTMLElement;
    readonly input: HTMLInputElement;
}

/**
 * A labelled input. An address (`type` `"url"`) is typed as text: the studio's own policy judges
 * it and says why, where the browser's `type="url"` would block the form with a message of its
 * own, or let `http:` pass.
 *
 * @param id - The input's id.
 * @param labelKey - The translation key of its label.
 * @param type - The input type; `"url"` for an address.
 * @returns The row and the input.
 */
export function field(id: string, labelKey: string, type: string): Field {
    const row = createEl("div", "gl-studio-field");
    const label = text("label", undefined, labelWith(labelKey));
    label.setAttribute("for", id);
    const input = createEl("input", "gl-studio-input", {
        id,
        type: type === "url" ? "text" : type,
        autocomplete: "off",
    });
    input.setAttribute(KEEP, "");
    if (type === "url") {
        input.setAttribute("inputmode", "url");
        input.setAttribute("spellcheck", "false");
    }
    row.append(label, input);
    return { row, input };
}

/**
 * Pairs values with their translated labels.
 *
 * @param values - The values.
 * @param prefix - The translation key prefix of their labels.
 * @returns `[value, label]` pairs, for {@link select}.
 */
export function translated(
    values: readonly string[],
    prefix: string
): Array<readonly [string, string]> {
    return values.map((value) => [value, labelWith(`${prefix}${value}`)] as const);
}

/**
 * A labelled list.
 *
 * @param id - The list's id.
 * @param labelKey - The translation key of its label.
 * @param options - `[value, label]` pairs, labels shown as text.
 * @returns The row and the list.
 */
export function select(
    id: string,
    labelKey: string,
    options: ReadonlyArray<readonly [string, string]>
): { row: HTMLElement; input: HTMLSelectElement } {
    const row = createEl("div", "gl-studio-field");
    const label = text("label", undefined, labelWith(labelKey));
    label.setAttribute("for", id);
    const input = createEl("select", "gl-studio-input", { id, [KEEP]: "" });
    for (const [value, shown] of options) {
        const option = text("option", undefined, shown);
        option.setAttribute("value", value);
        input.append(option);
    }
    row.append(label, input);
    return { row, input };
}

/**
 * A button with a translated label.
 *
 * @param labelKey - The translation key of its text.
 * @param disabled - Whether it is disabled — while a request runs.
 * @param onClick - What it does; ignored for a submit button, whose form says.
 * @param type - `"button"` or `"submit"`.
 * @returns The button.
 */
export function button(
    labelKey: string,
    disabled: boolean,
    onClick: () => void,
    type: "button" | "submit" = "button"
): HTMLButtonElement {
    const b = text("button", "gl-studio-btn", labelWith(labelKey));
    b.setAttribute("type", type);
    b.disabled = disabled;
    if (type === "button") b.addEventListener("click", onClick);
    return b;
}

/**
 * The outcome of the last request of a form.
 *
 * @param id - The list's id, for `aria-describedby`.
 * @param report - The outcome, if any.
 * @returns The list.
 */
export function outcomeList(id: string, report: ImportReport | null): HTMLElement {
    const list = createEl("ul", "gl-studio-notices", { id });
    for (const notice of report?.notices ?? []) {
        list.append(text("li", undefined, labelWith(notice.key, notice.params)));
    }
    if (report?.failed) list.classList.add("gl-studio-notices--error");
    return list;
}

/**
 * Ties the outcome to the field it is about, so that a refusal is read with the field.
 *
 * @param input - The field.
 * @param outcome - The outcome list.
 * @param report - The outcome, if any.
 */
export function tieTo(
    input: HTMLInputElement,
    outcome: HTMLElement,
    report: ImportReport | null
): void {
    if (report) input.setAttribute("aria-describedby", outcome.id);
    input.setAttribute("aria-invalid", String(report?.failed === true));
}

/** A mark of its own for each report that empties a form. */
const emptied = new WeakMap<ImportReport, string>();
let marks = 0;

/**
 * Draws fields empty after a report: what was typed before it is not put back, what is typed
 * from now on is kept as in any other form.
 *
 * @param fields - The fields, as just drawn.
 * @param report - The report that empties them.
 */
export function startEmpty(fields: Iterable<HTMLElement>, report: ImportReport): void {
    const mark = emptied.get(report) ?? `after-${(marks += 1)}`;
    emptied.set(report, mark);
    for (const el of fields) el.setAttribute(KEEP, mark);
}

/** Whether a list offers a value: one it does not hold would leave it on nothing. */
function offers(list: HTMLSelectElement, value: string): boolean {
    return Array.from(list.options).some((option) => option.value === value);
}

/**
 * Keeps what the user typed in the data forms across a redraw of the panel: a refusal redraws
 * it, and an address to correct must still be there. A list is restored first, and its change
 * announced, so that the fields it shows are the ones restored next; a value its new options no
 * longer hold — another service offers other formats — is let go. A field emptied by a report
 * ({@link startEmpty}) takes back only what was typed after it.
 *
 * @param panel - The panel, before it is emptied.
 * @returns Restores the values into the fields of the same id, once the panel is drawn again.
 */
export function keepTyped(panel: HTMLElement): () => void {
    const kept = Array.from(
        panel.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[${KEEP}]`)
    )
        .filter((el) => el.id && el.value)
        .map((el) => [el.id, el.value, keepMark(el)] as const);
    return () => {
        const fields = Array.from(
            panel.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[${KEEP}]`)
        );
        const byId = new Map(fields.map((el) => [el.id, el]));
        const lists = kept.filter(([id]) => byId.get(id) instanceof HTMLSelectElement);
        const inputs = kept.filter(([id]) => byId.get(id) instanceof HTMLInputElement);
        for (const [id, value, mark] of [...lists, ...inputs]) {
            const el = byId.get(id);
            if (!el || (el instanceof HTMLInputElement && el.value)) continue;
            const emptiedBy = keepMark(el);
            if (emptiedBy && emptiedBy !== mark) continue;
            if (el instanceof HTMLSelectElement && !offers(el, value)) continue;
            el.value = value;
            if (el instanceof HTMLSelectElement) el.dispatchEvent(new Event("change"));
        }
    };
}

/**
 * The warning an address earns when it carries a key: it is published with the map.
 *
 * @param address - The address, as declared.
 * @returns The warning, or none.
 */
export function keyWarnings(address: string): Notice[] {
    const checked = checkUrl(address, "https");
    if (!checked.ok || !checked.keyParams.length) return [];
    return [{ key: "studio.url.apiKey", params: { names: checked.keyParams.join(", ") } }];
}
