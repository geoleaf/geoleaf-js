/*!
 * @geoleaf-plugins/guided-tour — Coordinates
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The coordinates of the pointer.
 *
 * What the guided tour shows of `coordinates`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Coordinates ». */
export const coordinates: TourPart = {
    id: "coordinates",
    chapter: "map",
    module: "coordinates",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "read", mark: "map.coordinates" }],
};
