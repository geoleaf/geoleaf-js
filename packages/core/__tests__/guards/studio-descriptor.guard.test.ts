/**
 * @file studio-descriptor.guard.test.ts
 * @description Guard test — the studio's settings descriptor is built from its sources by
 * rules that REFUSE a contradiction instead of choosing a side.
 *
 * Why this guard exists
 * ------------------------------------------------------------------------------------
 * The studio edits every parameter of a profile through forms generated from one
 * descriptor, and `verify:config-coverage` holds the committed descriptor equal to what
 * `scripts/gen-studio-descriptor.cjs` builds. That equality proves freshness, not the
 * rules: a builder that silently took the schema's type over the inventory's, or the
 * inventory's default over the code's, would stay fresh forever while shipping a form that
 * writes what the map does not read. These cases pin each rule on small, simulated sources,
 * in both directions — merged when the sources agree, refused when they do not.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const requireCjs = createRequire(import.meta.url);

interface Param {
    key: string;
    type: string;
    widget: string;
    default?: unknown;
    enum?: unknown[];
    choices?: unknown[];
    min?: number;
    max?: number;
    collection?: string;
    when?: Record<string, unknown[]>;
    help: string;
    status: string;
    live?: true;
    advanced?: true;
}

interface Descriptor {
    files: Record<string, Param[]>;
    modules: Record<string, { origin: string; params: Param[] }>;
    outside: string[];
}

interface Sources {
    records: Record<string, unknown>[];
    schemas: Record<string, unknown>;
    capabilities: Record<string, unknown>;
    pluginDefaults: Record<string, Map<string, { kind: string; value?: unknown }>>;
    plugins: string[];
    editorial: { live: string[]; advanced: string[]; help?: Record<string, string> };
}

const {
    buildDescriptor,
}: {
    buildDescriptor(src: Sources): { descriptor: Descriptor; errors: string[]; refused: string[] };
} = requireCjs("../../../../scripts/lib/studio-descriptor-build.cjs");
const {
    readPropertyLiteral,
}: {
    readPropertyLiteral(file: string, property: string, opts: { throws: boolean }): unknown;
} = requireCjs("../../../../scripts/lib/ts-decl-read.cjs");

let line = 0;

/** One inventory row, as `parseInventory` returns it. */
function row(
    family: string,
    fichier: string,
    key: string,
    type: string,
    defaut = "—",
    effet = "Effet"
): Record<string, unknown> {
    line += 1;
    return {
        family,
        familyLabel: "",
        fileGroup: "",
        archived: false,
        line,
        fichier: `\`${fichier}\``,
        cle: `\`${key}\``,
        type,
        valeurs: "",
        defaut,
        consommateur: "",
        statutRaw: "✅",
        status: { sym: "✅", key: "used", label: "utilisé" },
        effet,
        teste: "",
    };
}

const UI_SCHEMA = {
    type: "object",
    properties: {
        ui: {
            type: "object",
            properties: {
                theme: { type: "string", enum: ["light", "dark", "auto"] },
                zoomStep: { type: "number", minimum: 1, maximum: 4 },
            },
        },
    },
};

function sources(over: Partial<Sources> = {}): Sources {
    return {
        records: [],
        schemas: { "ui.schema.json": UI_SCHEMA },
        capabilities: {},
        pluginDefaults: {},
        plugins: ["measure"],
        editorial: { live: [], advanced: [] },
        ...over,
    };
}

function param(d: Descriptor, file: string, key: string): Param | undefined {
    return d.files[file]?.find((p) => p.key === key);
}

describe("descripteur du studio — fusion des sources", () => {
    it("prend type, valeurs et bornes au schéma, le défaut à l'inventaire", () => {
        const { descriptor, errors } = buildDescriptor(
            sources({
                records: [
                    row("B3", "ui.json", "ui.theme", "string", '`"auto"`'),
                    row("B3", "ui.json", "ui.zoomStep", "number", "`1`"),
                ],
            })
        );
        expect(errors).toEqual([]);
        expect(param(descriptor, "config/core/ui.json", "ui.theme")).toMatchObject({
            type: "string",
            widget: "dropdown",
            enum: ["light", "dark", "auto"],
            default: "auto",
        });
        expect(param(descriptor, "config/core/ui.json", "ui.zoomStep")).toMatchObject({
            widget: "number",
            min: 1,
            max: 4,
            default: 1,
        });
    });

    it("refuse un type que l'inventaire et le schéma ne partagent pas", () => {
        const { errors } = buildDescriptor(
            sources({ records: [row("B3", "ui.json", "ui.theme", "boolean")] })
        );
        expect(errors).toHaveLength(1);
        expect(errors[0]).toContain("`ui.theme`");
    });

    it("prend le défaut d'un module à sa table du code quand l'inventaire n'en écrit pas", () => {
        const defaults = new Map([["enabled", { kind: "lit", value: true }]]);
        const { descriptor, errors } = buildDescriptor(
            sources({
                records: [row("B7", "measure.json", "modules.measure.enabled", "boolean")],
                pluginDefaults: { measure: defaults },
            })
        );
        expect(errors).toEqual([]);
        expect(descriptor.modules.measure).toMatchObject({
            origin: "plugin",
            params: [{ key: "enabled", widget: "checkbox", default: true }],
        });
    });

    it("refuse un défaut écrit autrement à l'inventaire et dans le code", () => {
        const defaults = new Map([["enabled", { kind: "lit", value: true }]]);
        const { errors } = buildDescriptor(
            sources({
                records: [
                    row("B7", "measure.json", "modules.measure.enabled", "boolean", "`false`"),
                ],
                pluginDefaults: { measure: defaults },
            })
        );
        expect(errors).toHaveLength(1);
        expect(errors[0]).toMatch(/défaut false à l'inventaire, true dans le code/);
    });

    it("écarte une clé que le schéma de son fichier refuse, et garde une clé laissée au code", () => {
        const closed = {
            type: "object",
            properties: {
                ui: {
                    type: "object",
                    additionalProperties: false,
                    properties: { theme: { type: "string" }, extra: { type: "object" } },
                },
            },
        };
        const { descriptor, refused } = buildDescriptor(
            sources({
                schemas: { "ui.schema.json": closed },
                records: [
                    row("B3", "ui.json", "ui.retired", "string"),
                    row("B3", "ui.json", "ui.extra.free", "string"),
                    row("B3", "ui.json", "ui.theme", "string"),
                ],
            })
        );
        expect(refused).toEqual(["config/core/ui.json:ui.retired"]);
        expect(descriptor.files["config/core/ui.json"]?.map((p) => p.key)).toEqual([
            "ui.extra.free",
            "ui.theme",
        ]);
    });

    it("restreint une clé aux valeurs du discriminant de son objet qui l'acceptent", () => {
        const discriminated = {
            type: "object",
            properties: {
                ui: {
                    type: "object",
                    required: ["kind"],
                    properties: {
                        kind: { type: "string", enum: ["a", "b", "c"] },
                        onlyA: { type: "string" },
                        shared: { type: "string" },
                        box: { type: "object", properties: { n: { type: "number" } } },
                    },
                    allOf: [
                        {
                            if: { properties: { kind: { const: "b" } } },
                            then: { properties: { onlyA: false, box: false } },
                        },
                        {
                            if: { properties: { kind: { const: "c" } } },
                            then: { properties: { onlyA: false } },
                        },
                    ],
                },
            },
        };
        const { descriptor } = buildDescriptor(
            sources({
                schemas: { "ui.schema.json": discriminated },
                records: [
                    row("B3", "ui.json", "ui.kind", "string"),
                    row("B3", "ui.json", "ui.onlyA", "string"),
                    row("B3", "ui.json", "ui.shared", "string"),
                    row("B3", "ui.json", "ui.box.n", "number"),
                ],
            })
        );
        const file = "config/core/ui.json";
        expect(param(descriptor, file, "ui.onlyA")?.when).toEqual({ kind: ["a"] });
        // A nested key follows the key of the discriminated object it sits under.
        expect(param(descriptor, file, "ui.box.n")?.when).toEqual({ kind: ["a", "c"] });
        expect(param(descriptor, file, "ui.shared")?.when).toBeUndefined();
        expect(param(descriptor, file, "ui.kind")?.when).toBeUndefined();
    });

    it("ne restreint rien quand le discriminant n'est pas requis", () => {
        const optional = {
            type: "object",
            properties: {
                ui: {
                    type: "object",
                    properties: {
                        kind: { type: "string", enum: ["a", "b"] },
                        onlyA: { type: "string" },
                    },
                    allOf: [
                        {
                            if: { properties: { kind: { const: "b" } } },
                            then: { properties: { onlyA: false } },
                        },
                    ],
                },
            },
        };
        const { descriptor } = buildDescriptor(
            sources({
                schemas: { "ui.schema.json": optional },
                records: [row("B3", "ui.json", "ui.onlyA", "string")],
            })
        );
        expect(param(descriptor, "config/core/ui.json", "ui.onlyA")?.when).toBeUndefined();
    });

    it("range une ligne de `geoleaf.config.json` hors profil, sans champ", () => {
        const { descriptor } = buildDescriptor(
            sources({ records: [row("B1", "geoleaf.config.json", "debug", "boolean")] })
        );
        expect(descriptor.outside).toEqual(["geoleaf.config.json:debug"]);
        expect(Object.values(descriptor.files).flat()).toEqual([]);
    });
});

describe("descripteur du studio — aide montrée à l'intégrateur", () => {
    const helpOf = (effet: string): string | undefined =>
        param(
            buildDescriptor(
                sources({ records: [row("B3", "ui.json", "ui.theme", "string", "—", effet)] })
            ).descriptor,
            "config/core/ui.json",
            "ui.theme"
        )?.help;

    it("garde la phrase de tête, sans compteur, renvoi d'audit ni citation de fichier", () => {
        expect(
            helpOf("Thème initial (override couche, ANO-031 — note) ; 8/8 — détail `ui.ts:12`")
        ).toBe("Thème initial");
        expect(helpOf("Bascule `a ; b` du thème. Puis l'historique")).toBe(
            "Bascule `a ; b` du thème."
        );
    });

    it("ne laisse aucune parenthèse ouverte par la coupe", () => {
        expect(helpOf("Thème (clair — ou sombre, voir (RI) plus loin")).toBe("Thème");
    });

    it("ne montre rien pour une cellule qui ne fait que dater un correctif", () => {
        expect(helpOf("RÉSOLU (ANO-036, Archi S3) : ajoutée au schéma")).toBe("");
    });
});

describe("descripteur du studio — table éditoriale", () => {
    it("marque les clés qu'un motif désigne", () => {
        const { descriptor, errors } = buildDescriptor(
            sources({
                records: [
                    row("B3", "ui.json", "ui.theme", "string"),
                    row("B3", "ui.json", "ui.zoomStep", "number"),
                ],
                editorial: { live: ["config/core/ui.json:ui.theme"], advanced: ["*:*Step"] },
            })
        );
        expect(errors).toEqual([]);
        expect(param(descriptor, "config/core/ui.json", "ui.theme")).toMatchObject({ live: true });
        expect(param(descriptor, "config/core/ui.json", "ui.zoomStep")).toMatchObject({
            advanced: true,
        });
    });

    it("refuse une ligne qui ne désigne plus aucune clé", () => {
        const { errors } = buildDescriptor(
            sources({
                records: [row("B3", "ui.json", "ui.theme", "string")],
                editorial: { live: [], advanced: ["config/core/ui.json:ui.gone"] },
            })
        );
        expect(errors).toEqual([
            "table éditoriale : « config/core/ui.json:ui.gone » (advanced) ne désigne aucune clé.",
        ]);
    });
});

describe("descripteur du studio — clés d'élément tirées du schéma", () => {
    /** A collection the inventory names without its elements, its item described by the schema. */
    const LIST_SCHEMA = {
        type: "object",
        definitions: {
            column: {
                type: "object",
                properties: {
                    field: { type: "string", description: "The path. Read at load." },
                    kind: { type: "string", enum: ["a", "b"] },
                    shown: {
                        type: "object",
                        properties: { width: { type: "number", minimum: 0 } },
                    },
                    _comment: {},
                },
                // Constrains the properties beside it; never replaces them.
                anyOf: [{ required: ["field"] }, { required: ["kind"] }],
            },
            condition: {
                type: "object",
                properties: {
                    field: { type: "string" },
                    all: { type: "array", items: { $ref: "#/definitions/condition" } },
                },
            },
        },
        properties: {
            ui: {
                type: "object",
                properties: {
                    columns: { type: "array", items: { $ref: "#/definitions/column" } },
                    when: { type: "array", items: { $ref: "#/definitions/condition" } },
                },
            },
        },
    };
    const keys = (d: Descriptor) => d.files["config/core/ui.json"]!.map((p) => p.key);

    it("ajoute après la collection les clés de son élément, propriétés à côté d'un anyOf comprises", () => {
        const { descriptor, errors } = buildDescriptor(
            sources({
                records: [row("B3", "ui.json", "ui.columns", "array")],
                schemas: { "ui.schema.json": LIST_SCHEMA },
            })
        );
        expect(errors).toEqual([]);
        expect(keys(descriptor)).toEqual([
            "ui.columns",
            "ui.columns[].field",
            "ui.columns[].kind",
            "ui.columns[].shown.width",
        ]);
        expect(param(descriptor, "config/core/ui.json", "ui.columns[].kind")).toMatchObject({
            widget: "dropdown",
            enum: ["a", "b"],
            status: "used",
        });
        expect(param(descriptor, "config/core/ui.json", "ui.columns[].shown.width")).toMatchObject({
            widget: "number",
            min: 0,
        });
        expect(param(descriptor, "config/core/ui.json", "ui.columns[].field")?.help).toBe(
            "The path."
        );
    });

    it("prend l'aide française de la table éditoriale, et refuse une clé qui n'en a pas", () => {
        const build = (help: Record<string, string>) =>
            buildDescriptor(
                sources({
                    records: [row("B3", "ui.json", "ui.columns", "array")],
                    schemas: { "ui.schema.json": LIST_SCHEMA },
                    editorial: { live: [], advanced: [], help },
                })
            );
        const place = "config/core/ui.json";
        const french = { [`${place}:ui.columns[].field`]: "Le chemin." };
        const { descriptor, errors } = build(french);
        expect(errors).toEqual([]);
        expect(param(descriptor, place, "ui.columns[].field")?.help).toBe("Le chemin.");
        expect(build({}).errors).toEqual([expect.stringContaining("sans texte français")]);
        expect(build({ ...french, [`${place}:ui.gone`]: "x" }).errors).toEqual([
            expect.stringContaining("ne désigne aucune clé"),
        ]);
    });

    it("dit les valeurs qu'une liste admet", () => {
        const { descriptor } = buildDescriptor(
            sources({
                records: [row("B3", "ui.json", "ui.sides", "array")],
                schemas: {
                    "ui.schema.json": {
                        type: "object",
                        properties: {
                            ui: {
                                type: "object",
                                properties: {
                                    sides: {
                                        type: "array",
                                        items: { type: "string", enum: ["left", "right"] },
                                    },
                                },
                            },
                        },
                    },
                },
            })
        );
        expect(param(descriptor, "config/core/ui.json", "ui.sides")).toMatchObject({
            widget: "tags",
            choices: ["left", "right"],
        });
    });

    it("n'entre pas deux fois dans une définition récursive", () => {
        const { descriptor } = buildDescriptor(
            sources({
                records: [row("B3", "ui.json", "ui.when", "array")],
                schemas: { "ui.schema.json": LIST_SCHEMA },
            })
        );
        expect(keys(descriptor)).toEqual(["ui.when", "ui.when[].field"]);
    });

    it("ne touche pas une collection dont l'inventaire nomme déjà les éléments", () => {
        const { descriptor } = buildDescriptor(
            sources({
                records: [row("B3", "ui.json", "ui.columns[].field", "string")],
                schemas: { "ui.schema.json": LIST_SCHEMA },
            })
        );
        expect(keys(descriptor)).toEqual(["ui.columns", "ui.columns[].field"]);
    });

    it("marque une clé dérivée par la table éditoriale", () => {
        const { descriptor, errors } = buildDescriptor(
            sources({
                records: [row("B3", "ui.json", "ui.columns", "array")],
                schemas: { "ui.schema.json": LIST_SCHEMA },
                editorial: { live: [], advanced: ["config/core/ui.json:ui.columns[].shown*"] },
            })
        );
        expect(errors).toEqual([]);
        expect(param(descriptor, "config/core/ui.json", "ui.columns[].shown.width")).toMatchObject({
            advanced: true,
        });
    });
});

describe("lecture d'un `configSchema` par l'AST", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-descriptor-"));
    afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
    const write = (name: string, text: string): string => {
        const file = path.join(dir, name);
        fs.writeFileSync(file, text, "utf8");
        return file;
    };

    it("calcule les littéraux composés et garde le reste opaque", () => {
        const file = write(
            "plain.ts",
            [
                "const LIMIT = 250 * 1024;",
                "export const cap = {",
                "    configSchema: {",
                '        size: { type: "number", default: LIMIT },',
                '        label: { type: "string", description: "a" + "b" },',
                '        build: { type: "object", default: make() },',
                "    },",
                "};",
            ].join("\n")
        );
        expect(readPropertyLiteral(file, "configSchema", { throws: true })).toEqual({
            size: { type: "number", default: 256000 },
            label: { type: "string", description: "ab" },
            build: { type: "object", default: { $opaque: "make()" } },
        });
    });

    it("refuse un membre qu'il ne sait pas nommer", () => {
        const file = write(
            "spread.ts",
            "const base = {};\nexport const cap = { configSchema: { ...base } };\n"
        );
        expect(() => readPropertyLiteral(file, "configSchema", { throws: true })).toThrow(
            /ne sait pas nommer/
        );
    });

    it("refuse une propriété absente ou en double", () => {
        const file = write(
            "twice.ts",
            "export const a = { configSchema: {} };\nexport const b = { configSchema: {} };\n"
        );
        expect(() => readPropertyLiteral(file, "configSchema", { throws: true })).toThrow(
            /2 propriété\(s\)/
        );
    });
});
