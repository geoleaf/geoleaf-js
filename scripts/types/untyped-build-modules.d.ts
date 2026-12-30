/*!
 * GeoLeaf — ambient types for the build plugins that publish none
 * © 2026 Mattieu Pottier — MIT License
 */

declare module "postcss-import" {
    import type { AcceptedPlugin } from "postcss";
    export default function postcssImport(options?: object): AcceptedPlugin;
}

declare module "rollup-plugin-istanbul" {
    import type { Plugin } from "rollup";
    export default function istanbul(options?: object): Plugin;
}
