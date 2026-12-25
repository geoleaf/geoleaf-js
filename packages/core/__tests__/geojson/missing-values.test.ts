/**
 * A joined table that could not be read: the layer is drawn, but no longer in a colour that
 * reads as a class — on the map as in the legend —, and the user is told in the grouped message.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notify = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/notify/notify.primitive.js", () => ({ notifyPrimitive: { notify } }));

import { styleRulesToPaint } from "../../src/adapters/maplibre/maplibre-style-converter.js";
import {
    announceLayerFailures,
    countLayerFailures,
    recordLayerLoad,
} from "../../src/kernel/geojson/loader/load-failures.js";
import { enrichLayerData } from "../../src/kernel/geojson/loader/layer-enrichment.js";
import { withLoadedResultClasses } from "../../src/kernel/geojson/loader/style-classes.js";
import { provideLayerDataEnricher, withMissingValuesRule } from "../../src/kernel/shared/index.js";

const DEF = {
    id: "communes",
    label: "Communes",
    join: { fields: { acces: { column: "acces", type: "string" } } },
};
const RULES = [
    { when: { field: "taille", operator: "==", value: "XL" }, style: { fillColor: "#000000" } },
    {
        when: { field: "properties.acces", operator: "==", value: "avion" },
        style: { fillColor: "#8ecae6" },
        legend: { label: "Avion", order: 1 },
    },
];
const DOC = { id: "default", style: { fillColor: "#8ecae7", color: "#123456" }, styleRules: RULES };

const read = (isRead: boolean | undefined) => {
    provideLayerDataEnricher({ enrich: async () => isRead });
    return enrichLayerData({ features: [] }, DEF, "communes", "load");
};

beforeEach(() => notify.mockReset());
afterEach(async () => {
    await read(true);
    provideLayerDataEnricher(null);
});

describe("the style of a layer whose joined table is missing", () => {
    it("greys the features without a value, ahead of the rules reading it, and names them", async () => {
        await read(false);
        const doc = withMissingValuesRule("communes", DOC);
        expect(doc.styleRules).toHaveLength(3);
        expect(doc.styleRules[0]).toBe(RULES[0]);
        expect(doc.styleRules[1]).toMatchObject({
            when: { field: "acces", operator: "==", value: null },
            legend: { label: "Sans donnée" },
        });
        // Only the colour the rules vary is grey: the outline stays the layer's.
        expect(doc.styleRules[1]?.style).toEqual({ fillColor: "#cccccc" });
        const paint = styleRulesToPaint(doc.styleRules as never, DOC.style, "fill");
        expect(JSON.stringify(paint["fill-color"])).toContain(
            '["==",["get","acces"],null],"#cccccc"'
        );
    });

    it("reaches the style a theme or the selector applies", async () => {
        await read(false);
        const result = (await withLoadedResultClasses("communes", { styleData: DOC })) as {
            styleData: { styleRules: unknown[] };
        };
        expect(result.styleData.styleRules).toHaveLength(3);
    });

    it("changes nothing once the table is read, nor when a rule already names the absence", async () => {
        await read(true);
        expect(withMissingValuesRule("communes", DOC)).toBe(DOC);
        await read(false);
        const own = {
            styleRules: [
                {
                    when: { field: "acces", operator: "==", value: null },
                    style: { fillColor: "#eee" },
                },
                ...RULES,
            ],
        };
        expect(withMissingValuesRule("communes", own)).toBe(own);
    });

    it("leaves a style that reads no joined field as it is", async () => {
        await read(false);
        const own = { styleRules: [RULES[0]] };
        expect(withMissingValuesRule("communes", own)).toBe(own);
    });
});

describe("the message", () => {
    it("joins the one naming the failed layers, once, without counting the layer as missing", async () => {
        recordLayerLoad("routes", "Routes", false);
        await read(false);
        expect(announceLayerFailures(["communes", "routes"])).toBe(true);
        expect(notify.mock.calls.map((call) => String(call[0]).replace(/\s/g, " "))).toEqual([
            "La couche « Routes » n'a pas pu se charger. La couche « Communes » est dessinée " +
                "sans ses valeurs : leur table n'a pas pu se charger.",
        ]);
        expect(countLayerFailures(["communes"])).toBe(0);
        expect(announceLayerFailures(["communes"])).toBe(false);
        recordLayerLoad("routes", "Routes", true);
    });

    it("comes back when the table is read, then missing again", async () => {
        await read(false);
        announceLayerFailures(["communes"]);
        await read(true);
        await read(false);
        expect(announceLayerFailures(["communes"])).toBe(true);
    });

    it("counts a rejected enrichment as missing values", async () => {
        provideLayerDataEnricher({ enrich: () => Promise.reject(new Error("chunk")) });
        await enrichLayerData({ features: [] }, DEF, "communes", "load");
        expect(announceLayerFailures(["communes"])).toBe(true);
    });
});
