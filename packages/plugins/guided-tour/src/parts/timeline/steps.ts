/*!
 * @geoleaf-plugins/guided-tour — Timeline
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Plays dated layers over time.
 *
 * What the guided tour shows of `timeline`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { showing } from "../example-layer.js";
import type { LayerTest } from "../../tour/scene.js";

/** A layer with dates. */
const isDated: LayerTest = ({ time }) => time !== undefined;

/** The sub-tutorial « Timeline ». */
export const timeline: TourPart = {
    id: "timeline",
    chapter: "time",
    module: "timeline",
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
            id: "play",
            isOffered: (scene) => scene.canShow(isDated),
            play: showing(isDated),
            mark: "timeline.play",
            needsExample: true,
        },
        {
            id: "move",
            isOffered: (scene) => scene.canShow(isDated),
            play: showing(isDated),
            mark: "timeline.track",
            needsExample: true,
        },
    ],
};
