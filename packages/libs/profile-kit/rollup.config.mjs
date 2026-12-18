/*!
 * @geoleaf/profile-kit — Rollup Config
 * © 2026 Mattieu Pottier — MIT License
 */
import { pluginStack, readPackageJson } from "@geoleaf/build-config/rollup.mjs";

import { profileValidators } from "./tools/validators.mjs";

const pkg = readPackageJson(import.meta.url);

export default {
    input: "src/index.ts",
    // A directory, not a file: the descriptor and the compiled validators are loaded by
    // `import()`, and stay chunks of their own. The studio does not read this output — it bundles
    // the sources (`fromSource`), which is what keeps its own lazy chunks.
    output: {
        dir: "dist",
        format: "es",
        sourcemap: true,
        entryFileNames: "index.js",
        chunkFileNames: "profile-kit.[name]-[hash].js",
    },
    // No external deps: the logic is pure, and the profile bundle assembly is bundled from its
    // sources, as every consumer of the kit does.
    external: [],
    plugins: [
        profileValidators(),
        ...pluginStack({
            resolve: { preferBuiltins: false },
            commonjs: true,
            json: true,
            fromSource: ["@geoleaf/profile-bundle"],
            minify: true,
            pkg,
        }),
    ],
};
