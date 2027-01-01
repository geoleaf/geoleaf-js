/*!
 * @geoleaf-plugins/guided-tour — Counts by area
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A figure counted from the points that fall in each area.
 *
 * What the guided tour shows of `spatial-join`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { coreConfigGet, isUnknownRecord } from "@geoleaf/host-runtime";
import { showingAll } from "../example-layer.js";

/** The two layers of the first count: the points, and the areas that receive it. */
function countedLayers(): string[] {
    const joins = coreConfigGet<unknown>("modules.spatial-join.joins", []);
    const first: unknown = Array.isArray(joins) ? joins[0] : undefined;
    if (!isUnknownRecord(first)) return [];
    return [first["points"], first["contours"]].filter((id) => typeof id === "string");
}

/** The sub-tutorial « Counts by area ». */
export const spatialJoin: TourPart = {
    id: "spatial-join",
    chapter: "themes",
    module: "spatial-join",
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
            isOffered: (scene) =>
                countedLayers().length === 2 &&
                countedLayers().every((id) => scene.canShow((layer) => layer.id === id)),
            play: showingAll(countedLayers),
            needsExample: true,
        },
    ],
};
