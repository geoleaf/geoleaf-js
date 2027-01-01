/*!
 * @geoleaf-plugins/guided-tour — Itinerary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Computes a way between several places.
 *
 * What the guided tour shows of `routing`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { playExampleRoute } from "../example-route.js";

/** The sub-tutorial « Itinerary ». */
export const routing: TourPart = {
    id: "routing",
    chapter: "routes",
    module: "routing",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "mode", opens: "routing.panel", mark: "routing.mode" },
        { id: "address", opens: "routing.panel", mark: "routing.address" },
        { id: "pick", opens: "routing.panel", mark: "routing.pick" },
        {
            id: "steps",
            opens: "routing.panel",
            play: playExampleRoute,
            mark: "routing.steps",
            needsExample: true,
        },
        {
            id: "export",
            opens: "routing.panel",
            play: playExampleRoute,
            mark: "routing.export",
            needsExample: true,
        },
    ],
};
