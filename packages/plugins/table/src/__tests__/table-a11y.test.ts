/**
 * The table as an alternative to the map — names, states and keyboard.
 *
 * Mounted through the production path (panel, model, renderer, virtual scroller are the REAL
 * modules), because each case is a chain the user walks: a header button that sorts and keeps
 * the focus, a row that opens its entity and gets the focus back, a menu that opens, moves and
 * closes on the keyboard.
 *
 * ⚠️ What this does NOT prove: the accessible NAME computed by a browser. happy-dom does not
 * compute it; the attributes read here are what a browser computes it from, and the names are
 * read in a real browser by `e2e/112-a11y-surfaces.spec.js` and the keyboard journeys spec.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@geoleaf/host-runtime", async (importActual) => ({
    ...(await importActual<typeof import("@geoleaf/host-runtime")>()),
    Log: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { Table } from "../table-api.js";
import { TablePanel } from "../panel.js";
import { TableRenderer } from "../renderer.js";
import { tableState, _g } from "../table-state.js";
import { VIRTUAL_THRESHOLD } from "../table-renderer-virtual-scroll.js";
import * as viewModel from "../view-model.js";

const COLUMNS = [
    { field: "properties.ref", label: "Ref" },
    { field: "properties.name", label: "Nom" },
];

const LABELS: Record<string, string> = {
    "aria.table.selectRow": "Sélectionner la ligne {row}",
    "aria.table.selectAll": "Sélectionner toutes les lignes",
    "aria.table.search": "Rechercher dans le tableau",
    "aria.table.openRow": "Ouvrir la fiche : {row}",
    "ui.table.card": "Fiche",
    "ui.shell.card": "Fiche",
};

let openFeature: ReturnType<typeof vi.fn>;

function mountLayer(count: number, withMapAccess = true): HTMLElement {
    const features = Array.from({ length: count }, (_, i) => ({
        type: "Feature",
        id: `f${i}`,
        properties: { ref: `PT-${String(i).padStart(4, "0")}`, name: `Site ${i}` },
    }));
    openFeature = vi.fn(() => true);
    _g.GeoLeaf = {
        GeoJSON: {
            getLayerData: vi.fn(() => ({ features })),
            getLayerById: vi.fn(() => ({
                label: "Parcelles",
                config: { table: { columns: COLUMNS, enableExportButton: true } },
            })),
            getAllLayers: vi.fn(() => []),
        },
        Layers: { isVisible: vi.fn(() => true) },
        I18n: { getLabel: (key: string) => LABELS[key] ?? key },
        ...(withMapAccess
            ? {
                  MapAccess: {
                      isEnabled: () => true,
                      openFeature,
                      pickPoint: vi.fn(),
                      startPointSession: vi.fn(),
                      pickExtent: vi.fn(),
                  },
              }
            : {}),
    } as never;

    tableState._config = {
        maxRowsPerLayer: 100000,
        resizable: false,
        enableExportButton: true,
        exportFormats: ["geojson", "csv"],
    };
    tableState._currentLayerId = "ly1";
    const container = TablePanel.create({} as never, tableState._config as never);
    document.body.appendChild(container);
    tableState._container = container;
    Table.refresh();
    return container;
}

function header(container: HTMLElement, field: string): HTMLElement {
    return container.querySelector(`th[data-field="${field}"]`) as HTMLElement;
}

function key(target: Element, k: string): void {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
}

beforeEach(() => {
    document.body.innerHTML = "";
    TablePanel._eventCleanups = [];
    tableState._selectedIds.clear();
    tableState._cachedData = [];
    tableState._featureIdMap.clear();
    tableState._sortState = { field: null, direction: null };
    tableState._map = { fire: vi.fn() } as never;
    viewModel.reset();
});

afterEach(() => {
    tableState._selectedIds.clear();
    TableRenderer.destroy();
    TablePanel.destroy();
    tableState._map = null as never;
    document.body.innerHTML = "";
});

describe("table — sorting from the header", () => {
    it("S1 — a sortable header holds a real button; only the sorted column carries aria-sort", () => {
        const container = mountLayer(3);
        const th = header(container, "properties.ref");
        const button = th.querySelector("button");
        expect(button?.getAttribute("type")).toBe("button");
        expect(button?.textContent).toContain("Ref");
        expect(th.hasAttribute("aria-sort")).toBe(false);
        expect(th.querySelector(".gl-table-panel__sort-icon")?.getAttribute("aria-hidden")).toBe(
            "true"
        );
    });

    it("S2 — pressing the button sorts, says the order, and keeps the focus on the new button", () => {
        const container = mountLayer(3);
        const button = header(container, "properties.name").querySelector("button")!;
        button.focus();
        button.click();
        const after = header(container, "properties.name");
        expect(after.getAttribute("aria-sort")).toBe("ascending");
        expect(document.activeElement).toBe(after.querySelector("button"));
        (document.activeElement as HTMLElement).click();
        expect(header(container, "properties.name").getAttribute("aria-sort")).toBe("descending");
        expect(header(container, "properties.ref").hasAttribute("aria-sort")).toBe(false);
    });
});

describe("table — names", () => {
    it("N1 — the table is named by the layer it lists, through a caption", () => {
        const container = mountLayer(3);
        const caption = container.querySelector(".gl-table-panel__table > caption");
        expect(caption?.textContent).toBe("Parcelles");
    });

    it("N2 — every row checkbox is named after its row, the select-all box is named", () => {
        const container = mountLayer(3);
        const box = container.querySelector('tr[data-feature-id="f1"] .gl-table-panel__checkbox');
        expect(box?.getAttribute("aria-label")).toBe("Sélectionner la ligne PT-0001");
        const all = container.querySelector(".gl-table-panel__checkbox-all");
        expect(all?.getAttribute("aria-label")).toBe("Sélectionner toutes les lignes");
        // Its `title` is its translated name (RGAA 11.1.3: a box with no visible label), never
        // the hard-coded English « Select all / Deselect all » it once carried.
        expect(all?.getAttribute("title")).toBe("Sélectionner toutes les lignes");
        expect(box?.getAttribute("title")).toBe("Sélectionner la ligne PT-0001");
    });

    it("N3 — the search field has a name of its own, not only a placeholder", () => {
        const container = mountLayer(3);
        const input = container.querySelector("[data-table-search]");
        expect(input?.getAttribute("aria-label")).toBe("Rechercher dans le tableau");
    });
});

describe("table — activating a row opens its entity", () => {
    it("O1 — Enter on a row opens the entity, the focus to come back to the row", () => {
        const container = mountLayer(3);
        const row = container.querySelector<HTMLElement>('tr[data-feature-id="f2"]')!;
        row.focus();
        key(row, "Enter");
        expect(openFeature).toHaveBeenCalledWith("ly1", "f2", {
            returnFocusTo: row,
            // The entity travels with its id: the layer may know it under another identity.
            feature: expect.objectContaining({
                type: "Feature",
                properties: expect.objectContaining({ ref: "PT-0002" }),
            }),
        });
    });

    it("O2 — without the capability nothing opens and nothing throws", () => {
        const container = mountLayer(3, false);
        const row = container.querySelector<HTMLElement>('tr[data-feature-id="f0"]')!;
        expect(() => key(row, "Enter")).not.toThrow();
        expect(openFeature).not.toHaveBeenCalled();
    });
});

describe("table — the button that opens a row", () => {
    const openers = (root: Element) => [
        ...root.querySelectorAll<HTMLButtonElement>(".gl-table-panel__open"),
    ];

    it("B1 — 🛑 one plain click opens the entity: all a screen reader sends from a cell", () => {
        const container = mountLayer(3);
        const button = openers(container)[1]!;
        button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
        expect(openFeature).toHaveBeenCalledTimes(1);
        expect(openFeature).toHaveBeenCalledWith(
            "ly1",
            "f1",
            expect.objectContaining({ returnFocusTo: button })
        );
        expect(tableState._selectedIds.size).toBe(0);
    });

    it("B2 — a double-click on it opens once", () => {
        const container = mountLayer(3);
        const button = openers(container)[0]!;
        for (const [type, detail] of [
            ["click", 1],
            ["click", 2],
            ["dblclick", 2],
        ] as const) {
            button.dispatchEvent(new MouseEvent(type, { bubbles: true, detail }));
        }
        expect(openFeature).toHaveBeenCalledTimes(1);
    });

    it("B3 — it is named after its row, its column has a name, and Tab does not stop on it", () => {
        const container = mountLayer(3);
        const button = openers(container)[1]!;
        expect(button.getAttribute("aria-label")).toBe("Ouvrir la fiche : PT-0001");
        expect(button.tabIndex).toBe(-1);
        expect(container.querySelector(".gl-table-panel__th--open")?.textContent).toBe("Fiche");
    });

    it("B4 — without the capability, there is no button and no empty column", () => {
        const container = mountLayer(3, false);
        expect(openers(container)).toHaveLength(0);
        expect(container.querySelectorAll("thead th")).toHaveLength(COLUMNS.length + 1);
    });

    it("B5 — the rows and the spacers of a long table have the cells of its header", () => {
        const container = mountLayer(VIRTUAL_THRESHOLD * 4);
        const heads = container.querySelectorAll("thead th").length;
        expect(heads).toBe(COLUMNS.length + 2);
        const row = container.querySelector("tr[data-feature-id]")!;
        expect(row.querySelectorAll("td")).toHaveLength(heads);
        const spacer = container.querySelector<HTMLTableCellElement>(".gl-table-panel__spacer td");
        expect(spacer?.colSpan).toBe(heads);
    });
});

describe("table — the Export menu", () => {
    it("M1 — the trigger says it opens a menu and whether it is open; the focus enters it", () => {
        const container = mountLayer(3);
        const trigger = [
            ...container.querySelectorAll<HTMLButtonElement>(
                ".gl-table-panel__btn--export-trigger"
            ),
        ].find((b) => !b.disabled)!;
        expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        trigger.click();
        expect(trigger.getAttribute("aria-expanded")).toBe("true");
        const menu = document.getElementById(trigger.getAttribute("aria-controls")!)!;
        expect(menu.getAttribute("role")).toBe("menu");
        const items = menu.querySelectorAll<HTMLElement>('[role="menuitem"]');
        expect(document.activeElement).toBe(items[0]);
        key(items[0]!, "ArrowDown");
        expect(document.activeElement).toBe(items[1]);
    });

    it("M2 — Escape closes the menu and gives the focus back to its trigger", () => {
        const container = mountLayer(3);
        const trigger = [
            ...container.querySelectorAll<HTMLButtonElement>(
                ".gl-table-panel__btn--export-trigger"
            ),
        ].find((b) => !b.disabled)!;
        trigger.click();
        key(document.activeElement!, "Escape");
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(document.activeElement).toBe(trigger);
    });
});

describe("table — the virtual window says where it is", () => {
    it("V1 — beyond the threshold, the table carries the row count and each row its rank", () => {
        const count = VIRTUAL_THRESHOLD * 2;
        const container = mountLayer(count);
        const table = container.querySelector(".gl-table-panel__table")!;
        expect(table.getAttribute("aria-rowcount")).toBe(String(count + 1));
        expect(table.querySelector("thead tr")?.getAttribute("aria-rowindex")).toBe("1");
        const first = table.querySelector("tbody tr[data-feature-id]");
        expect(first?.getAttribute("aria-rowindex")).toBe("2");
        const spacer = table.querySelector(".gl-table-panel__spacer");
        if (spacer) expect(spacer.getAttribute("aria-hidden")).toBe("true");
    });
});
