/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Table — row activation
 *
 * When the user activates a row — a double-click on it, Enter while the row itself has the
 * focus, or a press on its button (`row-opener.ts`) —, the table opens the entity's info surface through the core's keyboard map
 * access (`openFeature`), the focus coming back to where the gesture was made when the surface closes, and emits
 * `geoleaf:table:rowActivated` either way. That is what makes the table an alternative to
 * the map: without it, a keyboard user could list the entities and open none.
 *
 * Without the `map-access` capability (absent from the bundle, or switched off by the profile)
 * nothing opens: the event alone is emitted, and the console says once why.
 *
 * ## Two listeners on the tbody, none on the rows
 *
 * The virtual window re-creates its rows on every scroll. A listener per row would have to
 * be re-attached each time; a delegated one sits on the tbody, which lives as long as the
 * render does, and therefore follows any row without knowing it was re-created. Row
 * selection is wired the same way, for the same reason (`renderer.ts`).
 *
 * ## 🛑 A double-click must leave the selection as it found it
 *
 * A double-click is two clicks, and a row click toggles the selection: left alone, the
 * gesture toggles twice, and on a multiple selection it does not even come back to where it
 * started — the first click replaces the selection by the row, the second clears it.
 *
 * Delaying every click to learn whether a second one follows would make the whole table
 * slower for the sake of one gesture. So the first click still acts at once, the row click
 * handler ignores the second one (`event.detail > 1`), and the activation puts back the
 * selection and the range anchor remembered just before the first click.
 */

import { getMapAccess, MAP_ACCESS_CAPABILITY, warnCapabilityMissing } from "@geoleaf/host-runtime";
import { _eventCleanups } from "./event-cleanups.js";
import { updateToolbarButtonsState } from "./selection-actions.js";
import { fireEvent, tableState } from "./table-state.js";
import { ROW_OPENER_CLASS } from "./row-opener.js";
import { TableContract } from "./table-seam.js";
import { events as _events } from "./utils/events.js";
import * as viewModel from "./view-model.js";

/** The selection as it stood just before a row was clicked. */
interface SelectionSnapshot {
    featureId: string;
    selectedIds: string[];
    anchorId: string | null;
}

let beforeClick: SelectionSnapshot | null = null;

/**
 * Remembers the selection and the range anchor as they stand, on behalf of a row about to
 * be clicked.
 *
 * Called by the row's click handler BEFORE it toggles anything: if that click turns out to
 * open a double-click, this is the state the activation restores.
 *
 * @param featureId - The row being clicked.
 */
export function rememberSelectionBeforeClick(featureId: string): void {
    beforeClick = {
        featureId,
        selectedIds: Array.from(tableState._selectedIds),
        anchorId: viewModel.anchorId(),
    };
}

function sameSelection(ids: string[]): boolean {
    const current = tableState._selectedIds;
    return ids.length === current.size && ids.every((id) => current.has(id));
}

/** Puts back what the first click of a double-click changed, if it changed anything. */
function restoreSelectionBeforeClick(featureId: string): void {
    const snapshot = beforeClick;
    beforeClick = null;
    if (!snapshot || snapshot.featureId !== featureId) return;

    if (!sameSelection(snapshot.selectedIds)) {
        if (snapshot.selectedIds.length > 0) {
            TableContract.setSelection(snapshot.selectedIds, false);
        } else {
            TableContract.clearSelection();
        }
        updateToolbarButtonsState();
    }
    viewModel.setAnchor(snapshot.anchorId);
}

/** The data row an event started in, or null — spacers, the box and the button yield null. */
function activatableRow(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) return null;
    if (target.closest(`.gl-table-panel__td--checkbox, .${ROW_OPENER_CLASS}`)) return null;
    return target.closest<HTMLElement>("tr[data-feature-id]");
}

/**
 * Opens the row's entity, the focus returning to `opener` when its surface closes.
 *
 * The row's feature travels with its id: the table names a feature by `id`, `fid`, `OBJECTID`…
 * or by its rank, while the layer knows it by `feature.id` or `properties.id` only — without
 * the feature, a province identified by its `fid` could not be opened.
 */
function openRowFeature(
    layerId: string | null,
    featureId: string,
    feature: viewModel.TableRow["feature"],
    opener: HTMLElement
): void {
    if (!layerId) return;
    const access = getMapAccess();
    if (!access) {
        warnCapabilityMissing("table", MAP_ACCESS_CAPABILITY);
        return;
    }
    access.openFeature(layerId, featureId, {
        returnFocusTo: opener,
        feature: {
            type: "Feature",
            geometry: feature.geometry ?? null,
            properties: feature.properties ?? null,
        },
    });
}

function emitRowActivated(featureId: string, opener: HTMLElement): void {
    const row = viewModel.rowById(featureId);
    if (!row) return;
    openRowFeature(tableState._currentLayerId, featureId, row.feature, opener);
    fireEvent("geoleaf:table:rowActivated", {
        layerId: tableState._currentLayerId,
        featureId,
        properties: { ...(row.feature.properties ?? {}) },
    });
}

/**
 * Wires row activation on a table body — double-click, Enter on a focused row, and the button.
 *
 * Call it once per rendered tbody. The teardowns land in the shared cleanup registry, so
 * they leave with every other listener of the render: before a re-render, and on destroy.
 *
 * @param tbody - The body whose rows can be activated.
 */
export function attachRowActivation(tbody: HTMLElement): void {
    const onDoubleClick = (e: Event) => {
        const tr = activatableRow(e.target);
        const featureId = tr?.getAttribute("data-feature-id");
        if (!featureId) return;
        restoreSelectionBeforeClick(featureId);
        if (tr) emitRowActivated(featureId, tr);
    };

    const onKeyDown = (e: Event) => {
        const key = e as KeyboardEvent;
        if (key.key !== "Enter" || key.repeat) return;
        // Only when the ROW holds the focus: Enter typed in the row's checkbox belongs to
        // the checkbox.
        const tr = activatableRow(key.target);
        if (!tr || tr !== key.target) return;
        const featureId = tr.getAttribute("data-feature-id");
        if (!featureId) return;
        // The entity's surface takes the focus during this keydown — the side panel on its close
        // button. Not consumed, the key's default action then pressed that button.
        key.preventDefault();
        emitRowActivated(featureId, tr);
    };

    const onClick = (e: Event) => {
        const target = e.target instanceof Element ? e.target : null;
        const button = target?.closest<HTMLElement>(`.${ROW_OPENER_CLASS}`);
        const featureId = button?.closest("tr")?.getAttribute("data-feature-id");
        // The second click of a double-click opens nothing more.
        if (!button || !featureId || (e instanceof UIEvent && e.detail > 1)) return;
        emitRowActivated(featureId, button);
    };

    _eventCleanups.push(
        _events.on(tbody, "click", onClick, false, "TableRenderer.rowOpen"),
        _events.on(tbody, "dblclick", onDoubleClick, false, "TableRenderer.rowActivate"),
        _events.on(tbody, "keydown", onKeyDown, false, "TableRenderer.rowActivateKey")
    );
}
