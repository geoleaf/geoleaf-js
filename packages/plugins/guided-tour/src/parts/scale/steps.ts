/*!
 * @geoleaf-plugins/guided-tour — Scale
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The scale bar and the figure beside it.
 *
 * What the guided tour shows of `scale`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Scale ». */
export const scale: TourPart = {
    id: "scale",
    chapter: "map",
    module: "scale",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "read", mark: "map.scale" }],
};
