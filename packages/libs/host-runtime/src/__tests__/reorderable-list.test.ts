// @vitest-environment happy-dom
//
// ⚠️ Mandatory here: this package defaults to the `node` environment.

/**
 * Guard — the ordering half of a reorderable list: buttons before drag, the focus that follows
 * the moved row, the place said through the shared polite region, rows moved in place.
 *
 * The isochrone zone list, where this was extracted from, keeps its own suite unchanged
 * (`isochrone/src/__tests__/layer-list.test.ts`): that it stays green is the proof the
 * extraction changed no behaviour. This suite holds the brick on its own, for its next owners.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createReorderableList } from "../ui/reorderable-list.js";
import type { ReorderableList, ReorderableRow } from "../ui/reorderable-list.js";

let ol: HTMLOListElement;
let order: string[];
let reorder: ReorderableList;
const rows = new Map<string, ReorderableRow & { handle: HTMLElement }>();
const move = vi.fn((id: string, to: number) => {
    order.splice(order.indexOf(id), 1);
    order.splice(to, 0, id);
    reorder.arrange(order);
});

function build(id: string) {
    const item = document.createElement("li");
    item.dataset["id"] = id;
    const handle = document.createElement("span");
    const up = document.createElement("button");
    const down = document.createElement("button");
    item.append(handle, up, down);
    ol.appendChild(item);
    return { item, handle, up, down };
}

const ids = () => Array.from(ol.children).map((li) => (li as HTMLElement).dataset["id"]);

beforeEach(() => {
    vi.useFakeTimers();
    ol = document.createElement("ol");
    document.body.appendChild(ol);
    order = ["a", "b", "c"];
    rows.clear();
    move.mockClear();
    reorder = createReorderableList({
        list: ol,
        move,
        movedMessage: (id, rank, count) => `${id}: ${rank}/${count}`,
    });
    for (const id of order) {
        const row = build(id);
        rows.set(id, row);
        reorder.wire(id, row);
    }
    reorder.arrange(order);
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
});

describe("createReorderableList", () => {
    it("disables up on the first row and down on the last", () => {
        expect(rows.get("a")!.up.disabled).toBe(true);
        expect(rows.get("a")!.down.disabled).toBe(false);
        expect(rows.get("c")!.down.disabled).toBe(true);
    });

    it("moves by the buttons, keeps the focus on the row, and says the new place", () => {
        const down = rows.get("a")!.down;
        down.focus();
        down.click();
        expect(move).toHaveBeenCalledWith("a", 1);
        expect(ids()).toEqual(["b", "a", "c"]);
        expect(document.activeElement).toBe(down);
        vi.advanceTimersByTime(50);
        expect(document.getElementById("gl-live-polite")!.textContent).toBe("a: 2/3");
    });

    it("hands the focus to the other button when the row reaches an end", () => {
        rows.get("b")!.down.click();
        expect(ids()).toEqual(["a", "c", "b"]);
        expect(document.activeElement).toBe(rows.get("b")!.up);
    });

    it("moves a row by a drop, and makes its handle draggable", () => {
        expect(rows.get("c")!.handle.draggable).toBe(true);
        rows.get("c")!.handle.dispatchEvent(new Event("dragstart"));
        const over = new Event("dragover", { cancelable: true });
        rows.get("a")!.item.dispatchEvent(over);
        expect(over.defaultPrevented).toBe(true);
        rows.get("a")!.item.dispatchEvent(new Event("drop", { cancelable: true }));
        expect(ids()).toEqual(["c", "a", "b"]);
    });

    it("moves only the rows out of place — a row in place keeps its node, and its focus", () => {
        const b = rows.get("b")!;
        b.up.focus();
        const spy = vi.spyOn(ol, "insertBefore");
        reorder.arrange(["a", "b", "c"]);
        expect(spy).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(b.up);
    });

    it("forgets a row the owner removed", () => {
        rows.get("b")!.item.remove();
        order = ["a", "c"];
        reorder.arrange(order);
        expect(rows.get("c")!.up.disabled).toBe(false);
        rows.get("b")!.down.click();
        expect(move).not.toHaveBeenCalled();
    });
});
