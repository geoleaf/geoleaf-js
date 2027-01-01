/*!
 * @geoleaf-plugins/guided-tour — Filters
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Keeps on the map only what matters.
 *
 * What the guided tour shows of `filter`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { showing } from "../example-layer.js";
import { isSorted } from "./sorted-layers.js";

/** The sub-tutorial « Filters ». */
export const filter: TourPart = {
    id: "filter",
    chapter: "find",
    module: "filter",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "search", opens: "filter.panel", mark: "filter.search" },
        {
            id: "criteria",
            isOffered: (scene) => scene.canShow(isSorted),
            opens: "filter.panel",
            play: showing(isSorted),
            mark: "filter.criteria",
            needsExample: true,
        },
        { id: "proximity", opens: "filter.panel", mark: "filter.proximity" },
    ],
};
