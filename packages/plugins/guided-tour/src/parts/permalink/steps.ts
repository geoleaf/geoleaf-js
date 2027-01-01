/*!
 * @geoleaf-plugins/guided-tour — Sharing
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A link to the map as it is.
 *
 * What the guided tour shows of `permalink`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Sharing ». */
export const permalink: TourPart = {
    id: "permalink",
    chapter: "share",
    module: "permalink",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "copy", opens: "permalink.share", mark: "share.link" },
        { id: "qr", opens: "permalink.share", mark: "share.qr" },
    ],
};
