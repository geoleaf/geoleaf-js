/*!
 * @geoleaf-plugins/guided-tour — Legend
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the colours and the signs mean.
 *
 * What the guided tour shows of `legend`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Legend ». */
export const legend: TourPart = {
    id: "legend",
    chapter: "themes",
    module: "legend",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "read", opens: "legend.panel", mark: "legend.group" }],
};
