/*!
 * @geoleaf-plugins/studio — reading and converting a QGIS style, branch by branch
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { describe, expect, it } from "vitest";

import type { JsonObject } from "@geoleaf/profile-kit";
import { MAX_QML_CHARS, readQml } from "../domain/qml-read.js";
import { convertQml } from "../domain/qml-style.js";
import { colorOf, toPx } from "../domain/qml-symbol.js";

const parse = (text: string): Document => new DOMParser().parseFromString(text, "application/xml");

/** A symbol layer, as QGIS 3.26 and later write it. */
function layer(cls: string, props: Record<string, string>, extra = ""): string {
    const options = Object.entries(props)
        .map(([name, value]) => `<Option type="QString" value="${value}" name="${name}"/>`)
        .join("");
    return `<layer class="${cls}" enabled="1" pass="0" locked="0"><Option type="Map">${options}</Option>${extra}</layer>`;
}

function symbol(name: string, type: string, layers: string, alpha = "1"): string {
    return `<symbol name="${name}" type="${type}" alpha="${alpha}">${layers}</symbol>`;
}

function qml(body: string, root = ""): string {
    return `<!DOCTYPE qgis PUBLIC 'http://mrcc.com/qgis.dtd' 'SYSTEM'>\n<qgis version="3.40" ${root}>${body}</qgis>`;
}

const FILL = layer("SimpleFill", {
    color: "255,0,0,255,rgb:1,0,0,1",
    style: "solid",
    outline_color: "0,0,0,128",
    outline_style: "solid",
    outline_width: "0.5",
    outline_width_unit: "MM",
    joinstyle: "bevel",
});

function convert(text: string): ReturnType<typeof convertQml> {
    const read = readQml(text, parse);
    if (!read.ok) throw new Error(read.reason);
    return convertQml(read.doc);
}

function single(symbolXml: string, root = ""): ReturnType<typeof convertQml> {
    return convert(
        qml(`<renderer-v2 type="singleSymbol"><symbols>${symbolXml}</symbols></renderer-v2>`, root)
    );
}

function keys(result: ReturnType<typeof convertQml>): string[] {
    return result.lost.map((l) => `${l.key}${l.detail ? `:${l.detail}` : ""}`);
}

describe("readQml — what it refuses", () => {
    it("accepts the QGIS document type, refuses an entity or an internal subset", () => {
        expect(readQml(qml(""), parse).ok).toBe(true);
        const entity = `<!DOCTYPE qgis [<!ENTITY a "x">]><qgis>&a;</qgis>`;
        expect(readQml(entity, parse)).toEqual({ ok: false, reason: "studio.qml.entity" });
        expect(readQml(`<!DOCTYPE qgis [ ]><qgis/>`, parse)).toEqual({
            ok: false,
            reason: "studio.qml.entity",
        });
        // A document type never closed is no QGIS file either.
        expect(readQml(`<!DOCTYPE qgis <qgis/>`, parse).ok).toBe(false);
    });

    it("refuses a file over the cap before parsing it", () => {
        let parsed = false;
        const spy = (text: string): Document => ((parsed = true), parse(text));
        const big = qml(" ".repeat(MAX_QML_CHARS));
        expect(readQml(big, spy)).toEqual({ ok: false, reason: "studio.qml.tooLarge" });
        expect(parsed).toBe(false);
    });

    it("refuses broken XML, an unclosed CDATA section and a document that is not QGIS's", () => {
        expect(readQml("<qgis><a></qgis>", parse)).toEqual({
            ok: false,
            reason: "studio.qml.badXml",
        });
        expect(readQml("<qgis><![CDATA[ never closed </qgis>", parse)).toEqual({
            ok: false,
            reason: "studio.qml.badXml",
        });
        expect(readQml("<svg/>", parse)).toEqual({ ok: false, reason: "studio.qml.notQgis" });
    });

    it("drops the CDATA sections of the form code before parsing", () => {
        const read = readQml(
            qml(`<editforminitcode><![CDATA[def f(): <b> & "x"]]></editforminitcode>`),
            parse
        );
        expect(read.ok).toBe(true);
    });

    it("reads the properties of a QGIS before 3.26, and drops a prototype key", () => {
        const old = `<layer class="SimpleFill" enabled="1"><prop k="color" v="0,128,0,255"/><prop k="__proto__" v="x"/></layer>`;
        const { file } = single(symbol("0", "fill", old));
        expect((file["style"] as JsonObject)["fillColor"]).toBe("#008000");
        const options = `<layer class="SimpleFill" enabled="1"><Option type="Map"><Option name="__proto__" value="x"/></Option></layer>`;
        for (const body of [old, options]) {
            const read = readQml(
                qml(
                    `<renderer-v2 type="singleSymbol"><symbols>${symbol("0", "fill", body)}</symbols></renderer-v2>`
                ),
                parse
            );
            if (!read.ok) throw new Error(read.reason);
            const props = read.doc.renderer?.symbols.get("0")?.layers[0]?.props ?? {};
            expect(Object.hasOwn(props, "__proto__")).toBe(false);
        }
    });
});

describe("convertQml — the renderers", () => {
    it("writes a single symbol as the style, its sizes in pixels", () => {
        const { file, lost } = single(symbol("0", "fill", FILL));
        expect(file["style"]).toEqual({
            fillColor: "#ff0000",
            fillOpacity: 1,
            color: "#000000",
            opacity: 0.502,
            weight: 1.89,
            lineJoin: "bevel",
        });
        expect(lost).toEqual([]);
    });

    it("multiplies the colours by the symbol's and the layer's opacity", () => {
        const { file } = single(symbol("0", "fill", FILL, "0.5"), "");
        expect((file["style"] as JsonObject)["fillOpacity"]).toBe(0.5);
        const layered = convert(
            qml(
                `<layerOpacity>0.5</layerOpacity><renderer-v2 type="singleSymbol"><symbols>${symbol("0", "fill", FILL)}</symbols></renderer-v2>`
            )
        );
        expect((layered.file["style"] as JsonObject)["fillOpacity"]).toBe(0.5);
    });

    it("writes categories as equality rules, numbers when the field is numeric", () => {
        const body = `<renderer-v2 type="categorizedSymbol" attr="code">
            <categories>
              <category type="long" value="1" label="one" symbol="0" render="true"/>
              <category type="string" value="2" label="two" symbol="1" render="true"/>
              <category type="NULL" value="NULL" label="none" symbol="1" render="true"/>
            </categories>
            <symbols>${symbol("0", "fill", FILL)}${symbol("1", "fill", FILL)}</symbols></renderer-v2>`;
        const { file } = convert(qml(body));
        const rules = file["styleRules"] as JsonObject[];
        expect(rules.map((r) => r["when"])).toEqual([
            { field: "code", operator: "==", value: 1 },
            { field: "code", operator: "==", value: 2 },
            { field: "code", operator: "==", value: null },
        ]);
        expect(rules.map((r) => (r["legend"] as JsonObject)["label"])).toEqual([
            "one",
            "two",
            "none",
        ]);
        // No « all other values » category: QGIS draws nothing else, nor does the base style.
        expect(file["style"]).toEqual({ fillOpacity: 0, opacity: 0 });
    });

    it("keeps text values as text, and the « all other values » category as the style", () => {
        const body = `<renderer-v2 type="categorizedSymbol" attr="kind">
            <categories>
              <category type="string" value="a" label="A" symbol="0" render="true"/>
              <category type="string" value="b" label="" symbol="0" render="false"/>
              <category type="string" value="" label="other" symbol="1" render="true"/>
            </categories>
            <symbols>${symbol("0", "fill", FILL)}${symbol("1", "marker", layer("SimpleMarker", { color: "0,0,255,255", size: "2", size_unit: "MM", name: "circle" }))}</symbols></renderer-v2>`;
        const { file } = convert(qml(body));
        const rules = file["styleRules"] as JsonObject[];
        expect(rules.map((r) => r["when"])).toEqual([
            { field: "kind", operator: "==", value: "a" },
            { field: "kind", operator: "==", value: "b" },
        ]);
        // A hidden category stays hidden rather than drawn with the « other values » style.
        expect(rules[1]).toEqual({
            when: { field: "kind", operator: "==", value: "b" },
            style: { fillOpacity: 0, opacity: 0 },
        });
        expect((file["style"] as JsonObject)["radius"]).toBe(3.78);
    });

    it("writes ranges as `between` rules in increasing order, never a `classes` block", () => {
        const body = `<renderer-v2 type="graduatedSymbol" attr="pop">
            <ranges>
              <range lower="10" upper="20" label="high" symbol="1" render="true"/>
              <range lower="0" upper="10" label="low" symbol="0" render="true"/>
              <range lower="20" upper="30" label="off" symbol="0" render="false"/>
            </ranges>
            <symbols>${symbol("0", "fill", FILL)}${symbol("1", "fill", FILL)}</symbols></renderer-v2>`;
        const { file } = convert(qml(body));
        expect(file["classes"]).toBeUndefined();
        expect((file["styleRules"] as JsonObject[]).map((r) => r["when"])).toEqual([
            { field: "pop", operator: "between", value: [0, 10] },
            { field: "pop", operator: "between", value: [10, 20] },
        ]);
    });

    it("reports a rule-based renderer, an expression and a missing renderer", () => {
        expect(
            keys(convert(qml(`<renderer-v2 type="RuleRenderer"><symbols/></renderer-v2>`)))
        ).toEqual(["studio.qml.lost.renderer:RuleRenderer"]);
        const expression = `<renderer-v2 type="categorizedSymbol" attr="upper(&quot;a&quot;)"><symbols>${symbol("0", "fill", FILL)}</symbols></renderer-v2>`;
        expect(keys(convert(qml(expression)))).toEqual(['studio.qml.lost.expression:upper("a")']);
        expect(keys(convert(qml("")))).toEqual(["studio.qml.lost.renderer"]);
    });

    it("keeps the scale range of the layer as it is", () => {
        const { file } = single(
            symbol("0", "fill", FILL),
            'hasScaleBasedVisibilityFlag="1" minScale="500000" maxScale="0"'
        );
        expect(file["scaleConfig"]).toEqual({ minScale: 500000, maxScale: null });
    });
});

describe("convertQml — the symbols", () => {
    it("turns the hatched brushes into hatches, and reports one it has no equivalent for", () => {
        const dense = layer("SimpleFill", { color: "10,20,30,255", style: "dense5" });
        const hatch = (single(symbol("0", "fill", dense)).file["style"] as JsonObject)["hatch"];
        expect(hatch).toEqual({
            enabled: true,
            type: "dot",
            angleDeg: null,
            spacingPx: 12,
            stroke: { color: "#0a141e", opacity: 1, widthPx: 1 },
            renderMode: "pattern_only",
        });
        const odd = layer("SimpleFill", { color: "10,20,30,255", style: "b_diagonal" });
        expect(keys(single(symbol("0", "fill", odd)))).toEqual([
            "studio.qml.lost.brush:b_diagonal",
        ]);
        const none = layer("SimpleFill", {
            color: "10,20,30,255",
            style: "no",
            outline_style: "no",
            outline_color: "0,0,0,255",
        });
        expect(single(symbol("0", "fill", none)).file["style"]).toMatchObject({
            fillOpacity: 0,
            opacity: 0,
        });
    });

    it("turns a line over a wider one into a casing, and line styles into dashes", () => {
        const under = layer("SimpleLine", {
            line_color: "0,0,0,255",
            line_width: "1",
            line_width_unit: "MM",
        });
        const top = layer("SimpleLine", {
            line_color: "255,255,255,255",
            line_width: "0.5",
            line_width_unit: "MM",
            line_style: "dash",
            capstyle: "flat",
        });
        const style = single(symbol("0", "line", under + top)).file["style"] as JsonObject;
        expect(style).toMatchObject({
            color: "#ffffff",
            weight: 1.89,
            dashArray: "4 2",
            lineCap: "butt",
        });
        expect(style["casing"]).toEqual({
            enabled: true,
            color: "#000000",
            opacity: 1,
            widthPx: 0.95,
        });
        const custom = layer("SimpleLine", {
            line_color: "0,0,0,255",
            line_width: "1",
            line_width_unit: "MM",
            use_custom_dash: "1",
            customdash: "2;1",
            customdash_unit: "MM",
        });
        expect((single(symbol("0", "line", custom)).file["style"] as JsonObject)["dashArray"]).toBe(
            "2 1"
        );
        const odd = layer("SimpleLine", { line_color: "0,0,0,255", line_style: "wavy" });
        expect(keys(single(symbol("0", "line", odd)))).toEqual(["studio.qml.lost.lineStyle:wavy"]);
    });

    it("draws a fill made of a line only as an outline, and a line over a fill as its outline", () => {
        const line = layer("SimpleLine", {
            line_color: "0,0,255,255",
            line_width: "0.26",
            line_width_unit: "MM",
        });
        expect(single(symbol("0", "fill", line)).file["style"]).toEqual({
            fillOpacity: 0,
            color: "#0000ff",
            opacity: 1,
            weight: 0.98,
        });
        const both = single(symbol("0", "fill", FILL + line)).file["style"] as JsonObject;
        expect(both).toMatchObject({ fillColor: "#ff0000", color: "#0000ff", weight: 0.98 });
    });

    it("reports what a simple symbol cannot carry: shape, other layers, offsets, data-driven values, map units", () => {
        const diamond = layer("SimpleMarker", {
            color: "0,0,0,255",
            name: "diamond",
            size: "4",
            size_unit: "Point",
        });
        const lost = single(symbol("0", "marker", diamond));
        expect((lost.file["style"] as JsonObject)["radius"]).toBe(2.67);
        expect(keys(lost)).toEqual(["studio.qml.lost.markerShape:diamond"]);
        const svg = layer("SvgMarker", { name: "x.svg" });
        expect(keys(single(symbol("0", "marker", svg)))).toEqual([
            "studio.qml.lost.symbolLayer:SvgMarker",
        ]);
        const driven = layer(
            "SimpleMarker",
            { color: "0,0,0,255", offset: "1,0", size: "2", size_unit: "MapUnit" },
            `<data_defined_properties><Option type="Map"><Option name="properties" type="Map"><Option name="size" type="Map"><Option name="active" value="true" type="bool"/></Option></Option></Option></data_defined_properties>`
        );
        expect(keys(single(symbol("0", "marker", driven)))).toEqual([
            "studio.qml.lost.dataDefined:SimpleMarker",
            "studio.qml.lost.offset:SimpleMarker",
            "studio.qml.lost.unit:MapUnit",
        ]);
        const two = single(symbol("0", "marker", diamond.replace("diamond", "circle") + diamond));
        expect(keys(two)).toContain("studio.qml.lost.extraLayers:marker");
    });

    it("reports layers beyond the first fill and the casing, a dash unit it does not know, and an older data-driven block", () => {
        expect(keys(single(symbol("0", "fill", FILL + FILL)))).toContain(
            "studio.qml.lost.extraLayers:fill"
        );
        const thin = layer("SimpleLine", { line_color: "0,0,0,255", line_width: "0.5" });
        expect(keys(single(symbol("0", "line", thin + thin + thin)))).toContain(
            "studio.qml.lost.extraLayers:line"
        );
        const dashed = layer("SimpleLine", {
            line_color: "0,0,0,255",
            line_width: "1",
            use_custom_dash: "1",
            customdash: "2;1",
            customdash_unit: "MapUnit",
        });
        expect(keys(single(symbol("0", "line", dashed)))).toContain("studio.qml.lost.unit:MapUnit");
        const older = layer(
            "SimpleLine",
            { line_color: "0,0,0,255" },
            `<data_defined_properties><Property name="width" active="true"/></data_defined_properties>`
        );
        expect(keys(single(symbol("0", "line", older)))).toEqual([
            "studio.qml.lost.dataDefined:SimpleLine",
        ]);
    });

    it("reads colours and sizes defensively", () => {
        expect(colorOf("12,34,56,255,rgb:0.1,0.2,0.3,1")).toEqual({ hex: "#0c2238", opacity: 1 });
        expect(colorOf("12,34")).toBeNull();
        expect(colorOf("300,0,0,255")).toBeNull();
        expect(colorOf(undefined)).toBeNull();
        expect(toPx("abc", "MM", [])).toBeNull();
        expect(toPx("3", "Pixel", [])).toBe(3);
    });
});

describe("convertQml — the labels", () => {
    const labeling = (text: string, buffer = "", rendering = "", placement = ""): string =>
        `<labeling type="simple"><settings><text-style ${text}><text-buffer ${buffer}/></text-style><placement ${placement}/><rendering ${rendering}/></settings></labeling>`;

    it("writes simple labels, their halo and their scale range, widest first", () => {
        const body = labeling(
            'fieldName="name" isExpression="0" fontSize="8" fontSizeUnit="Point" textColor="50,50,50,255" textOpacity="1" fontFamily="Open Sans"',
            'bufferDraw="1" bufferSize="1" bufferSizeUnits="MM" bufferColor="250,250,250,255"',
            'scaleVisibility="1" scaleMin="1000" scaleMax="500000"'
        );
        const result = convert(qml(body, 'labelsEnabled="1"'));
        expect(result.file["label"]).toEqual({
            enabled: true,
            visibleByDefault: true,
            field: "name",
            font: { sizePt: 8 },
            color: "#323232",
            opacity: 1,
            buffer: { enabled: true, color: "#fafafa", sizePx: 3.78 },
        });
        expect(result.file["labelScale"]).toEqual({ minScale: 500000, maxScale: 1000 });
        expect(keys(result)).toEqual([
            "studio.qml.lost.renderer",
            "studio.qml.lost.labelFont:Open Sans",
        ]);
    });

    it("converts a size in millimetres, and reports one in map units", () => {
        const mm = convert(
            qml(labeling('fieldName="n" fontSize="5" fontSizeUnit="MM"'), 'labelsEnabled="1"')
        );
        expect((mm.file["label"] as JsonObject)["font"]).toEqual({ sizePt: 14.17 });
        const map = convert(
            qml(labeling('fieldName="n" fontSize="5" fontSizeUnit="MapUnit"'), 'labelsEnabled="1"')
        );
        expect(keys(map)).toContain("studio.qml.lost.unit:MapUnit");
    });

    it("writes nothing for disabled labels, and reports expressions, other labellings and offsets", () => {
        expect(convert(qml(labeling('fieldName="n"'))).file["label"]).toBeUndefined();
        const expression = convert(
            qml(labeling('fieldName="a || b" isExpression="1"'), 'labelsEnabled="1"')
        );
        expect(keys(expression)).toContain("studio.qml.lost.labelExpression:a || b");
        const rules = convert(qml(`<labeling type="rule-based"/>`, 'labelsEnabled="1"'));
        expect(keys(rules)).toContain("studio.qml.lost.labeling:rule-based");
        const moved = convert(
            qml(labeling('fieldName="n"', "", "", 'dist="2"'), 'labelsEnabled="1"')
        );
        expect(keys(moved)).toContain("studio.qml.lost.labelPlacement:2");
    });
});
