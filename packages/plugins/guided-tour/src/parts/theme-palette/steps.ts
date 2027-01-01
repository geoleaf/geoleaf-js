/*!
 * @geoleaf-plugins/guided-tour — Accent colour
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The colour of the buttons.
 *
 * What the guided tour shows of `theme-palette`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Accent colour ». */
export const themePalette: TourPart = {
    id: "theme-palette",
    chapter: "settings",
    module: "theme-palette",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "choose", fn: "theme-palette.choice" }],
};
