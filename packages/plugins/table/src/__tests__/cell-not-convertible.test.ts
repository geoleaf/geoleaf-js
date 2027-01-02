/**
 * A cell whose value is `{"toString": 1, "valueOf": 1}` — ordinary JSON that cannot be turned into
 * text — emptied the whole table: one row threw, and the layer showed none.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCSV, buildKML } from "../export.js";
import { resolveFeatureId } from "../feature-id.js";
import { formatValue } from "../format-value.js";
import { buildExcelBuffer } from "../lazy/export-excel.js";
import { TablePanel } from "../panel.js";
import { sortInPlace } from "../sort.js";
import { Table } from "../table-api.js";
import { _g, tableState } from "../table-state.js";

const HOSTILE: unknown = JSON.parse('{"toString":1,"valueOf":1}');
const TEXT = '{"toString":1,"valueOf":1}';

function mount(values: unknown[]): HTMLElement {
    const features = values.map((ref, i) => ({
        type: "Feature",
        id: `f${i}`,
        properties: { id: `f${i}`, ref },
    }));
    const columns = [{ field: "properties.ref", label: "Ref" }];
    _g.GeoLeaf = {
        GeoJSON: {
            getLayerData: vi.fn(() => ({ features })),
            getLayerById: vi.fn(() => ({ config: { table: { columns } } })),
            getAllLayers: vi.fn(() => []),
        },
        Layers: { isVisible: vi.fn(() => true) },
        I18n: { getLabel: (key: string) => key },
    } as never;
    tableState._config = { maxRowsPerLayer: 1000, resizable: false } as never;
    tableState._currentLayerId = "ly";
    const container = TablePanel.create({} as never, tableState._config as never);
    tableState._container = container;
    Table.refresh();
    return container;
}

afterEach(() => document.body.replaceChildren());

describe("a value that cannot be converted", () => {
    it("is one cell of its table, and the other rows stay", () => {
        const cells = [...mount(["a", HOSTILE, "b"]).querySelectorAll("tr[data-feature-id]")].map(
            (row) => row.querySelector("td:last-child")?.textContent
        );
        expect(cells).toHaveLength(3);
        expect(cells[1]).toContain("toString");
    });

    it.each([undefined, "string", "number", "date"])("is written in a %s column", (type) => {
        expect(formatValue(HOSTILE, type)).toBe(TEXT);
        expect(formatValue(["a", "b"], undefined)).toBe("a,b");
    });

    it("has a place in a sort, and can be an identifier", () => {
        const rows = [{ v: HOSTILE }, { v: "b" }, { v: "a" }];
        sortInPlace(rows, { field: "v", direction: "asc" }, (row) => (row as { v: unknown }).v);
        expect(rows.map((row) => row.v)).toHaveLength(3);
        expect(resolveFeatureId({ id: HOSTILE as string }, 0)).toBe(TEXT);
    });

    it("is exported in every format", () => {
        const features = [{ properties: { a: HOSTILE } }];
        expect(buildCSV(features)).toContain("toString");
        expect(buildKML(features)).toContain(TEXT);
        expect(buildExcelBuffer(features).length).toBeGreaterThan(0);
    });
});
