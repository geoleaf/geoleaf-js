/*!
 * GeoLeaf — Building the studio's settings descriptor from its sources of truth.
 * © 2026 Mattieu Pottier — MIT
 *
 * The descriptor lists every parameter a profile file can carry, with what the studio needs
 * to render and write it: type, widget, default, admitted values, bounds, help, status, and
 * whether a change applies live or at reload. It is BUILT, never written by hand, from:
 *
 *   • the configuration inventory — one row per parameter: default, help, status, family;
 *   • the profile schemas — type, enumeration, bounds of the files that have one;
 *   • the capabilities' `configSchema` — the same for an in-core module's block;
 *   • the plugins' defaults tables — the default a plugin applies;
 *   • one editorial table — which keys apply live, which are advanced.
 *
 * This module is PURE: it receives the sources already read and returns the descriptor plus
 * the list of contradictions between them. A contradiction is an error of the sources, never
 * a choice of the builder — a default the inventory states differently from the code, a type
 * the inventory states differently from the schema, an editorial pattern that matches no key.
 *
 * Usage : const { buildDescriptor } = require("./lib/studio-descriptor-build.cjs");
 */

"use strict";

const { parseStated, canon } = require("./config-defaults-read.cjs");
const {
    splitKey,
    locate,
    refuses,
    elementKeys,
    whenOf,
} = require("./studio-descriptor-schema.cjs");

/**
 * @typedef {import("./config-inventory-read.cjs").InventoryRecord} InventoryRecord
 * @typedef {import("./studio-descriptor-schema.cjs").Located} Located
 * @typedef {{ live: string[], advanced: string[], help?: Record<string, string> }} Editorial
 * @typedef {{
 *   records: InventoryRecord[],
 *   schemas: Record<string, Record<string, any>>,
 *   capabilities: Record<string, Record<string, any>>,
 *   pluginDefaults: Record<string, Map<string, { kind: string, value?: unknown }>>,
 *   plugins: string[],
 *   editorial: Editorial
 * }} DescriptorSources
 * @typedef {{ key: string, type: string, widget: string, default?: unknown, enum?: unknown[],
 *   min?: number, max?: number, collection?: string, help: string, status: string,
 *   choices?: unknown[], when?: Record<string, unknown[]>, live?: true, advanced?: true }} Param
 * @typedef {{ target: string, schema?: string } | { module: string } | { outside: string }} Place
 */

/** Profile file targets and the schema that describes each. */
const TARGETS = {
    "profile.json": "profile.schema.json",
    "config/core/features.json": "features.schema.json",
    "config/core/ui.json": "ui.schema.json",
    "config/core/menu.json": "menu.schema.json",
    "config/core/basemaps.json": "basemaps.schema.json",
    "config/core/themes.json": "themes.schema.json",
    "config/core/layers.json": "layers.schema.json",
    "config/core/mapping.json": "mapping.schema.json",
    "layers/<id>/<id>_config.json": "layer-config.schema.json",
    "layers/<id>/styles/<style>.json": "style.schema.json",
};

/** Inventory file names of the core files, by family. */
const CORE_FILES = /^(features|ui|menu|basemaps|themes|layers|mapping)\.json$/;

/**
 * Where an inventory row lives in a profile, or that it lives outside one.
 *
 * @param {InventoryRecord} r
 * @returns {Place}
 */
function placeOf(r) {
    const key = unticked(r.cle);
    const file = r.fichier.replace(/\\/g, "").replace(/`/g, "").trim();
    if (file === "geoleaf.config.json") return { outside: `${file}:${key}` };
    if (r.family === "B7" && key.startsWith("modules.")) {
        return { module: key.split(".")[1] };
    }
    if (file === "profile.json") return { target: "profile.json" };
    if (r.family === "B5" && file !== "layers.json")
        return { target: "layers/<id>/<id>_config.json" };
    if (r.family === "B6") return { target: "layers/<id>/styles/<style>.json" };
    if (CORE_FILES.test(file)) return { target: `config/core/${file}` };
    return { outside: `${file}:${key}` };
}

/**
 * @param {string} cell - A key cell, backtick-wrapped.
 * @returns {string}
 */
function unticked(cell) {
    return cell.replace(/^`|`$/g, "").trim();
}

/**
 * The JSON types an inventory `Type` cell names, `T[]` read as `array`.
 *
 * @param {string} cell
 * @returns {string[]}
 */
function inventoryTypes(cell) {
    const t = cell.toLowerCase();
    const found = new Set();
    if (/\w+\[\]/.test(t) || /\barray\b/.test(t)) found.add("array");
    for (const m of t
        .replace(/\w+\[\]/g, "")
        .matchAll(/\b(boolean|string|number|integer|object)\b/g)) {
        found.add(m[1] === "integer" ? "number" : m[1]);
    }
    return [...found];
}

/**
 * @param {string[]} types
 * @returns {string}
 */
function primaryType(types) {
    const t = types.map((x) => (x === "integer" ? "number" : x));
    if (t.length === 1) return t[0];
    if (t.length === 0) return "unknown";
    return "polymorphic";
}

/**
 * The widget that edits a parameter. A collection's elements are edited through their own
 * keys; JSON is the fallback for anything polymorphic or unstructured.
 *
 * @param {string} key
 * @param {string} type
 * @param {Located | null} at
 * @returns {string}
 */
function widgetOf(key, type, at) {
    const leaf =
        key
            .split(/[.[\]]/)
            .filter(Boolean)
            .pop() || "";
    if (at?.collection) return "collection";
    if (type === "boolean") return "checkbox";
    if (at?.enum && at.enum.every((v) => typeof v === "string")) return "dropdown";
    if (type === "number") return "number";
    if (type === "string") {
        if (/colou?r$/i.test(leaf)) return "color";
        if (/(url|endpoint)$/i.test(leaf)) return "url";
        return "text";
    }
    if (type === "array" && at?.items?.length === 1 && at.items[0] === "string") return "tags";
    return "json";
}

/**
 * What the schema (or the capability's `configSchema`) states about a row, if anything.
 *
 * @param {Place} place
 * @param {string[]} segments
 * @param {DescriptorSources} src
 * @returns {Located | null}
 */
function schemaFacts(place, segments, src) {
    if ("target" in place) return locate(src.schemas[TARGETS[place.target]], segments);
    if ("module" in place) {
        const cs = src.capabilities[place.module];
        if (!cs) return null;
        return locate({ type: "object", properties: cs }, segments.slice(2));
    }
    return null;
}

/**
 * The default a key states in the code, for a module: the capability's `configSchema`, or the
 * plugin's defaults table. `undefined` when the code states none, or one the reader cannot read.
 *
 * @param {Place} place
 * @param {string} key
 * @param {DescriptorSources} src
 * @returns {{ value: unknown } | undefined}
 */
function codeDefault(place, key, src) {
    if (!("module" in place)) return undefined;
    const rel = key.split(".").slice(2).join(".");
    const cs = src.capabilities[place.module];
    if (cs) {
        const node = rel.split(".").reduce((n, seg) => n?.properties?.[seg] ?? n?.[seg], {
            properties: cs,
        });
        const d = node?.default;
        return d !== undefined && !(d && typeof d === "object" && "$opaque" in d)
            ? { value: d }
            : undefined;
    }
    const leaf = src.pluginDefaults[place.module]?.get(rel);
    return leaf?.kind === "lit" ? { value: leaf.value } : undefined;
}

/**
 * Builds one parameter, and records every contradiction between its sources.
 *
 * @param {InventoryRecord} r
 * @param {Place} place
 * @param {DescriptorSources} src
 * @param {string[]} errors
 * @returns {Param}
 */
function buildParam(r, place, src, errors) {
    const key = unticked(r.cle);
    const where = `inventaire l.${r.line} \`${key}\``;
    const at = schemaFacts(place, splitKey(key), src);
    const declared = inventoryTypes(r.type);
    const known = at && at.types.length ? at.types : declared;
    const type = primaryType(known);
    if (at && at.types.length && declared.length && !typesAgree(at.types, declared)) {
        errors.push(
            `${where} : type ${declared.join("|")} à l'inventaire, ${at.types.join("|")} au schéma.`
        );
    }
    /** @type {Param} */
    const p = {
        key,
        type,
        widget: widgetOf(key, type, at),
        help: helpText(r.effet),
        status: r.status.key,
    };
    const stated = parseStated(r.defaut);
    const code = codeDefault(place, key, src);
    if (stated.kind === "lit") p.default = stated.value;
    else if (code) p.default = code.value;
    if (stated.kind === "lit" && code && canon(stated.value) !== canon(code.value)) {
        errors.push(
            `${where} : défaut ${canon(stated.value)} à l'inventaire, ${canon(code.value)} dans le code.`
        );
    }
    if (at?.enum) p.enum = at.enum;
    if (at?.choices) p.choices = at.choices;
    if (at?.min !== undefined) p.min = at.min;
    if (at?.max !== undefined) p.max = at.max;
    if (at?.collection) p.collection = at.collection;
    // The values of its object's discriminant under which the schema accepts the key: a form
    // shows it only then, rather than offer a key the profile could not carry.
    const when =
        "target" in place ? whenOf(src.schemas[TARGETS[place.target]], splitKey(key)) : null;
    if (when) p.when = when;
    return p;
}

/**
 * @param {string[]} schema
 * @param {string[]} inventory
 * @returns {boolean}
 */
function typesAgree(schema, inventory) {
    if (schema.includes("polymorphic")) return true;
    const norm = (/** @type {string} */ t) => (t === "integer" ? "number" : t);
    return schema.some((t) => inventory.includes(norm(t)));
}

/**
 * The inventory's « Effet observable », reduced to what an integrator reads beside a field:
 * its LEADING clause, as plain text. The cell is maintainer prose — profile counts (`; 8/8`),
 * audit references (`ANO-031`), `file.ts:12` citations, the history of a fix — and the studio
 * shows none of it; the whole cell stays in the public configuration reference. The clause
 * ends at the first ` ; `, ` — ` or `. ` met outside parentheses and code spans, so a cut
 * never leaves one open. Emphasis marks are dropped, code spans kept as written (the studio
 * renders text, never markup).
 *
 * @param {string} cell
 * @returns {string}
 */
function helpText(cell) {
    const plain = cell
        .replace(/\*\*/g, "")
        .replace(/<br\s*\/?>/gi, " ")
        // Maintainer marks: a parenthesis citing an audit item, a sprint or a profile count.
        .replace(/\s*\([^()]*(?:\bANO-\d+|\bS\d+\b|\d+\/\d+)[^()]*\)/g, "")
        .replace(/\s*;\s*\d+\/\d+\b/g, "")
        .replace(/`[^`]*\.(?:ts|js|cjs|mjs|json):\d[^`]*`/g, "")
        .replace(/^RÉSOLU\s*:?\s*/, "")
        .replace(/^ANO-\d+\s+[A-ZÉ]+\b[^:]*:\s*/, "")
        .replace(/\s*→\s*(?:ANO-\d+|cleanup|B\d)\b.*$/, "")
        .replace(/\s*\d+\/\d+\s+profils?\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
    const head = closeParens(leadingClause(plain))
        .replace(/\s+/g, " ")
        .replace(/[\s,;:—-]+$/, "")
        .replace(/\s+(?:mais|et|ou)$/, "");
    // A cell that only records a fix (« ajoutée au schéma », « — clé morte retirée ») says
    // nothing to an integrator: no help rather than a changelog line.
    return /^(?:—|ANO-\d+|[a-zé]+ (?:au|de) |défaut .* ajouté)/.test(head) ? "" : head;
}

/**
 * Cuts a text before its first parenthesis left open — a clause cut inside one.
 *
 * @param {string} text
 * @returns {string}
 */
function closeParens(text) {
    const open = [];
    for (let i = 0; i < text.length; i++) {
        if (text[i] === "(") open.push(i);
        else if (text[i] === ")") open.pop();
    }
    return open.length ? text.slice(0, open[0]).trim() : text;
}

/**
 * The text up to the first clause break at depth zero.
 *
 * @param {string} text
 * @returns {string}
 */
function leadingClause(text) {
    let depth = 0;
    let code = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === "`") code = !code;
        if (code) continue;
        if (c === "(") depth++;
        else if (c === ")") depth = Math.max(0, depth - 1);
        else if (depth === 0 && /^(?: ; | — |\. )/.test(text.slice(i - (c === "." ? 0 : 1)))) {
            return text.slice(0, c === "." ? i + 1 : i - 1);
        }
    }
    return text;
}

/**
 * Turns an editorial pattern into a matcher over `<place>:<key>`; `*` matches any run.
 *
 * @param {string} pattern
 * @returns {RegExp}
 */
function globOf(pattern) {
    const body = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    return new RegExp(`^${body}$`);
}

/**
 * Applies the editorial table: marks live and advanced keys, and reports a pattern that
 * matches no key — an editorial line outliving its key is the drift this table can suffer.
 *
 * @param {{ id: string, param: Param }[]} all
 * @param {Editorial} editorial
 * @param {string[]} errors
 */
function applyEditorial(all, editorial, errors) {
    for (const [flag, patterns] of /** @type {const} */ ([
        ["live", editorial.live],
        ["advanced", editorial.advanced],
    ])) {
        for (const pattern of patterns) {
            const re = globOf(pattern);
            const hits = all.filter((x) => re.test(`${x.id}:${x.param.key}`));
            if (!hits.length)
                errors.push(`table éditoriale : « ${pattern} » (${flag}) ne désigne aucune clé.`);
            for (const h of hits) h.param[flag] = true;
        }
    }
}

/**
 * Replaces the helps read from a schema by the editorial table's. A schema's descriptions are in
 * English, an inventory's effects in French: a key described by its schema alone, and left out of
 * the table, would show an English sentence in a French form.
 *
 * @param {{ id: string, param: Param }[]} all
 * @param {Record<string, string>} helps - French helps, by `<place>:<key>`.
 * @param {ReadonlySet<Param>} fromSchema - The parameters whose help is a schema's description.
 * @param {string[]} errors
 */
function applyHelps(all, helps, fromSchema, errors) {
    const byKey = new Map(all.map((x) => [`${x.id}:${x.param.key}`, x.param]));
    for (const [key, help] of Object.entries(helps)) {
        const param = byKey.get(key);
        if (param) param.help = help;
        else errors.push(`table éditoriale : « ${key} » (help) ne désigne aucune clé.`);
    }
    for (const [key, param] of byKey) {
        if (fromSchema.has(param) && param.help && !(key in helps))
            errors.push(
                `table éditoriale : « ${key} » n'a que l'aide de son schéma, sans texte français.`
            );
    }
}

/**
 * Adds, before its first element key, a parameter for every collection the inventory names only
 * through its elements (`basemaps[].label` with no `basemaps` row): the form needs to know it
 * edits a list or a keyed map before it can add an element.
 *
 * @param {Param[]} list - The parameters of one schema-described file, in inventory order.
 * @param {Record<string, any>} schema
 * @returns {Param[]}
 */
function withCollections(list, schema) {
    const known = new Set(list.map((p) => p.key));
    /** @type {Param[]} */
    const out = [];
    for (const p of list) {
        for (let i = p.key.indexOf("[]"); i >= 0; i = p.key.indexOf("[]", i + 2)) {
            const prefix = p.key.slice(0, i);
            if (known.has(prefix)) continue;
            known.add(prefix);
            const at = locate(schema, splitKey(prefix));
            if (!at?.collection) continue;
            const type = at.collection === "list" ? "array" : "object";
            out.push({
                key: prefix,
                type,
                widget: "collection",
                collection: at.collection,
                help: "",
                status: "used",
            });
        }
        out.push(p);
    }
    return out;
}

/**
 * Adds, after a collection the inventory names WITHOUT its elements' keys (`table.columns`,
 * `attributes.fields` — the inventory deliberately stops at the array, the schema holds the
 * item), the keys the schema declares for one element. Without them the form would draw each
 * element empty, editable only by removing it. Their help is the schema's description until the
 * editorial table gives the French one; their status is the collection's.
 *
 * @param {Param[]} list - The parameters of one file or module, collections already added.
 * @param {Record<string, any>} schema - Its schema, keys relative to the same root.
 * @returns {Param[]}
 */
function withElementKeys(list, schema) {
    /** @type {Param[]} */
    const out = [];
    for (const p of list) {
        out.push(p);
        if (p.widget !== "collection") continue;
        if (list.some((o) => o.key.startsWith(`${p.key}[]`))) continue;
        for (const leaf of elementKeys(schema, splitKey(p.key))) {
            const key = `${p.key}[].${leaf.key}`;
            const at = locate(schema, splitKey(key));
            if (!at) continue;
            const type = primaryType(at.types);
            /** @type {Param} */
            const param = {
                key,
                type,
                widget: widgetOf(key, type, at),
                help: helpText(leaf.description),
                status: p.status,
            };
            if (at.enum) param.enum = at.enum;
            if (at.choices) param.choices = at.choices;
            if (at.min !== undefined) param.min = at.min;
            if (at.max !== undefined) param.max = at.max;
            if (at.collection) param.collection = at.collection;
            out.push(param);
        }
    }
    return out;
}

/**
 * Builds the descriptor. Rows of a migration archive are not live keys and are skipped, and so
 * are the keys the schema of their file refuses.
 *
 * @param {DescriptorSources} src
 * @returns {{ descriptor: { files: Record<string, Param[]>,
 *   modules: Record<string, { origin: string, params: Param[] }>, outside: string[] },
 *   errors: string[], refused: string[] }} `refused` names the keys a file's schema refuses,
 *   left out of the descriptor.
 */
function buildDescriptor(src) {
    /** @type {string[]} */
    const errors = [];
    /** @type {Record<string, Param[]>} */
    const files = Object.fromEntries(Object.keys(TARGETS).map((t) => [t, []]));
    /** @type {Record<string, { origin: string, params: Param[] }>} */
    const modules = {};
    /** @type {string[]} */
    const outside = [];
    /** @type {string[]} */
    const refused = [];
    for (const r of src.records) {
        if (r.archived) continue;
        const place = placeOf(r);
        if ("outside" in place) {
            outside.push(place.outside);
            continue;
        }
        if (
            "target" in place &&
            refuses(src.schemas[TARGETS[place.target]], splitKey(unticked(r.cle)))
        ) {
            // A key the file's schema refuses (a retired or code-only key the inventory keeps
            // for its history) gets no field: writing it would make the profile invalid.
            refused.push(`${place.target}:${unticked(r.cle)}`);
            continue;
        }
        const param = buildParam(r, place, src, errors);
        if ("target" in place) {
            files[place.target].push(param);
        } else {
            const m = (modules[place.module] ??= {
                origin: originOf(place.module, src),
                params: [],
            });
            param.key = param.key.split(".").slice(2).join(".");
            m.params.push(param);
        }
    }
    for (const [target, list] of Object.entries(files)) {
        const schema = src.schemas[TARGETS[target]];
        files[target] = withElementKeys(withCollections(list, schema), schema);
    }
    for (const [id, m] of Object.entries(modules)) {
        const cs = src.capabilities[id];
        if (cs) m.params = withElementKeys(m.params, { type: "object", properties: cs });
    }
    // Applied once every key exists, the ones derived from a schema included.
    const all = [
        ...Object.entries(files).flatMap(([id, list]) => list.map((param) => ({ id, param }))),
        ...Object.entries(modules).flatMap(([id, m]) =>
            m.params.map((param) => ({ id: `modules/${id}`, param }))
        ),
    ];
    applyEditorial(all, src.editorial, errors);
    if (src.editorial.help) {
        const named = new Set(src.records.map((r) => unticked(r.cle)));
        const fromSchema = new Set(
            all
                .filter(({ id, param }) => {
                    const key = id.startsWith("modules/")
                        ? `modules.${id.slice("modules/".length)}.${param.key}`
                        : param.key;
                    return !named.has(key);
                })
                .map(({ param }) => param)
        );
        applyHelps(all, src.editorial.help, fromSchema, errors);
    }
    return { descriptor: { files, modules: sortKeys(modules), outside }, errors, refused };
}

/**
 * @param {string} id
 * @param {DescriptorSources} src
 * @returns {string}
 */
function originOf(id, src) {
    if (src.capabilities[id]) return "capability";
    return src.plugins.includes(id) ? "plugin" : "other";
}

/**
 * @template T
 * @param {Record<string, T>} obj
 * @returns {Record<string, T>}
 */
function sortKeys(obj) {
    return Object.fromEntries(
        Object.keys(obj)
            .sort()
            .map((k) => [k, obj[k]])
    );
}

/**
 * Serialises the descriptor one parameter per line: diffable, and short enough to read.
 *
 * @param {ReturnType<typeof buildDescriptor>["descriptor"]} d
 * @returns {string}
 */
function serialise(d) {
    const params = (/** @type {Param[]} */ list) =>
        list.length
            ? `[\n${list.map((p) => `      ${JSON.stringify(p)}`).join(",\n")}\n    ]`
            : "[]";
    const files = Object.entries(d.files).map(
        ([t, list]) => `    ${JSON.stringify(t)}: ${params(list)}`
    );
    const modules = Object.entries(d.modules).map(
        ([id, m]) =>
            `    ${JSON.stringify(id)}: {\n      "origin": ${JSON.stringify(m.origin)},\n      "params": ${params(m.params)}\n    }`
    );
    return [
        "{",
        '  "format": 1,',
        `  "files": {\n${files.join(",\n")}\n  },`,
        `  "modules": {\n${modules.join(",\n")}\n  },`,
        `  "outside": ${JSON.stringify(d.outside)}`,
        "}",
        "",
    ].join("\n");
}

module.exports = { TARGETS, buildDescriptor, serialise, inventoryTypes, placeOf };
