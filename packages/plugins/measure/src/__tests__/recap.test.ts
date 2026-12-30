/** The value and the vertices of the measure: the table, and what drives it. */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
    currentValue,
    forgetValue,
    initRecap,
    currentTable,
    onRecapChange,
    renderRecap,
    clearRecap,
    renderRecapFromSession,
    destroyRecap,
} from "../recap.js";
import { getMeasureConfig } from "../config.js";
import { initLayers } from "../draw-layers.js";
import {
    initEngine,
    startSession,
    addVertex,
    closeAsPolygon,
    finishSession,
    cancelSession,
    clearEngineCollection,
} from "../measure-engine.js";
import { installMockGeoLeaf, uninstallMockGeoLeaf, makeMockMaplibreMap } from "./setup.js";

/** Whether the table is offered to the options of the tool. */
const isListed = (): boolean => currentTable() !== null;

/** Shows the table in the page once there is one, and leaves it there. */
function follow(): void {
    onRecapChange(() => {
        const table = currentTable();
        if (table) document.body.append(table);
    });
}

describe("recap", () => {
    let container: HTMLElement;

    beforeEach(() => {
        installMockGeoLeaf();
        container = document.body;
        initRecap();
        follow();
    });

    afterEach(() => {
        onRecapChange(null);
        destroyRecap();
        uninstallMockGeoLeaf();
    });

    // -------------------------------------------------------------------------
    // initRecap
    // -------------------------------------------------------------------------

    it("offers no table before the first vertex", () => {
        expect(isListed()).toBe(false);
    });

    it("creates a table with thead", () => {
        renderRecap([], { perimeterStr: "0 m" });
        expect(container.querySelector(".gl-measure-recap__table thead")).not.toBeNull();
    });

    it("names the table by its caption, for a screen reader", () => {
        renderRecap([], { perimeterStr: "0 m" });
        const caption = container.querySelector(".gl-measure-recap__table > caption");
        expect(caption?.textContent).toBe("measure.recap.caption");
    });

    // -------------------------------------------------------------------------
    // renderRecap
    // -------------------------------------------------------------------------

    it("renderRecap shows the table", () => {
        renderRecap([{ index: 1, coordStr: "2.35, 48.85", lengthStr: "100 m" }], {
            perimeterStr: "100 m",
        });
        expect(isListed()).toBe(true);
    });

    it("renderRecap creates one tbody row per RecapRow", () => {
        renderRecap(
            [
                { index: 1, coordStr: "2.35, 48.85", lengthStr: "86 m" },
                { index: 2, coordStr: "2.36, 48.86", lengthStr: "142 m" },
                { index: 3, coordStr: "2.37, 48.87", lengthStr: "53 m" },
            ],
            { perimeterStr: "281 m" }
        );
        const rows = container.querySelectorAll(".gl-measure-recap__table tbody tr");
        expect(rows.length).toBe(3);
    });

    it("renderRecap sets correct cell text values", () => {
        renderRecap([{ index: 1, coordStr: "2.35, 48.85", lengthStr: "86 m" }], {
            perimeterStr: "86 m",
        });
        const cells = container.querySelectorAll(
            ".gl-measure-recap__table tbody tr:first-child td"
        );
        expect(cells[0]?.textContent).toBe("1");
        expect(cells[1]?.textContent).toBe("2.35, 48.85");
        expect(cells[2]?.textContent).toBe("86 m");
    });

    it("renderRecap shows perimeter in tfoot", () => {
        renderRecap([{ index: 1, coordStr: "2.35, 48.85", lengthStr: "86 m" }], {
            perimeterStr: "86 m",
        });
        const tfoot = container.querySelector(".gl-measure-recap__table tfoot");
        expect(tfoot!.textContent).toContain("86 m");
    });

    it("renderRecap includes area string in tfoot when provided", () => {
        renderRecap([{ index: 1, coordStr: "2.35, 48.85", lengthStr: "86 m" }], {
            perimeterStr: "268 m",
            areaStr: "0.42 ha",
        });
        const tfoot = container.querySelector(".gl-measure-recap__table tfoot");
        expect(tfoot!.textContent).toContain("268 m");
        expect(tfoot!.textContent).toContain("0.42 ha");
    });

    it("calling renderRecap twice replaces previous rows", () => {
        renderRecap([{ index: 1, coordStr: "A", lengthStr: "10 m" }], { perimeterStr: "10 m" });
        renderRecap(
            [
                { index: 1, coordStr: "B", lengthStr: "20 m" },
                { index: 2, coordStr: "C", lengthStr: "30 m" },
            ],
            { perimeterStr: "50 m" }
        );
        const rows = container.querySelectorAll(".gl-measure-recap__table tbody tr");
        expect(rows.length).toBe(2);
        expect(rows[0]?.querySelector("td")!.textContent).toBe("1");
    });

    // -------------------------------------------------------------------------
    // clearRecap
    // -------------------------------------------------------------------------

    it("clearRecap hides the table", () => {
        renderRecap([{ index: 1, coordStr: "2.35, 48.85", lengthStr: "100 m" }], {
            perimeterStr: "100 m",
        });
        clearRecap();
        expect(isListed()).toBe(false);
    });

    it("clearRecap empties tbody rows", () => {
        renderRecap([{ index: 1, coordStr: "2.35, 48.85", lengthStr: "100 m" }], {
            perimeterStr: "100 m",
        });
        clearRecap();
        const rows = container.querySelectorAll(".gl-measure-recap__table tbody tr");
        expect(rows.length).toBe(0);
    });

    // -------------------------------------------------------------------------
    // XSS safety
    // -------------------------------------------------------------------------

    it("does not interpret HTML in coordStr (XSS safety)", () => {
        const xss = '<img src=x onerror="window.__xss=1">';
        renderRecap([{ index: 1, coordStr: xss, lengthStr: "10 m" }], { perimeterStr: "10 m" });
        const cell = container.querySelector<HTMLElement>(
            ".gl-measure-recap__table tbody td:nth-child(2)"
        )!;
        // textContent should contain the literal string, no img element
        expect(cell.textContent).toBe(xss);
        expect(container.querySelector("img")).toBeNull();
        expect((globalThis as any).__xss).toBeUndefined();
    });

    // -------------------------------------------------------------------------
    // renderRecapFromSession
    // -------------------------------------------------------------------------

    const UNITS = { distance: "m", area: "m2" } as const;
    const DECIMALS = { distance: 0, area: 0 };

    // ~1 km apart on the equator-ish parallel of Paris, so the metre formatting is stable.
    const V1: [number, number] = [2.3, 48.85];
    const V2: [number, number] = [2.31, 48.85];
    const V3: [number, number] = [2.31, 48.86];

    function rowCells(): string[][] {
        return [...container.querySelectorAll(".gl-measure-recap__table tbody tr")].map((tr) =>
            [...tr.querySelectorAll("td")].map((td) => td.textContent ?? "")
        );
    }

    it("renders one row per vertex", () => {
        renderRecapFromSession([V1, V2, V3], false, UNITS, DECIMALS);
        expect(rowCells().length).toBe(3);
    });

    it("leaves the first vertex without a length — it has no incoming segment", () => {
        renderRecapFromSession([V1, V2, V3], false, UNITS, DECIMALS);
        const cells = rowCells();
        expect(cells[0]?.[2]).toBe("");
        expect(cells[1]?.[2]).not.toBe("");
        expect(cells[2]?.[2]).not.toBe("");
    });

    it("formats coordinates as 'lng ; lat' with 5 decimals", () => {
        renderRecapFromSession([V1], false, UNITS, DECIMALS);
        expect(rowCells()[0]?.[1]).toBe("2.30000 ; 48.85000");
    });

    it("shows the cumulative distance as the total for an open line", () => {
        renderRecapFromSession([V1, V2], false, UNITS, DECIMALS);
        const tfoot = container.querySelector(".gl-measure-recap__table tfoot")!;
        // The single segment length is also the total.
        expect(tfoot.textContent).toContain(rowCells()[1]?.[2]);
    });

    it("adds an area to the total for a closed ring", () => {
        renderRecapFromSession([V1, V2, V3], true, UNITS, DECIMALS);
        const tfoot = container.querySelector(".gl-measure-recap__table tfoot")!;
        expect(tfoot.textContent).toContain("m²");
    });

    it("does not add an area for an open line", () => {
        renderRecapFromSession([V1, V2, V3], false, UNITS, DECIMALS);
        const tfoot = container.querySelector(".gl-measure-recap__table tfoot")!;
        expect(tfoot.textContent).not.toContain("m²");
    });

    it("counts the closing edge in the perimeter without giving it a row", () => {
        renderRecapFromSession([V1, V2, V3], false, UNITS, DECIMALS);
        const open = container.querySelector(".gl-measure-recap__table tfoot")!.textContent;
        renderRecapFromSession([V1, V2, V3], true, UNITS, DECIMALS);
        const closed = container.querySelector(".gl-measure-recap__table tfoot")!.textContent;
        // Same three rows either way, but the ring's perimeter is longer.
        expect(rowCells().length).toBe(3);
        expect(closed).not.toBe(open);
    });

    it("a ring of fewer than 3 vertices is treated as an open line", () => {
        renderRecapFromSession([V1, V2], true, UNITS, DECIMALS);
        const tfoot = container.querySelector(".gl-measure-recap__table tfoot")!;
        expect(tfoot.textContent).not.toContain("m²");
    });

    it("hides the table when the session has no vertices", () => {
        renderRecapFromSession([V1, V2], false, UNITS, DECIMALS);
        renderRecapFromSession([], false, UNITS, DECIMALS);
        expect(isListed()).toBe(false);
        expect(rowCells().length).toBe(0);
    });

    it("🛑 the value follows the measure, and outlives its vertices", () => {
        const seen: string[] = [];
        onRecapChange(() => seen.push(currentValue()));
        renderRecapFromSession([V1, V2], false, UNITS, DECIMALS);
        const value = currentValue();
        expect(value).toContain("m");
        clearRecap();
        expect(currentValue()).toBe(value);
        forgetValue();
        expect(currentValue()).toBe("");
        expect([...new Set(seen)]).toEqual([value, ""]);
        onRecapChange(null);
    });

    // -------------------------------------------------------------------------
    // destroyRecap
    // -------------------------------------------------------------------------

    it("renderRecap after destroyRecap is a no-op rather than a throw", () => {
        destroyRecap();
        expect(() =>
            renderRecap([{ index: 1, coordStr: "A", lengthStr: "1 m" }], { perimeterStr: "1 m" })
        ).not.toThrow();
    });

    it("clearRecap after destroyRecap is a no-op rather than a throw", () => {
        destroyRecap();
        expect(() => clearRecap()).not.toThrow();
    });
});

// ---------------------------------------------------------------------------
// Engine → recap wiring
//
// These tests pin the calls, not the rendering, so a purge of the wiring fails loudly.
// ---------------------------------------------------------------------------

describe("measure-engine drives the recap table", () => {
    let container: HTMLElement;

    const A: [number, number] = [2.3, 48.85];
    const B: [number, number] = [2.31, 48.85];
    const C: [number, number] = [2.31, 48.86];

    function rows(): number {
        return container.querySelectorAll(".gl-measure-recap__table tbody tr").length;
    }

    beforeEach(() => {
        const nativeMap = makeMockMaplibreMap();
        installMockGeoLeaf({ nativeMap });
        initLayers(nativeMap);
        initEngine(getMeasureConfig());
        container = document.body;
        initRecap();
        follow();
    });

    afterEach(() => {
        clearEngineCollection();
        onRecapChange(null);
        destroyRecap();
        uninstallMockGeoLeaf();
    });

    it("addVertex adds a recap row and reveals the table", () => {
        startSession("line");
        addVertex(A);
        expect(rows()).toBe(1);
        expect(isListed()).toBe(true);
        addVertex(B);
        expect(rows()).toBe(2);
    });

    it("closeAsPolygon appends an area to the total", () => {
        startSession("polygon");
        addVertex(A);
        addVertex(B);
        addVertex(C);
        const openTotal = container.querySelector(".gl-measure-recap__table tfoot")!.textContent;
        closeAsPolygon();
        const closedTotal = container.querySelector(".gl-measure-recap__table tfoot")!.textContent;
        // The engine runs on the default "auto" units, so assert on the area—perimeter
        // join rather than a unit symbol.
        expect(openTotal).not.toContain(" — ");
        expect(closedTotal).toContain(" — ");
    });

    it("finishSession clears the table — it mirrors the ACTIVE measurement", () => {
        startSession("line");
        addVertex(A);
        addVertex(B);
        finishSession();
        expect(rows()).toBe(0);
        expect(isListed()).toBe(false);
    });

    it("cancelSession clears the table", () => {
        startSession("line");
        addVertex(A);
        addVertex(B);
        cancelSession();
        expect(rows()).toBe(0);
        expect(isListed()).toBe(false);
    });

    it("clearEngineCollection clears the table — the clearAll contract of the CDC", () => {
        startSession("line");
        addVertex(A);
        addVertex(B);
        clearEngineCollection();
        expect(rows()).toBe(0);
        expect(isListed()).toBe(false);
    });
});
