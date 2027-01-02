/**
 * One property a source wrote as `{"toString": 1, "valueOf": 1}` — ordinary JSON, which cannot be
 * turned into text or into a number — must not stop what reads every feature: the search of all
 * the layers, a filter, a style rule, the card of the feature.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildLayersPublicApi } from "../../src/kernel/geojson/layers-public-api.js";
import { GeoJSONShared } from "../../src/kernel/geojson/shared.js";
import { STYLE_OPERATORS } from "../../src/kernel/geojson/style-operators.js";
import { fieldPredicate } from "../../src/capabilities/filter/engine/predicate.js";
import { buildSidePanelBody } from "../../src/capabilities/feature-info/render/sidepanel-content.js";
import { formatFieldTextEscaped } from "../../src/capabilities/feature-info/render/widget-dispatch.js";
import { escapeHtml } from "../../src/kernel/security/escaping.js";

const HOSTILE: unknown = JSON.parse('{"toString":1,"valueOf":1}');
const point = (id: string, name: unknown) => ({
    type: "Feature" as const,
    id,
    geometry: { type: "Point" as const, coordinates: [1, 1] },
    properties: { id, name },
});

let api: ReturnType<typeof buildLayersPublicApi>;

function seed(layerId: string, name: unknown): void {
    GeoJSONShared.state.layers.set(layerId, {
        id: layerId,
        label: layerId,
        config: { searchable: { fields: ["name"] } } as never,
        geometryType: "point",
    });
    api.setData(layerId, [point(`${layerId}-1`, name)] as never);
}

beforeEach(() => {
    GeoJSONShared.reset();
    GeoJSONShared.state.adapter = {
        updateLayerData: vi.fn(),
        applyDataDiff: vi.fn(() => true),
        setFeatureState: vi.fn(),
        setLayerFilter: vi.fn(),
    } as never;
    api = buildLayersPublicApi();
});
afterEach(() => GeoJSONShared.reset());

describe("a property that cannot be converted", () => {
    it("does not stop the search of the other layers", () => {
        seed("sound", "Pompe");
        expect(api.search("Pompe")).toHaveLength(1);
        seed("hostile", HOSTILE);
        expect(api.search("Pompe")).toHaveLength(1);
    });

    it.each([
        ["text", { descriptor: { id: "q", kind: "text", searchFields: ["name"] }, text: "pompe" }],
        ["list", { descriptor: { id: "c", kind: "taxonomy", field: "name" }, values: ["Pompe"] }],
        [
            "range",
            { descriptor: { id: "r", kind: "range", field: "name" }, range: { min: 1, max: 2 } },
        ],
    ])("is left out by a %s filter", (_kind, active) => {
        expect(fieldPredicate(active as never, point("a", HOSTILE) as never)).toBe(false);
    });

    it("answers every style operator", () => {
        for (const [name, operator] of Object.entries(STYLE_OPERATORS)) {
            const bound = name === "between" ? [1, 2] : name === "in" ? [1] : 1;
            expect(() => operator(HOSTILE, bound as never), name).not.toThrow();
        }
        expect(STYLE_OPERATORS["=="]?.("1", 1)).toBe(true);
    });

    it.each([
        "text",
        "badge",
        "link",
        "list",
        "tags",
        "rating",
        "date",
        "price",
        "metric",
        "title",
    ])("is written by the text of the %s widget", (type) => {
        const field = { field: "name", type };
        expect(() => formatFieldTextEscaped(field, HOSTILE)).not.toThrow();
        for (const value of [
            HOSTILE,
            [HOSTILE],
            { label: HOSTILE, href: HOSTILE, amount: HOSTILE },
        ]) {
            expect(() => formatFieldTextEscaped(field, value)).not.toThrow();
        }
    });

    it("keeps its place in a list and in a text field of the side panel", () => {
        const body = buildSidePanelBody(
            [
                { field: "name", type: "text" },
                { field: "items", type: "list" },
            ],
            { name: HOSTILE, items: ["a", HOSTILE] },
            { layerId: "l", featureId: "f", lngLat: { lat: 1, lng: 2 } }
        );
        expect([...body.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
            "a",
            '{"toString":1,"valueOf":1}',
        ]);
        expect(body.textContent).toContain('{"toString":1,"valueOf":1}a');
    });

    it("is escaped as the text it stands for", () => {
        expect(escapeHtml(HOSTILE as string)).toContain("toString");
    });
});
