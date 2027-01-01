/*!
 * @geoleaf-plugins/guided-tour — Print
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A page with the map, its title and its legend.
 *
 * What the guided tour shows of `print`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Print ». */
export const print: TourPart = {
    id: "print",
    chapter: "share",
    module: "print",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "area", opens: "print.panel", mark: "print.area" },
        { id: "format", opens: "print.panel", mark: "print.format" },
        { id: "file", opens: "print.panel", mark: "print.file" },
    ],
};
