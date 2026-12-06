/*!
 * @geoleaf/host-runtime — A list the keyboard can reorder
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The ordering half of a reorderable list: the up and down buttons, the drag, the focus that
 * follows the moved row, and the sentence that says where it went. What a row SHOWS stays with
 * its owner — a zone's colour, a waypoint's address, a photo.
 *
 * Extracted from the isochrone zone list, where the rule was written first and right:
 *
 * 1. **The buttons come first, the drag second.** Up and down serve the keyboard, the finger and
 *    the screen reader; dragging is a comfort for the mouse, and asks for the same move. At the
 *    ends the button is disabled, and the focus never stays on it (rule 2).
 * 2. **The focus follows the moved row.** After a move it goes back to the same button of that
 *    row — to its other one when the row reached an end — and the new place is said.
 * 3. **The rows are moved in place, never rebuilt.** A node taken out of the page loses the
 *    focus: {@link ReorderableList.arrange} only moves the rows that are out of place.
 *
 * The owner keeps the order: {@link ReorderableListOptions.move} asks it to move an item, and it
 * answers by calling {@link ReorderableList.arrange} with the new order — synchronously, so that
 * the focus and the sentence follow the row where it now is.
 */

import { announce } from "./announce.js";

/** The parts of a row the list orders by. */
export interface ReorderableRow {
    /** The row's element, a child of the list. */
    readonly item: HTMLElement;
    /** Moves the row one place up. */
    readonly up: HTMLButtonElement;
    /** Moves the row one place down. */
    readonly down: HTMLButtonElement;
    /** What the mouse drags, if the row can be dragged. Mark it `aria-hidden`: the buttons say it. */
    readonly handle?: HTMLElement;
}

/** Options of {@link createReorderableList}. */
export interface ReorderableListOptions {
    /** The element the rows are children of. */
    readonly list: HTMLElement;
    /**
     * Asks the owner to move an item to `toIndex`. The owner answers by calling
     * {@link ReorderableList.arrange} with the new order, before returning.
     */
    move(id: string, toIndex: number): void;
    /**
     * The sentence said after a keyboard move — the row, and its new place.
     *
     * @param id - The moved item.
     * @param rank - Its new place, from 1.
     * @param count - The number of rows.
     */
    movedMessage(id: string, rank: number, count: number): string;
}

/** A live reorderable list. */
export interface ReorderableList {
    /** Wires a row built by the owner: its buttons and its drag. Call it once per row. */
    wire(id: string, row: ReorderableRow): void;
    /**
     * Puts the rows in `ids` order, moving only those out of place, and disables up on the first
     * and down on the last. A row no longer in `ids` is forgotten — removing its element is the
     * owner's job.
     */
    arrange(ids: readonly string[]): void;
}

/**
 * Builds the ordering half of a reorderable list.
 *
 * @param options - The list element, how to ask for a move, and what to say after one.
 * @returns The list, to which each row is wired once, and arranged after every change.
 * @example
 * const reorder = createReorderableList({
 *     list: ol,
 *     move: (id, to) => store.move(id, to),
 *     movedMessage: (id, rank, count) => `${names.get(id)}, ${rank} sur ${count}`,
 * });
 * reorder.wire("a", { item: li, up, down });
 * reorder.arrange(["a"]);
 */
export function createReorderableList(options: ReorderableListOptions): ReorderableList {
    const rows = new Map<string, ReorderableRow>();
    let order: string[] = [];
    let dragged: string | null = null;

    /** Moves a row, then puts the focus back on it and says where it went. */
    const moveBy = (id: string, step: -1 | 1): void => {
        const from = order.indexOf(id);
        if (from < 0) return;
        options.move(id, from + step);
        const row = rows.get(id);
        const to = order.indexOf(id);
        if (!row || to < 0) return;
        const preferred = step < 0 ? row.up : row.down;
        (preferred.disabled ? (step < 0 ? row.down : row.up) : preferred).focus();
        announce(options.movedMessage(id, to + 1, order.length), { key: `reorder:${id}` });
    };

    const wire = (id: string, row: ReorderableRow): void => {
        rows.set(id, row);
        row.up.addEventListener("click", () => moveBy(id, -1));
        row.down.addEventListener("click", () => moveBy(id, 1));
        const { handle, item } = row;
        if (!handle) return;
        handle.draggable = true;
        handle.addEventListener("dragstart", (e: DragEvent) => {
            dragged = id;
            e.dataTransfer?.setData("text/plain", id);
            if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        });
        handle.addEventListener("dragend", () => {
            dragged = null;
        });
        item.addEventListener("dragover", (e: DragEvent) => {
            if (dragged !== null) e.preventDefault();
        });
        item.addEventListener("drop", (e: DragEvent) => {
            e.preventDefault();
            const moving = dragged;
            dragged = null;
            const to = order.indexOf(id);
            if (moving !== null && moving !== id && to >= 0) options.move(moving, to);
        });
    };

    const arrange = (ids: readonly string[]): void => {
        order = [...ids];
        for (const id of [...rows.keys()]) if (!order.includes(id)) rows.delete(id);
        const { list } = options;
        order.forEach((id, i) => {
            const row = rows.get(id);
            if (!row) return;
            row.up.disabled = i === 0;
            row.down.disabled = i === order.length - 1;
            // Moved only when out of place: a node taken out of the page loses the focus.
            if (list.children[i] !== row.item)
                list.insertBefore(row.item, list.children[i] ?? null);
        });
    };

    return { wire, arrange };
}
