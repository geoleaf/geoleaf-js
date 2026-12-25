/*!
 * @geoleaf-plugins/print — What is drawn on the page, legend aside
 *
 * The scale bar, the north arrow, the measure annotations, the title and the footer, brought
 * together as one file: none is needed before a page is composed. `layout-composer.ts` asks for it ahead of any page.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

export { drawAnnotations } from "./annotations-overlay.js";
export { drawNorthArrow } from "./north-arrow.js";
export { drawFooter, drawTitle } from "./page-texts.js";
export { drawScaleOverlay } from "./scale-overlay.js";
