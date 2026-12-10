/*!
 * @geoleaf-plugins/studio — the form of a profile file
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Every parameter the descriptor lists for a file, as a form: one row per key, one repeatable
 * group per collection, a JSON field for what no form can describe. The keys are listed from the
 * descriptor, never written here; their values are read from the draft as it stands, and every
 * gesture goes back to the draft as a command through the intents.
 *
 * A key whose element keys the descriptor also lists (an object described key by key) is not
 * drawn as a whole: its keys are.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { DraftFile } from "../domain/draft.js";
import type { JsonValue } from "../domain/json.js";
import { keyState } from "../domain/materialize.js";
import { type FileEntry, type Param, pointerOf } from "../services/descriptor.js";

import { textEl } from "./dom.js";
import { renderCollection } from "./param-array.js";
import { renderParam } from "./param-field.js";
import { type FilterState, matches, renderFilterBar } from "./param-filters.js";

/** What a form asks of the draft. */
interface FormIntents {
    /** Writes a value at a pointer of the file; `focusId` is focused after the redraw. */
    readonly set: (pointer: string, value: JsonValue, focusId?: string) => void;
    /** Switches a key off. */
    readonly off: (pointer: string, focusId?: string) => void;
}

/** What a form shows. */
interface FormView {
    readonly file: DraftFile;
    readonly entry: FileEntry;
    /** The window's filter state, edited in place by the bar. */
    readonly filters: FilterState;
    /** Keys the studio maintains itself, shown read-only. */
    readonly readOnly?: (param: Param) => boolean;
    /** Keys another tab edits, not drawn here. */
    readonly hidden?: (param: Param) => boolean;
    /** What to offer while a key is typed — the attribute names, for a key that names one. */
    readonly suggest?: (key: string) => readonly string[] | null;
}

/**
 * Renders a file's form: the filter bar, the reload notice when it applies, and the rows.
 *
 * @param view - The file, its parameters and the filters.
 * @param intents - Where its gestures go.
 * @returns The form's element.
 */
export function renderFileForm(view: FormView, intents: FormIntents): HTMLElement {
    const root = createEl("div", "gl-studio-form-file");
    const top = topLevel(view.entry.params).filter((p) => !view.hidden?.(p));
    if (pendingReload(view.file, top)) {
        root.append(textEl("p", "gl-studio-notice", tLabel("studio.param.reloadNotice")));
    }
    const list = createEl("div", "gl-studio-params");
    const count = textEl("p", "gl-studio-help gl-studio-params__count", "");
    count.setAttribute("aria-live", "polite");
    const fill = (): void => fillList(list, count, view, top, intents);
    root.append(renderFilterBar(view.filters, fill), count, list);
    fill();
    return root;
}

/** The keys of the file's root level: no element key, no container whose keys are listed. */
function topLevel(params: readonly Param[]): Param[] {
    return params.filter(
        (p) =>
            !p.key.includes("[]") &&
            (p.widget === "collection" || !params.some((o) => o.key.startsWith(`${p.key}.`)))
    );
}

/** Marks a row with the key it edits — what a validation finding leads to. */
function byPointer(pointer: string, row: HTMLElement): HTMLElement {
    row.dataset["glPointer"] = pointer;
    return row;
}

function fillList(
    list: HTMLElement,
    count: HTMLElement,
    view: FormView,
    top: readonly Param[],
    intents: FormIntents
): void {
    const rows: HTMLElement[] = [];
    top.forEach((param, index) => {
        const pointer = pointerOf(param.key);
        const state = keyState(view.file, pointer);
        if (!matches(param, state.touched, view.filters)) return;
        const id = `gl-studio-p${index}`;
        const readOnly = view.readOnly?.(param) ?? false;
        if (param.widget === "collection") {
            rows.push(
                byPointer(
                    pointer,
                    renderCollection({
                        id,
                        param,
                        under: view.entry.params.filter((p) => p.key.startsWith(`${param.key}[]`)),
                        state,
                        readOnly,
                        commit: (next, focusId) => intents.set(pointer, next, focusId),
                        off: () => intents.off(pointer, `${id}-on`),
                        visible: (child) =>
                            matches(child, false, {
                                ...view.filters,
                                query: "",
                                modifiedOnly: false,
                            }),
                        ...(view.suggest ? { suggest: view.suggest } : {}),
                    })
                )
            );
            return;
        }
        rows.push(
            byPointer(
                pointer,
                renderParam(
                    param,
                    state,
                    {
                        set: (value) => intents.set(pointer, value),
                        off: () => intents.off(pointer, `${id}-on`),
                    },
                    {
                        id,
                        label: param.key,
                        readOnly,
                        suggestions: view.suggest?.(param.key) ?? null,
                    }
                )
            )
        );
    });
    list.replaceChildren(...rows);
    if (!rows.length) list.append(textEl("p", "gl-studio-help", tLabel("studio.filter.none")));
    count.textContent = tLabel("studio.filter.count")
        .replace("{shown}", String(rows.length))
        .replace("{total}", String(top.length));
}

/** Whether a key of the file the user changed applies only when the profile is reloaded. */
function pendingReload(file: DraftFile, top: readonly Param[]): boolean {
    const touched = [...file.overrides.keys(), ...file.removed];
    return touched.some((pointer) => {
        const param = top.find(
            (p) => pointer === pointerOf(p.key) || pointer.startsWith(`${pointerOf(p.key)}/`)
        );
        return !param?.live;
    });
}
