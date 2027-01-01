/*!
 * @geoleaf-plugins/guided-tour — Clusters
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Points too close together, drawn as one circle.
 *
 * What the guided tour shows of `cluster`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { isUnknownRecord } from "@geoleaf/host-runtime";
import { showing } from "../example-layer.js";
import type { LayerTest } from "../../tour/scene.js";

/** A layer whose close points are grouped. */
const isClustered: LayerTest = ({ clustering }) =>
    isUnknownRecord(clustering) && clustering["enabled"] === true;

/** The sub-tutorial « Clusters ». */
export const cluster: TourPart = {
    id: "cluster",
    chapter: "map",
    module: "cluster",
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
            id: "open",
            isOnMap: true,
            isOffered: (scene) => scene.canShow(isClustered),
            play: showing(isClustered),
            needsExample: true,
        },
    ],
};
