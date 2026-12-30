/*!
 * @geoleaf/profile-kit — profile validators, compiled at build time
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A build plugin (Rollup and Vitest alike) that serves the module `virtual:profile-kit-validators`:
 * the JSON Schemas of a profile, compiled by AJV into plain validation functions.
 *
 * Compiled at build time, never committed: the schemas under `profiles/schemas/` are the only
 * source, so the validators the editors run cannot drift from the ones `validate:profiles` runs —
 * same schemas, same AJV options. An editor in a browser never compiles a schema: compiling needs
 * `new Function`, which its content security policy refuses.
 *
 * The module exports one function per profile schema, named in camelCase (`layerConfig` for
 * `layer-config.schema.json`). The root configuration of the application is not a profile file
 * and is left out.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ajvModule from "ajv";
import standaloneModule from "ajv/dist/standalone/index.js";

/**
 * The function of a CommonJS module, which Node gives as its `default` export and a bundler as the
 * module itself.
 *
 * @template T
 * @param {T} module
 * @returns {T}
 */
const unwrap = (module) => /** @type {{ default?: T }} */ (module).default ?? module;

const Ajv = unwrap(ajvModule);
const standalone = unwrap(standaloneModule);

/** The module id the editors import. */
const VIRTUAL_ID = "virtual:profile-kit-validators";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

/** The schemas of the profile files, relative to this file. */
const SCHEMAS_DIR = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../../../profiles/schemas"
);

/** Schemas that describe no file of a profile. */
const NOT_PROFILE_FILES = new Set(["geoleaf-config"]);

/**
 * AJV's standalone code still requires one runtime helper, which a browser bundle of an ES module
 * cannot resolve: the `require()` becomes an import of the very module, so the bundle carries it
 * from `node_modules/ajv` — and the third-party licence file names it, by construction. Node and
 * the bundler's CommonJS plugin give a CommonJS default export differently: both are accepted.
 */
const UCS2LENGTH_REQUIRE = 'require("ajv/dist/runtime/ucs2length").default';
const UCS2LENGTH_IMPORT =
    'import __glUcs2length from "ajv/dist/runtime/ucs2length.js";\n' +
    'const __glUcs2 = typeof __glUcs2length === "function" ? __glUcs2length : __glUcs2length.default;\n';

/**
 * A schema as text, without its descriptions: they judge nothing, and AJV carries a schema whole as
 * soon as an error names a part of it. The editors read them in the parameters' descriptor. A
 * PROPERTY named `description` is an object, and stays.
 *
 * @param {string} file
 */
const readSchema = (file) =>
    JSON.parse(fs.readFileSync(file, "utf-8"), (key, value) =>
        key === "description" && typeof value === "string" ? undefined : value
    );

/** @param {string} id */
const camel = (id) => id.replace(/-([a-z])/g, (dashed) => dashed.slice(1).toUpperCase());

/**
 * Compiles the profile schemas into the source of an ES module.
 *
 * @param {string} [schemasDir] - Where the `*.schema.json` files are.
 * @returns {{ code: string, files: string[] }} The module source, and the schema files read.
 * @throws {Error} When AJV leaves a `require()` this function does not know how to rewrite.
 */
export function compileValidators(schemasDir = SCHEMAS_DIR) {
    // The options of `scripts/validate-profiles.cjs`: one judgment for both.
    const ajv = new Ajv({
        allErrors: true,
        allowUnionTypes: true,
        strict: true,
        code: { source: true, esm: true },
    });
    /** @type {Record<string, string>} */
    const exports = {};
    const files = [];
    for (const name of fs.readdirSync(schemasDir).sort()) {
        if (!name.endsWith(".schema.json")) continue;
        const id = name.slice(0, -".schema.json".length);
        if (NOT_PROFILE_FILES.has(id)) continue;
        const file = path.join(schemasDir, name);
        files.push(file);
        ajv.addSchema(readSchema(file), id);
        exports[camel(id)] = id;
    }
    const emitted = standalone(ajv, exports);
    const code = emitted.includes(UCS2LENGTH_REQUIRE)
        ? UCS2LENGTH_IMPORT + emitted.split(UCS2LENGTH_REQUIRE).join("__glUcs2")
        : emitted;
    if (code.includes("require(")) {
        throw new Error("profile validators: AJV emitted a require() this build does not rewrite");
    }
    return { code, files };
}

/**
 * The build plugin serving `virtual:profile-kit-validators`.
 *
 * @returns {import("rollup").Plugin} A plugin Rollup and Vitest both accept.
 */
export function profileValidators() {
    return {
        name: "profile-kit-validators",
        resolveId(id) {
            return id === VIRTUAL_ID ? RESOLVED_ID : null;
        },
        load(id) {
            if (id !== RESOLVED_ID) return null;
            const { code, files } = compileValidators();
            // Rebuild in watch mode when a schema changes.
            for (const file of files) this.addWatchFile?.(file);
            return code;
        },
    };
}
