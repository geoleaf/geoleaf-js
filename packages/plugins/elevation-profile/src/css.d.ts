/*!
 * @geoleaf-plugins/elevation-profile — CSS module declarations
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// A `*.lazy.css` sheet is a string its owner adopts; a plain one injects itself. The lazy pattern
// must stay FIRST: TypeScript keeps the first of two patterns with the same prefix.
declare module "*.lazy.css" {
    const css: string;
    export default css;
}
declare module "*.css" {}
