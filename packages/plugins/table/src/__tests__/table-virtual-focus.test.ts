/**
 * The virtual body rebuilds its window of rows on every scroll. A keyboard user tabbing down the
 * rows scrolls it: before this guard, the rebuild destroyed the focused row and the focus fell to
 * `body` about every ten rows, then started again at the first — rows past the tenth could not be
 * reached with Tab.
 */
import { describe, it, expect, afterEach } from "vitest";
import { createTableBodyVirtual, updateVirtualRows } from "../table-renderer-virtual-scroll.js";
import type { TableRow } from "../view-model.js";

const rows = Array.from({ length: 300 }, (_, i) => ({ id: `f${i}` })) as unknown as TableRow[];

/** A row the way the renderer makes one: focusable, with a selection checkbox. */
const createRow = (row: TableRow): HTMLElement => {
    const tr = document.createElement("tr");
    tr.setAttribute("data-feature-id", (row as unknown as { id: string }).id);
    tr.tabIndex = 0;
    const td = document.createElement("td");
    const box = document.createElement("input");
    box.type = "checkbox";
    td.appendChild(box);
    tr.appendChild(td);
    return tr;
};

function mount(): HTMLElement {
    const table = document.createElement("table");
    const tbody = createTableBodyVirtual(rows, [], new Set(), createRow);
    table.appendChild(tbody);
    document.body.appendChild(table);
    return tbody;
}

const rowOf = (tbody: HTMLElement, id: string) =>
    [...tbody.querySelectorAll("tr[data-feature-id]")].find(
        (r) => r.getAttribute("data-feature-id") === id
    ) as HTMLElement;

afterEach(() => {
    document.body.innerHTML = "";
});

describe("virtual body — the focus survives a rebuild of the window", () => {
    it("a focused row is focused again once the window is rebuilt", () => {
        const tbody = mount();
        rowOf(tbody, "f12").focus();
        updateVirtualRows(tbody, rows, [], new Set(), 3 * 32, createRow);
        expect(document.activeElement).toBe(rowOf(tbody, "f12"));
    });

    it("a focused checkbox is focused again, in its own row", () => {
        const tbody = mount();
        (rowOf(tbody, "f9").querySelector("input") as HTMLElement).focus();
        updateVirtualRows(tbody, rows, [], new Set(), 2 * 32, createRow);
        expect(document.activeElement).toBe(rowOf(tbody, "f9").querySelector("input"));
    });

    it("a focus outside the body is left where it is", () => {
        const tbody = mount();
        const outside = document.createElement("button");
        document.body.appendChild(outside);
        outside.focus();
        updateVirtualRows(tbody, rows, [], new Set(), 5 * 32, createRow);
        expect(document.activeElement).toBe(outside);
    });
});

describe("virtual body — the spacers stand for the rows as they are drawn", () => {
    /** jsdom computes no geometry: every row is drawn `height` px tall. */
    function drawnRow(height: number) {
        return (row: TableRow): HTMLElement => {
            const tr = createRow(row);
            tr.getBoundingClientRect = () => new DOMRect(0, 0, 300, height);
            return tr;
        };
    }
    const spacer = (tbody: HTMLElement) =>
        tbody.querySelector<HTMLElement>(".gl-table-panel__spacer td")?.style.height;

    it("rows taller than the nominal height: as many pixels above as the rows left out took", () => {
        const draw = drawnRow(40);
        const tbody = createTableBodyVirtual(rows, [], new Set(), draw);
        document.body.appendChild(tbody);
        // Scrolled to row 30, twenty rows are kept above it: ten are left out.
        updateVirtualRows(tbody, rows, [], new Set(), 30 * 40, draw);
        expect(spacer(tbody)).toBe("400px");
        expect(tbody.querySelector("tr[data-feature-id]")?.getAttribute("data-feature-id")).toBe(
            "f10"
        );
        expect(tbody.style.height).toBe("12000px");
    });

    it("the height is read once: a window of taller rows moves nothing that is above it", () => {
        const tbody = createTableBodyVirtual(rows, [], new Set(), drawnRow(40));
        document.body.appendChild(tbody);
        updateVirtualRows(tbody, rows, [], new Set(), 30 * 40, drawnRow(56));
        updateVirtualRows(tbody, rows, [], new Set(), 30 * 40, drawnRow(56));
        expect(spacer(tbody)).toBe("400px");
    });
});
