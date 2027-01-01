/*!
 * @geoleaf-plugins/guided-tour — Map entities
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The objects of the view, as a list.
 *
 * What the guided tour shows of `map-access`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Map entities ». */
export const mapAccess: TourPart = {
    id: "map-access",
    chapter: "find",
    module: "map-access",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "search", opens: "map-access.list", mark: "access.search" },
        { id: "open", opens: "map-access.list", mark: "access.entry" },
    ],
};
