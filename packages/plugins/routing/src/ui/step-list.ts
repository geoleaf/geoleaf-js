/*!
 * @geoleaf-plugins/routing — Step list rendering
 *
 * Builds the list of waypoints a user reorders, removes from, and reads distances off. The rows
 * outlive a redraw: a row is the same element before and after a move, so the focus stays on the
 * button pressed, and the move is said — the shared reorderable list of `host-runtime` does both.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { createReorderableList } from "@geoleaf/host-runtime";
import type { Waypoint, RouteResult } from "../model.js";
import { roleAt } from "../composition.js";
import { legSummaries } from "../legs.js";
import { makeButton } from "./make-button.js";

/**
 * ## Why reordering has BUTTONS and not only a drag
 *
 * A list that can only be reordered by dragging cannot be reordered by anyone using a keyboard,
 * a switch, or a screen reader. This repository runs axe scans in its end-to-end suite, and it
 * would fail them — rightly. The two move buttons are the primary mechanism; the pointer drag is
 * added on top for people who prefer it.
 *
 * ## Why the rows are kept, and the number and the role read from the position

 * Rebuilding the list on every change dropped the focus to the page after « move up »: the
 * button pressed was gone. A row is therefore matched to its stop by IDENTITY across redraws
 * (the same `Waypoint` object), and only moved — never rebuilt.
 *
 *
 * Same reason as in `composition.ts`, and this is the place it would show: a stored number
 * survives a reorder and the list renders "1, 2, 2, 4" with nothing to explain it.
 */

/** The strings the list renders, resolved in the interface language by the caller. */
export interface StepListLabels {
    /** The list's accessible name. */
    readonly list: string;
    readonly origin: string;
    readonly via: string;
    readonly destination: string;
    /** The move and remove buttons' names, each naming its stop. */
    moveUp(name: string): string;
    moveDown(name: string): string;
    remove(name: string): string;
    /** Said after a keyboard move: the stop, its new place from 1, and the number of stops. */
    moved(name: string, rank: number, count: number): string;
    readonly empty: string;
    /** Stands for the start, while only the arrival is known. */
    readonly missing: string;
    /** Formats a leg, e.g. `"12,3 km · 18 min"`. A `straight` one has no time to tell. */
    leg(distanceMetres: number, durationSeconds: number, straight: boolean): string;
}

/** What the list calls back into. */
interface StepListHandlers {
    /** Asked to move a step. The owner answers by calling {@link StepList.render}. */
    onMove(from: number, to: number): void;
    /** Asked to remove a step. The owner answers by calling {@link StepList.render}. */
    onRemove(index: number): void;
}

/** A live step list. */
export interface StepList {
    /** The list element, to attach once. */
    readonly element: HTMLElement;
    /**
     * Shows `waypoints`, keeping the row of every stop still there.
     *
     * @param waypoints The itinerary, in travel order.
     * @param route The computed route, when there is one — carries the per-leg distances.
     * @param isOriginMissing The one stop there is, is the arrival: a row before it says that the
     *   start is still to be given.
     */
    render(
        waypoints: readonly Waypoint[],
        route: RouteResult | null,
        isOriginMissing?: boolean
    ): void;
}

/** One stop's row, kept across redraws. */
interface Row {
    readonly id: string;
    readonly wp: Waypoint;
    readonly item: HTMLLIElement;
    readonly role: HTMLElement;
    readonly leg: HTMLElement;
    readonly up: HTMLButtonElement;
    readonly down: HTMLButtonElement;
    readonly remove: HTMLButtonElement;
}

/**
 * Creates the step list.
 *
 * @param labels The strings.
 * @param handlers What a move or a removal asks of the owner.
 * @returns The list, empty until its first {@link StepList.render}.
 */
export function createStepList(labels: StepListLabels, handlers: StepListHandlers): StepList {
    const list = document.createElement("ol");
    list.className = "gl-routing-steps";
    // ⚠️ `role="list"` on an element that already IS one, and it is not redundant here: the
    // stylesheet sets `list-style: none` on this list, and WebKit drops list semantics from a
    // list whose computed `list-style-type` is `none` — the one case where restating the native
    // role is the accepted remedy rather than noise. Without it the rows stop being announced
    // as "1 of 3". ⚠️ What is DRAWN is a CSS counter, not the `<ol>` marker.
    list.setAttribute("role", "list");
    list.setAttribute("aria-label", labels.list);
    // Focusable by script only: where the focus goes when the last stop is removed.
    list.tabIndex = -1;

    let rows: Row[] = [];
    let seq = 0;
    const empty = document.createElement("li");
    empty.className = "gl-routing-steps__empty";
    empty.textContent = labels.empty;

    const missing = missingOriginRow(labels);

    const indexOf = (id: string): number => rows.findIndex((r) => r.id === id);
    const reorder = createReorderableList({
        list,
        move: (id, toIndex) => handlers.onMove(indexOf(id), toIndex),
        movedMessage: (id, rank, count) => labels.moved(nameOf(rows[indexOf(id)]?.wp), rank, count),
    });

    const build = (wp: Waypoint): Row => {
        const id = `s${++seq}`;
        const item = document.createElement("li");
        const role = span("gl-routing-steps__role");
        const name = span("gl-routing-steps__name");
        // `textContent`, never `innerHTML`: the name comes from a feature property, which comes
        // from a profile, which comes from data nobody in this package controls.
        name.textContent = nameOf(wp);
        const leg = span("gl-routing-steps__leg");
        // The three controls in ONE cluster, and that is a layout decision the stylesheet
        // cannot take back: a row whose name wraps over two or three lines must keep its
        // buttons beside the whole row, not interleaved with the lines of it.
        const controls = span("gl-routing-steps__controls");
        const up = glyphButton("gl-routing-steps__move", "\u2191", labels.moveUp(nameOf(wp)));
        const down = glyphButton("gl-routing-steps__move", "\u2193", labels.moveDown(nameOf(wp)));
        const remove = glyphButton("gl-routing-steps__remove", "\u00d7", labels.remove(nameOf(wp)));
        remove.addEventListener("click", () => removeRow(id));
        controls.append(up, down, remove);
        item.append(role, name, controls);
        reorder.wire(id, { item, up, down, handle: item });
        return { id, wp, item, role, leg, up, down, remove };
    };

    /** Removes a stop, the focus going to the row now in its place — or to the list. */
    const removeRow = (id: string): void => {
        const at = indexOf(id);
        if (at < 0) return;
        handlers.onRemove(at);
        const next = rows[Math.min(at, rows.length - 1)];
        (next ? next.remove : list).focus();
    };

    const render: StepList["render"] = (waypoints, route, isOriginMissing = false) => {
        // Each stop takes back the first unused row of the same object — a stop listed twice has
        // two rows, matched in order.
        const unused = [...rows];
        rows = waypoints.map((wp) => {
            const at = unused.findIndex((r) => r.wp === wp);
            return at >= 0 ? (unused.splice(at, 1)[0] as Row) : build(wp);
        });
        for (const gone of unused) gone.item.remove();
        reorder.arrange(rows.map((r) => r.id));

        if (rows.length === 0) list.append(empty);
        else empty.remove();
        if (isOriginMissing) list.prepend(missing);
        else missing.remove();
        const before = isOriginMissing ? 1 : 0;

        const legs = route ? legSummaries(route) : [];
        rows.forEach((row, i) => {
            const role = roleAt(i + before, rows.length + before);
            row.item.className = `gl-routing-steps__item gl-routing-steps__item--${role}`;
            row.role.textContent = labels[role];
            // The leg ARRIVING at this step — so the figure sits beside the point it
            // describes, which is what "distance since the previous point" means to a reader.
            // Absent, not empty, where nothing arrives: the origin, or no route yet.
            const arriving = legs[i - 1];
            if (!arriving) {
                row.leg.remove();
                return;
            }
            row.leg.textContent = labels.leg(
                arriving.distance,
                arriving.duration,
                arriving.straight
            );
            if (!row.leg.isConnected) row.item.insertBefore(row.leg, row.item.lastElementChild);
        });
    };

    return { element: list, render };
}

/** The row of a start still to be given. */
function missingOriginRow(labels: StepListLabels): HTMLLIElement {
    const item = document.createElement("li");
    item.className = "gl-routing-steps__item gl-routing-steps__item--missing";
    const role = span("gl-routing-steps__role");
    role.textContent = labels.origin;
    const name = span("gl-routing-steps__name");
    name.textContent = labels.missing;
    item.append(role, name);
    return item;
}

/** A stop's name, or its coordinates when it has none. */
function nameOf(wp: Waypoint | undefined): string {
    return wp ? (wp.name ?? formatCoordinates(wp)) : "";
}

/** An empty span of a class. */
function span(className: string): HTMLElement {
    const el = document.createElement("span");
    el.className = className;
    return el;
}

/**
 * A button that draws a glyph and is named by a sentence.
 *
 * 🛑 The sentence is the ACCESSIBLE NAME and the glyph is the drawing — two different jobs, and
 * writing the sentence into both was a bug: three sentences on every row of a 320 px column
 * pushed the stop's own name out of view.
 *
 * ⚠️ A move button at an end is `disabled` (by the reorderable list), never hidden: a button that
 * disappears makes the control count change per row, and a keyboard user loses their place.
 *
 * @param className Its class.
 * @param glyph What is drawn.
 * @param label Its accessible name.
 * @returns The button.
 */
function glyphButton(className: string, glyph: string, label: string): HTMLButtonElement {
    const b = makeButton(className, glyph);
    b.setAttribute("aria-label", label);
    return b;
}

/**
 * A waypoint with no name, told by its coordinates.
 *
 * ⚠️ Four decimals — about 11 m. Showing the full precision would put fifteen digits in a list
 * row, and showing fewer would make two nearby stops read as the same place.
 *
 * @param wp The waypoint.
 * @returns The text.
 */
function formatCoordinates(wp: Waypoint): string {
    return `${wp.coordinates[1].toFixed(4)}, ${wp.coordinates[0].toFixed(4)}`;
}
