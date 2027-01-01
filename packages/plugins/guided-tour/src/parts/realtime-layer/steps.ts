/*!
 * @geoleaf-plugins/guided-tour — Live layers
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Data that arrives while the map is open.
 *
 * What the guided tour shows of `realtime-layer`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { isUnknownRecord } from "@geoleaf/host-runtime";
import { showing } from "../example-layer.js";
import type { LayerTest } from "../../tour/scene.js";

/** A layer fed while the map is open. */
const isLive: LayerTest = ({ data }) => isUnknownRecord(data) && data["realtime"] !== undefined;

/** The sub-tutorial « Live layers ». */
export const realtimeLayer: TourPart = {
    id: "realtime-layer",
    chapter: "themes",
    module: "realtime-layer",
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
            id: "watch",
            isOnMap: true,
            isOffered: (scene) => scene.canShow(isLive),
            play: showing(isLive),
            needsExample: true,
        },
    ],
};
