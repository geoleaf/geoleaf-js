/*!
 * @geoleaf-plugins/guided-tour — This tour
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Where the tour is found again.
 *
 * What the guided tour shows of `guided-tour`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « This tour ». */
export const guidedTour: TourPart = {
    id: "guided-tour",
    chapter: "settings",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "again", fn: "guided-tour.summary" }],
};
