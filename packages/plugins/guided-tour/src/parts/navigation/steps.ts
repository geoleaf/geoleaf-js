/*!
 * @geoleaf-plugins/guided-tour — Guidance
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Follows a way from the position of the user.
 *
 * What the guided tour shows of `navigation`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { openCardLike } from "../example-card.js";
import { playExampleRoute } from "../example-route.js";
import { isCircuit } from "../card-fields.js";

/** The sub-tutorial « Guidance ». */
export const navigation: TourPart = {
    id: "navigation",
    chapter: "routes",
    module: "navigation",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        {
            id: "start",
            opens: "routing.panel",
            play: playExampleRoute,
            mark: "routing.guide",
            needsExample: true,
        },
        {
            id: "circuit",
            isOffered: (scene) => scene.canShow(isCircuit),
            play: openCardLike(isCircuit),
            mark: "card",
            needsExample: true,
        },
    ],
};
