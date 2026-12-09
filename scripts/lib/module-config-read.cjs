/*!
 * GeoLeaf — Reading what the code states about each `modules.<id>` block.
 * © 2026 Mattieu Pottier — MIT
 *
 * A module block has no JSON schema: `profile.schema.json` keeps each `modules.<id>` open.
 * What states its keys is the code — an in-core capability's `configSchema`, a plugin's
 * defaults table (`src/config.ts`, a root `const …DEFAULTS`). Two tools read them: the
 * configuration coverage gate, which derives the keys the inventory must list, and the
 * studio's descriptor generator, which takes types and defaults from them. Both read them
 * here, through the TypeScript AST, without executing a line of the core.
 *
 * Usage : const { readCapabilitySchemas, readPluginDefaults, moduleLeaves } = require("./lib/module-config-read.cjs");
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const registry = require("./packages.cjs");
const { readPropertyLiteral, readConstObjectLeaves } = require("./ts-decl-read.cjs");

/**
 * Every capability that declares a `configSchema`, by id.
 *
 * @param {{ tag?: string, throws?: boolean }} [opts]
 * @returns {Record<string, Record<string, any>>}
 */
function readCapabilitySchemas(opts = {}) {
    const dir = path.join(registry.byName("@geoleaf/core").absDir, "src", "capabilities");
    /** @type {Record<string, Record<string, any>>} */
    const out = {};
    for (const id of fs.readdirSync(dir).sort()) {
        const file = path.join(dir, id, `${id}-capability.ts`);
        if (!fs.existsSync(file) || !/\bconfigSchema:/.test(fs.readFileSync(file, "utf8")))
            continue;
        out[id] = /** @type {Record<string, any>} */ (
            readPropertyLiteral(file, "configSchema", opts)
        );
    }
    return out;
}

/**
 * Each plugin's defaults table, flattened to dotted paths. A plugin without one states its
 * defaults in prose only, and is listed with no table.
 *
 * @param {{ tag?: string, throws?: boolean }} [opts]
 * @returns {{ ids: string[], defaults: Record<string, Map<string, { kind: string, value?: unknown }>> }}
 */
function readPluginDefaults(opts = {}) {
    /** @type {Record<string, Map<string, { kind: string, value?: unknown }>>} */
    const defaults = {};
    const ids = [];
    for (const p of registry.plugins()) {
        ids.push(p.pluginName);
        const file = path.join(p.absDir, "src", "config.ts");
        if (!fs.existsSync(file) || !/DEFAULTS\b/.test(fs.readFileSync(file, "utf8"))) continue;
        defaults[p.pluginName] = readConstObjectLeaves(file, /DEFAULTS$/, opts).leaves;
    }
    return { ids: ids.sort(), defaults };
}

/**
 * The keys the code states for the module blocks, as `modules.<id>.<path>`: every leaf of a
 * capability's `configSchema` (an object with `properties` is followed, anything else — an
 * array, an open map — is one leaf), and every leaf of a plugin's defaults table.
 *
 * What this cannot see is an OPTIONAL plugin key with no default: it appears in no table.
 * Those stay listed by hand by the caller, each with its reason.
 *
 * @param {Record<string, Record<string, any>>} capabilities - From `readCapabilitySchemas`.
 * @param {Record<string, Map<string, unknown>>} pluginDefaults - From `readPluginDefaults`.
 * @returns {Set<string>}
 */
function moduleLeaves(capabilities, pluginDefaults) {
    const out = new Set();
    /** @param {Record<string, any>} props @param {string} prefix */
    const flatten = (props, prefix) => {
        for (const [key, node] of Object.entries(props)) {
            if (node && typeof node === "object" && node.properties) {
                flatten(node.properties, `${prefix}${key}.`);
            } else {
                out.add(`${prefix}${key}`);
            }
        }
    };
    for (const [id, schema] of Object.entries(capabilities)) flatten(schema, `modules.${id}.`);
    for (const [id, leaves] of Object.entries(pluginDefaults)) {
        for (const key of leaves.keys()) out.add(`modules.${id}.${key}`);
    }
    return out;
}

module.exports = { readCapabilitySchemas, readPluginDefaults, moduleLeaves };
