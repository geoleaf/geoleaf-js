/*!
 * @geoleaf-plugins/guided-tour — Language
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The language of the interface.
 *
 * What the guided tour shows of `language-switcher`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Language ». */
export const languageSwitcher: TourPart = {
    id: "language-switcher",
    chapter: "settings",
    module: "language-switcher",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "choose", fn: "language-switcher.choice" }],
};
