/*!
 * @geoleaf/mcp — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { readFileSync } from "node:fs";
import { builtinModules } from "node:module";

import { publicTypesOnly } from "@geoleaf/build-config/public-types.mjs";
import { pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

import { profileValidators } from "@geoleaf/profile-kit/tools/validators";

const pkg = readPackageJson(import.meta.url);

/** Node built-ins, bare and `node:`-prefixed: the server runs under Node and never bundles them. */
const NODE_BUILTINS = new Set([...builtinModules, ...builtinModules.map((m) => `node:${m}`)]);

/** The runtime dependencies the manifest declares stay imports, resolved by npm at install. */
const RUNTIME_DEPS = Object.keys(pkg.dependencies ?? {});

/**
 * The documents the server serves, by the name it reads them under: the reference documents of
 * this GeoLeaf version and the package's own rules. Copied at every build, never by hand; the
 * turbo task of this package lists the same sources as inputs.
 */
const RESOURCES = {
    "GEOLEAF-JS_GUIDE_CONFIGURATIONS_COMPLET.md":
        "../../docs/reference/GEOLEAF-JS_GUIDE_CONFIGURATIONS_COMPLET.md",
    "PROFILE_SCHEMA_REFERENCE.md": "../../docs/reference/PROFILE_SCHEMA_REFERENCE.md",
    "CARTOGRAPHIC_RULES.md": "docs/CARTOGRAPHIC_RULES.md",
    "SOURCES_GUIDE.md": "docs/SOURCES_GUIDE.md",
};

/**
 * Emits every document of {@link RESOURCES} into `dist/resources/`; a missing one fails the build.
 * @returns {import("rollup").Plugin}
 */
function copyResources() {
    return {
        name: "geoleaf-mcp-resources",
        generateBundle() {
            for (const [name, source] of Object.entries(RESOURCES)) {
                this.emitFile({
                    type: "asset",
                    fileName: `resources/${name}`,
                    source: readFileSync(new URL(source, import.meta.url), "utf8"),
                });
            }
        },
    };
}

/**
 * The static files copied next to the page scripts: the preview page's, and the style sheet of
 * the page an exported site opens on (its `index.html` is written at each export).
 */
const PAGE_FILES = ["index.html", "page.css", "site.css"];

/**
 * Emits {@link PAGE_FILES} into `dist/preview/`; a missing one fails the build.
 * @returns {import("rollup").Plugin}
 */
function copyPageFiles() {
    return {
        name: "geoleaf-mcp-preview-page",
        generateBundle() {
            for (const name of PAGE_FILES) {
                this.emitFile({
                    type: "asset",
                    fileName: name,
                    source: readFileSync(
                        new URL(`src/preview/page/${name}`, import.meta.url),
                        "utf8"
                    ),
                });
            }
        },
    };
}

/**
 * The preview page: a script for the user's browser, built apart from the server — its own
 * compiler settings (the DOM, no Node), no declaration files. It loads the engine, the core and
 * the plugins at run time, from the paths the preview server serves: those imports stay as
 * written.
 */
const pageConfig = {
    input: "src/preview/page/page.ts",
    output: { file: "dist/preview/page.js", format: "es", sourcemap: true },
    /** @param {string} id */
    external: (id) => /^\/(?:engine|core|plugins)\//.test(id),
    plugins: [
        ...pluginStack({
            resolve: {},
            version: pkg.version,
            pkg,
            typescript: { tsconfig: "./src/preview/page/tsconfig.json" },
            minify: false,
        }),
        copyPageFiles(),
    ],
};

/**
 * The page of an exported site: the script `export_profile` copies into a site, built like the
 * preview page's. No source map — the folder it is copied into holds none — and no import of the
 * preview page: what it loads is named at run time, from its own address.
 */
const sitePageConfig = {
    input: "src/preview/page/site.ts",
    output: { file: "dist/preview/site.js", format: "es", sourcemap: false },
    plugins: pluginStack({
        resolve: {},
        version: pkg.version,
        pkg,
        typescript: { tsconfig: "./src/preview/page/tsconfig.json" },
        minify: false,
    }),
};

const serverConfig = {
    // Two entries: the command a client launches, and the module an embedder imports. The
    // executable is `bin/geoleaf-mcp.js`, written by hand: a hashbang must be the first line, and
    // the licence banner is set at the head of every chunk after the last render hook.
    input: { cli: "src/cli.ts", index: "src/index.ts" },
    output: {
        dir: "dist",
        format: "es",
        sourcemap: true,
        entryFileNames: "[name].js",
        chunkFileNames: "mcp.[name]-[hash].js",
    },
    /** @param {string} id */
    external: (id) =>
        NODE_BUILTINS.has(id) || RUNTIME_DEPS.some((dep) => id === dep || id.startsWith(`${dep}/`)),
    plugins: [
        // First: the profile schemas, compiled into `virtual:profile-kit-validators` — the
        // server validates with the same compiled functions the studio and `validate:profiles` run.
        profileValidators(),
        ...pluginStack({
            resolve: { preferBuiltins: true },
            commonjs: true,
            json: true,
            version: pkg.version,
            pkg,
            typescript: { compilerOptions: { paths: {} } },
            // The private libraries are inlined from their sources: the published package names
            // none of them.
            fromSource: ["@geoleaf/profile-bundle", "@geoleaf/profile-kit"],
            // Not minified: a server's stack trace is read by the person who launched it.
            minify: false,
        }),
        publicTypesOnly("types/index.d.ts"),
        copyResources(),
    ],
};

export default [serverConfig, pageConfig, sitePageConfig];
