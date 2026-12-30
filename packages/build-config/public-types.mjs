/*!
 * @geoleaf/build-config — Public declarations only
 * © 2026 Mattieu Pottier — MIT License
 */

/**
 * A Rollup plugin that keeps, of the declaration files `@rollup/plugin-typescript` emits, only
 * those the package's `types` entry reaches.
 *
 * A package whose `exports` map exposes one entry can only be reached through it: the other
 * declarations are never read by a consumer, yet they ship in the tarball. When they import a
 * private workspace — a library bundled from its sources — they name a package that will never be
 * on the registry, which `scripts/check-shipped-specifiers.cjs` (SHIP-SPEC-02) refuses. Dropping
 * them ships exactly what an integrator can reach.
 *
 * The reach follows relative specifiers only — `from "./x.js"`, `import("./x.js")`, `/// <reference
 * path>` — since a bare one names another package. Place it AFTER the TypeScript plugin: its
 * `generateBundle` sees the declarations that plugin emitted.
 *
 * @param {string} entry - The entry declaration, relative to the output directory
 *   (`types/entry.d.ts` for `dist/types/entry.d.ts`).
 * @returns {import('rollup').Plugin}
 * @throws {Error} At build time, when the entry declaration was not emitted.
 */
export function publicTypesOnly(entry) {
    return {
        name: "geoleaf-public-types-only",
        generateBundle(_options, bundle) {
            const declarations = Object.keys(bundle).filter((name) => /\.d\.ts$/.test(name));
            if (!declarations.includes(entry)) {
                this.error(`publicTypesOnly: "${entry}" was not emitted — nothing to start from.`);
            }
            const reached = new Set();
            const pending = [entry];
            while (pending.length > 0) {
                const name = /** @type {string} */ (pending.pop());
                if (reached.has(name)) continue;
                reached.add(name);
                const asset = bundle[name];
                const text = asset && asset.type === "asset" ? String(asset.source) : "";
                for (const target of relativeTargets(name, text, declarations))
                    pending.push(target);
            }
            for (const name of Object.keys(bundle)) {
                const declaration = name.replace(/\.map$/, "");
                if (/\.d\.ts$/.test(declaration) && !reached.has(declaration)) delete bundle[name];
            }
        },
    };
}

/**
 * The declarations a declaration file names by a relative specifier.
 *
 * @param {string} from The declaration file.
 * @param {string} text Its content.
 * @param {string[]} declarations Every declaration file of the bundle.
 * @returns {string[]}
 */
function relativeTargets(from, text, declarations) {
    const dir = from.slice(0, from.lastIndexOf("/") + 1);
    const specifiers = [
        ...text.matchAll(/\bfrom\s+["'](\.{1,2}\/[^"']+)["']/g),
        ...text.matchAll(/\bimport\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g),
        ...text.matchAll(/\bimport\s+["'](\.{1,2}\/[^"']+)["']/g),
        ...text.matchAll(/<reference\s+path=["'](\.{1,2}\/[^"']+)["']/g),
    ].map((m) => /** @type {string} */ (m[1]));
    const out = [];
    for (const specifier of specifiers) {
        const base = normalize(dir + specifier).replace(/\.(d\.ts|ts|js|mjs)$/, "");
        const found = [`${base}.d.ts`, `${base}/index.d.ts`].find((c) => declarations.includes(c));
        if (found) out.push(found);
    }
    return out;
}

/**
 * Resolves the `.` and `..` segments of a relative path.
 *
 * @param {string} file
 * @returns {string}
 */
function normalize(file) {
    const parts = [];
    for (const part of file.split("/")) {
        if (part === "..") parts.pop();
        else if (part !== ".") parts.push(part);
    }
    return parts.join("/");
}
