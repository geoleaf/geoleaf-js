/**
 * @tests config — keys the schemas accept and nothing reads
 *
 * Five keys were declared by the schemas without any reader. Removing them would refuse the
 * profiles that still carry them, so they stay ACCEPTED and are marked `deprecated`, with a
 * description that says they have no effect: an editor that reads the schema strikes them
 * through, and validation still passes. This is the non-blocking warning.
 *
 * The lock below fails when one of them loses its mark — and when one gains a reader, its mark
 * and its entry here go together.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import Ajv from "ajv";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

type Node = Record<string, unknown>;

function schemaOf(name: string): Node {
    const text = readFileSync(resolve(ROOT, "profiles/schemas", name), "utf8");
    const schema: Node = JSON.parse(text);
    delete schema["$id"];
    return schema;
}

/** Every schema node declaring a property named `key`, at any depth. */
function declarations(node: unknown, key: string, found: Node[] = []): Node[] {
    if (Array.isArray(node)) {
        for (const item of node) declarations(item, key, found);
        return found;
    }
    if (typeof node !== "object" || node === null) return found;
    for (const [name, value] of Object.entries(node)) {
        if (name === "properties" && typeof value === "object" && value !== null) {
            const declared: unknown = Reflect.get(value, key);
            if (typeof declared === "object" && declared !== null) found.push({ ...declared });
        }
        declarations(value, key, found);
    }
    return found;
}

const CASES: { schema: string; key: string; count: number }[] = [
    { schema: "layers.schema.json", key: "templateId", count: 1 },
    { schema: "basemaps.schema.json", key: "encoding", count: 1 },
    { schema: "themes.schema.json", key: "position", count: 2 },
];

describe("keys without a reader are deprecated, not removed", () => {
    it.each(CASES)("$schema — `$key` is marked deprecated and says it has no effect", (c) => {
        const found = declarations(schemaOf(c.schema), c.key);
        expect(found).toHaveLength(c.count);
        for (const declared of found) {
            expect(declared["deprecated"]).toBe(true);
            expect(String(declared["description"])).toMatch(/^No effect/);
        }
    });

    it.each(["format", "mappingFile"])("a layer's `data.%s` is marked deprecated", (key) => {
        const schema = schemaOf("layer-config.schema.json");
        const data = Reflect.get(Reflect.get(schema, "properties") ?? {}, "data");
        const declared: unknown = Reflect.get(Reflect.get(data ?? {}, "properties") ?? {}, key);
        expect(declared).toMatchObject({ deprecated: true });
        expect(String(Reflect.get(declared ?? {}, "description"))).toMatch(/^No effect/);
    });

    it("🛑 a profile that still carries them stays valid — and `templateId` is no longer required", () => {
        const ajv = new Ajv({ allErrors: true, strict: false });
        const themes = ajv.compile(schemaOf("themes.schema.json"));
        expect(
            themes({
                config: { secondaryThemes: { position: "top-map" } },
                themes: [{ id: "a" }],
            })
        ).toBe(true);

        const layers = schemaOf("layers.schema.json");
        const templates = declarations(layers, "layerTemplates")[0];
        const item = Reflect.get(templates ?? {}, "items");
        expect(Reflect.get(item ?? {}, "required")).toEqual(["template", "instances"]);
    });
});
