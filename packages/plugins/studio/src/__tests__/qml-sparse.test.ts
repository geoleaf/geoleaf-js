/*!
 * @geoleaf-plugins/studio — a QGIS style written by hand, or cut short
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 *
 * QGIS writes every attribute; a file edited by hand, or by another tool, may not. Each missing
 * or unreadable attribute falls back to a stated default — never to `undefined` in the model,
 * never to an exception.
 */
import { describe, expect, it } from "vitest";

import type { JsonObject } from "@geoleaf/profile-kit";
import { readQml } from "../domain/qml-read.js";
import { convertQml } from "../domain/qml-style.js";
import { colorOf, type QmlLoss, symbolStyle } from "../domain/qml-symbol.js";

const parse = (text: string): Document => new DOMParser().parseFromString(text, "application/xml");

function read(body: string, root = "") {
    const result = readQml(`<qgis ${root}>${body}</qgis>`, parse);
    if (!result.ok) throw new Error(result.reason);
    return result.doc;
}

const convert = (body: string, root = "") => convertQml(read(body, root));

const keys = (result: ReturnType<typeof convertQml>): string[] =>
    result.lost.map((l) => `${l.key}${l.detail ? `:${l.detail}` : ""}`);

function lineLayer(props: Record<string, string>): string {
    const options = Object.entries(props)
        .map(([name, value]) => `<Option type="QString" value="${value}" name="${name}"/>`)
        .join("");
    return `<layer class="SimpleLine"><Option type="Map">${options}</Option></layer>`;
}

const singleLine = (layers: string): string =>
    `<renderer-v2 type="singleSymbol"><symbols><symbol name="0" type="line">${layers}</symbol></symbols></renderer-v2>`;

describe("readQml — the defaults of a sparse file", () => {
    it("reads a renderer whose every attribute is missing", () => {
        const doc = read(
            `<renderer-v2><symbols><symbol alpha="half"><layer><data_defined_properties><Option type="Map"><Option name="active" value="false"/></Option><Property active="false"/></data_defined_properties></layer></symbol></symbols>` +
                `<categories><category/></categories><ranges><range lower="low" upper="high"/></ranges></renderer-v2>`
        );
        const r = doc.renderer;
        expect(r?.type).toBe("");
        expect(r?.attr).toBeNull();
        expect(r?.categories).toEqual([
            { value: "", valueType: "", label: "", symbol: "", render: true },
        ]);
        expect(r?.ranges).toEqual([{ lower: 0, upper: 0, label: "", symbol: "", render: true }]);
        expect([...(r?.symbols.keys() ?? [])]).toEqual([""]);
        expect(r?.symbols.get("")).toEqual({
            type: "",
            alpha: 1,
            layers: [{ cls: "", enabled: true, props: {}, dataDefined: false }],
        });
    });

    it("reads a labeling block without a type, and a scale range without its bounds", () => {
        const doc = read(`<labeling><settings/></labeling>`, 'hasScaleBasedVisibilityFlag="1"');
        expect(doc.labeling).toEqual({
            type: "",
            text: {},
            buffer: {},
            placement: {},
            rendering: {},
        });
        expect(doc.scale).toEqual({ enabled: true, min: 0, max: 0 });
    });

    it("turns a data-driven value on by its older Property element as well", () => {
        const doc = read(
            `<renderer-v2 type="singleSymbol"><symbols><symbol name="0" type="line"><layer class="SimpleLine"><data_defined_properties><Property active="true"/></data_defined_properties></layer></symbol></symbols></renderer-v2>`
        );
        expect(doc.renderer?.symbols.get("0")?.layers[0]?.dataDefined).toBe(true);
    });
});

describe("convertQml — the defaults of a sparse file", () => {
    it("writes an open scale range as no bound at all", () => {
        const result = convert(
            `<renderer-v2 type="singleSymbol"/>`,
            'hasScaleBasedVisibilityFlag="1"'
        );
        expect(result.file["scaleConfig"]).toEqual({ minScale: null, maxScale: null });
    });

    it("takes the source symbol of a single-symbol renderer that has no symbol 0", () => {
        const result = convert(
            `<renderer-v2 type="singleSymbol"><source-symbol><symbol type="line">${lineLayer({ line_color: "0,0,255,255" })}</symbol></source-symbol></renderer-v2>`
        );
        expect((result.file["style"] as JsonObject)["color"]).toBe("#0000ff");
    });

    it("reports a categorized renderer without a field as an empty expression", () => {
        const result = convert(`<renderer-v2 type="categorizedSymbol"/>`);
        expect(result.lost).toContainEqual({ key: "studio.qml.lost.expression", detail: "" });
    });

    it("reports the same loss once, however many layers carry it", () => {
        const twice = `<layer class="GeometryGenerator"/><layer class="GeometryGenerator"/>`;
        const result = convert(
            `<renderer-v2 type="singleSymbol"><symbols><symbol name="0" type="line">${twice}</symbol></symbols></renderer-v2>`
        );
        expect(keys(result)).toEqual(["studio.qml.lost.symbolLayer:GeometryGenerator"]);
    });

    it("draws a casing under a line whose layers name no colour and no width", () => {
        const style = convert(singleLine(lineLayer({}) + lineLayer({}))).file["style"];
        expect((style as JsonObject)["casing"]).toEqual({
            enabled: true,
            color: "#000000",
            opacity: 1,
            widthPx: 0,
        });
    });

    it("reads a custom dash without a unit in millimetres, as QGIS does", () => {
        const style = convert(
            singleLine(lineLayer({ line_width: "1", use_custom_dash: "1", customdash: "1;2" }))
        ).file["style"] as JsonObject;
        expect(style["weight"]).toBe(3.78);
        expect(style["dashArray"]).toBe("1 2");
    });
});

describe("convertQml — the defaults of sparse labels", () => {
    const labeling = (text: string, buffer = "", rendering = ""): string =>
        `<labeling type="simple"><settings><text-style ${text}><text-buffer ${buffer}/></text-style><rendering ${rendering}/></settings></labeling>`;

    const labels = (body: string) => convert(body, 'labelsEnabled="1"');

    it("reports labels without a field as an empty expression", () => {
        expect(labels(labeling("")).lost).toContainEqual({
            key: "studio.qml.lost.labelExpression",
            detail: "",
        });
    });

    it("keeps the colour's opacity when the text has none, and hides an unreadable one", () => {
        const plain = labels(labeling('fieldName="n" textColor="0,0,0,128"')).file["label"];
        expect((plain as JsonObject)["opacity"]).toBe(0.5);
        const broken = labels(labeling('fieldName="n" textColor="0,0,0,255" textOpacity="x"')).file[
            "label"
        ];
        expect((broken as JsonObject)["opacity"]).toBe(0);
    });

    it("writes a halo without colour or size as switched on only", () => {
        const label = labels(labeling('fieldName="n"', 'bufferDraw="1"')).file["label"];
        expect((label as JsonObject)["buffer"]).toEqual({ enabled: true });
    });

    it("writes a label scale range without its bounds as open", () => {
        const result = labels(labeling('fieldName="n"', "", 'scaleVisibility="1"'));
        expect(result.file["labelScale"]).toEqual({ minScale: null, maxScale: null });
    });
});

describe("the symbols — defaults", () => {
    it("draws a symbol at full opacity unless told otherwise", () => {
        const lost: QmlLoss[] = [];
        const style = symbolStyle(
            {
                type: "fill",
                alpha: 1,
                layers: [
                    {
                        cls: "SimpleFill",
                        enabled: true,
                        props: { color: "not a colour", outline_color: "0,0,0,255" },
                        dataDefined: false,
                    },
                ],
            },
            lost
        );
        expect(style).not.toHaveProperty("fillColor");
        expect(style["opacity"]).toBe(1);
        expect(lost).toEqual([]);
    });

    it("reads a colour without its alpha as opaque", () => {
        expect(colorOf("16,32,48")).toEqual({ hex: "#102030", opacity: 1 });
    });
});
