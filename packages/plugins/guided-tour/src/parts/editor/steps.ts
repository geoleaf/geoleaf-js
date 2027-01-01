/*!
 * @geoleaf-plugins/guided-tour — Drawing
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Adds objects to the map and changes them.
 *
 * What the guided tour shows of `editor`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Drawing ». */
export const editor: TourPart = {
    id: "editor",
    chapter: "tools",
    module: "editor",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "choose", opens: "editor.draw", mark: "tool.options" },
        { id: "draw", opens: "editor.draw", isOnMap: true },
        { id: "export", fn: "editor.export" },
    ],
};
