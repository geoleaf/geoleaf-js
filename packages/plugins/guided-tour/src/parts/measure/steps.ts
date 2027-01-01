/*!
 * @geoleaf-plugins/guided-tour — Measure
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Distances, areas and circles.
 *
 * What the guided tour shows of `measure`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Measure ». */
export const measure: TourPart = {
    id: "measure",
    chapter: "tools",
    module: "measure",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "choose", opens: "measure.tool", mark: "tool.options" },
        { id: "draw", opens: "measure.tool", isOnMap: true },
    ],
};
