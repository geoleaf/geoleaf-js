/*!
 * @geoleaf-plugins/guided-tour — Account
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Signing in to the service behind the map.
 *
 * What the guided tour shows of `connector`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Account ». */
export const connector: TourPart = {
    id: "connector",
    chapter: "settings",
    module: "connector",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [{ id: "sign-in", fn: "connector.account" }],
};
