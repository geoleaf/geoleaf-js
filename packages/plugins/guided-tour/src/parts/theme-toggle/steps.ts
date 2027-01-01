/*!
 * @geoleaf-plugins/guided-tour — Light and dark
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The light or dark interface.
 *
 * What the guided tour shows of `theme-toggle`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Light and dark ». */
export const themeToggle: TourPart = {
    id: "theme-toggle",
    chapter: "settings",
    module: "theme-toggle",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "switch", fn: "theme-toggle.switch" }],
};
