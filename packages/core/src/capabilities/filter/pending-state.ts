/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The part of a restored filter the panel cannot show yet.
 *
 * A shared link is read before every layer of its map has loaded, and the panel only shows the
 * fields, and the choices, of the layers shown. What it cannot take yet filters all the same, and
 * is written in the panel as soon as it can be. The next map, a reset, another restoration, or a
 * hand on the field itself forgets it.
 */

import type { ActiveField } from "./engine/types.js";
import { readActiveFilter } from "./panel/state.js";
import { deserializeActiveFilter } from "./serialize.js";
import type { FilterConfig, SerializedFilterField, SerializedFilterState } from "./types.js";

let _pending: SerializedFilterField[] = [];

/** Whether what the panel gives back for a field holds everything that was asked of it. */
function _holds(shown: SerializedFilterField | undefined, asked: SerializedFilterField): boolean {
    return (asked.values ?? []).every((value) => shown?.values?.includes(value) === true);
}

/**
 * Keeps the entries of `asked` that the panel did not take.
 *
 * @param asked - The state just written on the panel.
 * @param shown - The state read back from it.
 * @param shownIds - The fields the panel shows.
 */
export function keepPending(
    asked: SerializedFilterState,
    shown: SerializedFilterState,
    shownIds: ReadonlySet<string>
): void {
    const byId = new Map(shown.fields.map((field) => [field.id, field]));
    _pending = (asked.fields ?? []).filter(
        (field) =>
            field.kind !== "proximity" &&
            !(shownIds.has(field.id) && _holds(byId.get(field.id), field))
    );
}

/** The entries still waiting. */
export function pendingState(): SerializedFilterState {
    return { fields: [..._pending] };
}

/** Forgets what waits for one field, or for all of them. */
export function forgetPending(fieldId?: string): void {
    _pending = fieldId === undefined ? [] : _pending.filter(({ id }) => id !== fieldId);
}

/**
 * The whole active filter: what the panel holds, and what a link asked for that the panel cannot
 * show yet — which speaks for its field in place of the panel.
 *
 * @param panelEl - The mounted filter panel, or `null` when none is.
 * @param config - The filter configuration.
 */
export function readWholeFilter(panelEl: HTMLElement | null, config: FilterConfig): ActiveField[] {
    const waiting = deserializeActiveFilter(pendingState(), config);
    const ids = new Set(waiting.map(({ descriptor }) => descriptor.id));
    const held = readActiveFilter(panelEl, config).filter(({ descriptor: { id } }) => !ids.has(id));
    return [...held, ...waiting];
}
