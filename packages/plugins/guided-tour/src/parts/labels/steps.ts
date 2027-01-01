/*!
 * @geoleaf-plugins/guided-tour — Labels
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The names written beside what a layer draws.
 *
 * What the guided tour shows of `labels`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Labels ». */
export const labels: TourPart = {
    id: "labels",
    chapter: "map",
    module: "labels",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "toggle", opens: "core.layers", mark: "layers.labels" }],
};
