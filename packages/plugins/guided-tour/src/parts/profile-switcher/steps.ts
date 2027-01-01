/*!
 * @geoleaf-plugins/guided-tour — Profiles
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Goes from one map to another.
 *
 * What the guided tour shows of `profile-switcher`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Profiles ». */
export const profileSwitcher: TourPart = {
    id: "profile-switcher",
    chapter: "profiles",
    module: "profile-switcher",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "choose", fn: "profile-switcher.choice" }],
};
