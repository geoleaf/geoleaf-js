/*!
 * @geoleaf-plugins/guided-tour — Elevation profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The climbs of a path, drawn as a curve.
 *
 * What the guided tour shows of `elevation-profile`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { openProfile, hasProfile } from "./example-profile.js";

/** The sub-tutorial « Elevation profile ». */
export const elevationProfile: TourPart = {
    id: "elevation-profile",
    chapter: "relief",
    module: "elevation-profile",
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
            id: "read",
            isOffered: (scene) => scene.canShow(hasProfile),
            opens: "elevation-profile.panel",
            playInside: openProfile,
            mark: "elevation.curve",
            needsExample: true,
        },
        {
            id: "figures",
            isOffered: (scene) => scene.canShow(hasProfile),
            opens: "elevation-profile.panel",
            playInside: openProfile,
            mark: "elevation.figures",
            needsExample: true,
        },
    ],
};
