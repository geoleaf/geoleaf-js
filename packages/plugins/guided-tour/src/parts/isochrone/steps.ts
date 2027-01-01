/*!
 * @geoleaf-plugins/guided-tour — Isochrones
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * How far one can go in a given time.
 *
 * What the guided tour shows of `isochrone`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Isochrones ». */
export const isochrone: TourPart = {
    id: "isochrone",
    chapter: "routes",
    module: "isochrone",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "choose", opens: "isochrone.tool", mark: "tool.options" },
        { id: "place", opens: "isochrone.tool", isOnMap: true },
    ],
};
