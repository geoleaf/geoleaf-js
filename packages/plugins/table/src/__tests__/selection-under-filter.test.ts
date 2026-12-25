/**
 * @tests table-api, renderer — the selection while a filter takes rows off the table
 *
 * A filter keeps a part of the layer. The selection was made on the whole of it: it designates
 * the same entities, hidden or not, and the box over the rows speaks of the rows on screen.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Table } from "../table-api.js";
import { _g, getSelectedFeatures, tableState } from "../table-state.js";
import type { TableFeature } from "../types.js";

const downloaded = vi.hoisted(() =>
    vi.fn(async (_features: unknown[], ..._rest: unknown[]): Promise<void> => undefined)
);
vi.mock("../export.js", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    downloadFeatures: downloaded,
}));

/** What the filter keeps, or `null` when nothing filters the layer. */
let kept: TableFeature[] | null;
let all: TableFeature[];
const notify = vi.fn();

const feature = (name: string, id?: number): TableFeature =>
    ({
        type: "Feature",
        properties: { name, ...(id !== undefined && { id }) },
        geometry: { type: "Point", coordinates: [id ?? 1, 2] },
    }) as TableFeature;

/** The table opened on a layer of these features. */
function open(features: TableFeature[]): void {
    all = features;
    kept = null;
    document.body.innerHTML =
        '<div id="t"><div class="gl-table-panel__wrapper"><table class="gl-table-panel__table"></table></div></div>';
    const layer = {
        id: "L",
        label: "L",
        features,
        config: { table: { enabled: true, columns: [{ field: "name" }] } },
    };
    Object.assign(_g.GeoLeaf, {
        notify,
        GeoJSON: {
            getLayerData: () => layer,
            getLayerById: () => layer,
            getAllLayers: () => [layer],
        },
        Layers: { getVisibleSubset: () => kept, isVisible: () => true },
    });
    tableState._container = document.querySelector<HTMLElement>("#t");
    tableState._isVisible = true;
    Table.setLayer("L");
}

/** Applies a filter that keeps these positions of the layer; `null` lifts it. */
function filter(positions: number[] | null): void {
    kept = positions && all.filter((_, i) => positions.includes(i));
    Table.refresh();
}

const names = (features: readonly unknown[]): unknown[] =>
    (features as TableFeature[]).map((f) => f.properties?.["name"]);
const selected = (): unknown[] => names(getSelectedFeatures());
const highlighted = (): (string | undefined)[] =>
    [...document.querySelectorAll("tr.gl-is-selected td:last-child")].map(
        (td) => td.textContent ?? undefined
    );
const idOfRow = (position: number): string =>
    document.querySelectorAll("tr[data-feature-id]")[position]?.getAttribute("data-feature-id") ??
    "";
const box = (): { checked: boolean; indeterminate: boolean } => {
    const all = document.querySelector<HTMLInputElement>(".gl-table-panel__checkbox-all");
    return { checked: all?.checked ?? false, indeterminate: all?.indeterminate ?? false };
};
/** Uses the header box, as a click does. */
function toggleAll(checked: boolean): void {
    const all = document.querySelector<HTMLInputElement>(".gl-table-panel__checkbox-all");
    if (!all) throw new Error("no header box");
    all.checked = checked;
    all.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(() => {
    notify.mockClear();
    downloaded.mockClear();
});

describe("a layer whose features carry no identifier", () => {
    beforeEach(() => open(["A", "B", "C", "D"].map((name) => feature(name))));

    it("🛑 the selection keeps its entity under a filter, and once it is lifted", () => {
        Table.setSelection([idOfRow(1)]);
        expect(selected()).toEqual(["B"]);
        filter([2, 3]);
        expect(selected()).toEqual(["B"]);
        expect(highlighted()).toEqual([]);
        filter(null);
        expect(selected()).toEqual(["B"]);
        expect(highlighted()).toEqual(["B"]);
    });

    it("🛑 an entity selected under a filter is the same one once it is lifted", () => {
        filter([2, 3]);
        Table.setSelection([idOfRow(1)]);
        expect(selected()).toEqual(["D"]);
        filter(null);
        expect(highlighted()).toEqual(["D"]);
    });

    it("a sort moves the rows, not the identities", () => {
        filter([1, 2, 3]);
        Table.setSelection([idOfRow(0)]);
        Table.sortByField("name");
        Table.sortByField("name");
        expect(highlighted()).toEqual(["B"]);
    });
});

describe("selected entities a filter took off the table", () => {
    beforeEach(() => open(["A", "B", "C", "D", "E"].map((name, i) => feature(name, i + 1))));

    it("🛑 the header box speaks of the rows on screen only", () => {
        Table.setSelection(["1", "2", "3"]);
        filter([3, 4]);
        Table.setSelection(["1", "2", "3"]);
        expect(box()).toEqual({ checked: false, indeterminate: false });
        Table.setSelection(["4"], true);
        expect(box()).toEqual({ checked: false, indeterminate: true });
        Table.setSelection(["5"], true);
        expect(box()).toEqual({ checked: true, indeterminate: false });
        // The header is built again by a refresh: its box still says the same.
        Table.refresh();
        expect(box()).toEqual({ checked: true, indeterminate: false });
    });

    it("🛑 they stay selected whatever the header box does", () => {
        Table.setSelection(["1", "2"]);
        filter([3, 4]);
        toggleAll(true);
        expect(selected()).toEqual(["A", "B", "D", "E"]);
        toggleAll(false);
        expect(selected()).toEqual(["A", "B"]);
        filter(null);
        toggleAll(true);
        toggleAll(false);
        expect(selected()).toEqual([]);
    });

    it("🛑 the export and the zoom cover the whole selection", () => {
        const fitBounds = vi.fn();
        tableState._map = { fitBounds } as never;
        Table.setSelection(["1", "5"]);
        filter([3, 4]);
        Table.exportSelection("csv");
        expect(names(downloaded.mock.calls[0]?.[0] ?? [])).toEqual(["A", "E"]);
        Table.zoomToSelection();
        expect(fitBounds.mock.calls[0]?.[0]).toMatchObject({ west: 1, east: 5 });
        expect(notify).not.toHaveBeenCalled();
        tableState._map = null;
    });

    it.each([
        ["nothing is selected", [] as string[]],
        ["the selected entity left the layer", ["99"]],
    ])("🛑 an export with nothing in it says so on screen: %s", (_why, ids) => {
        Table.setSelection(ids);
        Table.exportSelection("csv");
        expect(downloaded).not.toHaveBeenCalled();
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith(expect.any(String), "warning");
    });
});
