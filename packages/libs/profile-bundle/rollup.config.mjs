/*!
 * @geoleaf/profile-bundle — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 */
import { pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

const pkg = readPackageJson(import.meta.url);

export default {
    input: "src/index.ts",
    output: {
        file: "dist/index.js",
        format: "es",
        sourcemap: true,
    },
    // No external deps: the assembly is pure, and it is read by a Node script (the deploy) and
    // inlined into a browser plugin (the studio) alike.
    external: [],
    plugins: pluginStack({ resolve: {}, minify: true, pkg }),
};
