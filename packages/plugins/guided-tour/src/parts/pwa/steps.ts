/*!
 * @geoleaf-plugins/guided-tour — Installation
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The map as an application.
 *
 * What the guided tour shows of `pwa`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Installation ». */
export const pwa: TourPart = {
    id: "pwa",
    chapter: "share",
    module: "pwa",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "install", fn: "pwa.install" }],
};
