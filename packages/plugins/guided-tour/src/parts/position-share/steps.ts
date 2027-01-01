/*!
 * @geoleaf-plugins/guided-tour — Live position
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Tells others where one is.
 *
 * What the guided tour shows of `position-share`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Live position ». */
export const positionShare: TourPart = {
    id: "position-share",
    chapter: "share",
    module: "position-share",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "switch", opens: "position-share.panel", mark: "position.switch" }],
};
