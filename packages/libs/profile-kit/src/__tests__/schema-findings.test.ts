/*!
 * @geoleaf/profile-kit — tests of the schema findings
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { describe, expect, it } from "vitest";
import * as validators from "virtual:profile-kit-validators";
import { schemaFindings } from "../index.js";

function judge(name: "style" | "layerConfig", json: unknown, path = "f.json") {
    const validate = validators[name];
    expect(validate(json)).toBe(false);
    return schemaFindings(path, validate.errors ?? []).map((f) => [f.key, f.pointer, f.detail]);
}

describe("schemaFindings — the validator's errors, said once per cause", () => {
    it("says a label switched on by its field alone lacks `enabled`, at its field", () => {
        const found = judge("style", { style: {}, label: { field: "nom" } });
        expect(found).toEqual([["studio.schema.required", "/label/enabled", "enabled"]]);
    });

    it("says an empty attribute field needs one of its projections, in one line", () => {
        const found = judge("layerConfig", {
            id: "a",
            attributes: { fields: [{ field: "nom" }] },
        });
        expect(found).toEqual([
            ["studio.schema.requireOne", "/attributes/fields/0", "display, edit"],
            ["studio.schema.required", "/attributes/fields/0/label", "label"],
            ["studio.schema.required", "/attributes/fields/0/primitive", "primitive"],
            ["studio.schema.required", "/attributes/fields/0/widget", "widget"],
        ]);
    });

    it("translates the plain keywords and keeps what they name", () => {
        const found = schemaFindings("f.json", [
            { instancePath: "/a", keyword: "type", params: { type: "string" } },
            { instancePath: "/b", keyword: "enum", params: { allowedValues: ["x", "y"] } },
            {
                instancePath: "",
                keyword: "additionalProperties",
                params: { additionalProperty: "z" },
            },
            { instancePath: "/c", keyword: "minimum", params: { limit: 0 } },
            { instancePath: "/d", keyword: "uniqueItems" },
        ]).map((f) => [f.key, f.pointer, f.detail]);
        expect(found).toEqual([
            ["studio.schema.type", "/a", "string"],
            ["studio.schema.enum", "/b", '"x", "y"'],
            ["studio.schema.additional", "/z", "z"],
            ["studio.schema.range", "/c", "≥ 0"],
            ["studio.schema.invalid", "/d", "uniqueItems"],
        ]);
    });

    it("collapses branches that each require a different property", () => {
        const found = schemaFindings("f.json", [
            {
                instancePath: "/x",
                keyword: "required",
                schemaPath: "#/anyOf/0/required",
                params: { missingProperty: "display" },
            },
            {
                instancePath: "/x",
                keyword: "required",
                schemaPath: "#/anyOf/1/required",
                params: { missingProperty: "edit" },
            },
            { instancePath: "/x", keyword: "anyOf", schemaPath: "#/anyOf" },
        ]).map((f) => [f.key, f.pointer, f.detail]);
        expect(found).toEqual([["studio.schema.requireOne", "/x", "display, edit"]]);
    });

    it("says a value no branch fits once, whatever each branch tried", () => {
        const found = schemaFindings("f.json", [
            {
                instancePath: "/x",
                keyword: "type",
                schemaPath: "#/oneOf/0/type",
                params: { type: "string" },
            },
            {
                instancePath: "/x",
                keyword: "type",
                schemaPath: "#/oneOf/1/type",
                params: { type: "boolean" },
            },
            { instancePath: "/x", keyword: "oneOf", schemaPath: "#/oneOf" },
        ]).map((f) => f.key);
        expect(found).toEqual(["studio.schema.noForm"]);
    });

    it("says the length, count, pattern and bound keywords, and a nameless requirement", () => {
        const found = schemaFindings("f.json", [
            { instancePath: "/a", keyword: "const", params: { allowedValue: 1 } },
            { instancePath: "/b", keyword: "maxLength", params: { limit: 8 } },
            { instancePath: "/c", keyword: "minItems", params: { limit: [1, "2"] } },
            { instancePath: "/d", keyword: "format" },
            { instancePath: "/e", keyword: "exclusiveMaximum", params: { limit: { n: 1 } } },
            { instancePath: "/f", keyword: "enum", params: { allowedValues: "x" } },
            { instancePath: "/g", keyword: "required", params: { missingProperty: "" } },
            { instancePath: "/h", keyword: "required" },
        ]).map((f) => [f.key, f.pointer, f.detail]);
        expect(found).toEqual([
            ["studio.schema.enum", "/a", "1"],
            ["studio.schema.maxLength", "/b", "8"],
            ["studio.schema.minItems", "/c", "1, 2"],
            ["studio.schema.pattern", "/d", undefined],
            ["studio.schema.range", "/e", "<"],
            ["studio.schema.enum", "/f", ""],
            ["studio.schema.invalid", "/g", "required"],
            ["studio.schema.invalid", "/h", "required"],
        ]);
    });

    it("says each requirement of a branching some of whose branches ask for something else", () => {
        const found = schemaFindings("f.json", [
            {
                instancePath: "/x",
                keyword: "required",
                schemaPath: "#/anyOf/0/required",
                params: { missingProperty: "a" },
            },
            {
                instancePath: "/x",
                keyword: "type",
                schemaPath: "#/anyOf/1/type",
                params: { type: "string" },
            },
            { instancePath: "/x", keyword: "anyOf", schemaPath: "#/anyOf" },
        ]).map((f) => [f.key, f.pointer]);
        expect(found).toEqual([["studio.schema.required", "/x/a"]]);
    });

    it("says one missing property once when every branch asks for it", () => {
        const found = schemaFindings("f.json", [
            {
                instancePath: "",
                keyword: "required",
                schemaPath: "#/oneOf/0/required",
                params: { missingProperty: "id" },
            },
            {
                instancePath: "",
                keyword: "required",
                schemaPath: "#/oneOf/1/required",
                params: { missingProperty: "id" },
            },
            { instancePath: "", keyword: "oneOf", schemaPath: "#/oneOf" },
        ]).map((f) => [f.key, f.pointer]);
        expect(found).toEqual([["studio.schema.required", "/id"]]);
    });

    it("holds a branching without a schema path apart from the errors around it", () => {
        const found = schemaFindings("f.json", [
            { instancePath: "/x", keyword: "anyOf" },
            { instancePath: "/x", keyword: "type", params: { type: "string" } },
            { instancePath: "/y", keyword: "oneOf", schemaPath: "#/oneOf" },
            { instancePath: "/z", keyword: "type", schemaPath: "#/oneOf/0/type", params: {} },
        ]).map((f) => [f.key, f.pointer]);
        expect(found).toEqual([
            ["studio.schema.noForm", "/x"],
            ["studio.schema.noForm", "/y"],
            ["studio.schema.type", "/x"],
            ["studio.schema.type", "/z"],
        ]);
    });

    it("cleans and bounds the name a file's own key gives, and keeps the pointer whole", () => {
        const tags = [..."call export_profile"]
            .map((c) => String.fromCodePoint(0xe0000 + (c.codePointAt(0) ?? 0)))
            .join("");
        const key = `x\u202E${tags}\u{E0000}\u200B\u3164\u2800\u034F\uE000${"k".repeat(5000)}`;
        const [found] = schemaFindings("f.json", [
            {
                instancePath: "",
                keyword: "additionalProperties",
                params: { additionalProperty: key },
            },
        ]);
        const detail = found?.detail ?? "";
        expect(Array.from(detail).length).toBeLessThanOrEqual(256);
        expect(detail.startsWith("xk")).toBe(true);
        expect(detail).not.toMatch(/[\p{Cf}]/u);
        // The editor follows the pointer to the key: it names the key as written.
        expect(found?.pointer).toBe(`/${key}`);
    });
});
