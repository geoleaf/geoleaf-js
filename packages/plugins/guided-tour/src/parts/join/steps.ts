/*!
 * @geoleaf-plugins/guided-tour — Joined figures
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Areas coloured by a figure of a table.
 *
 * What the guided tour shows of `join`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { showing } from "../example-layer.js";
import type { LayerTest } from "../../tour/scene.js";

/** A layer that draws the figures of a table. */
const isJoined: LayerTest = ({ join }) => join !== undefined;

/** The sub-tutorial « Joined figures ». */
export const join: TourPart = {
    id: "join",
    chapter: "themes",
    module: "join",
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
            isOnMap: true,
            isOffered: (scene) => scene.canShow(isJoined),
            play: showing(isJoined),
            needsExample: true,
        },
    ],
};
