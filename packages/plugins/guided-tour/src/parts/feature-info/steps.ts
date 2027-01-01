/*!
 * @geoleaf-plugins/guided-tour — Cards
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the map knows about an object.
 *
 * What the guided tour shows of `feature-info`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { openCardLike, openExampleCard } from "../example-card.js";
import { hasButtons, hasDetails, hasPhotos, isCircuit } from "../card-fields.js";

/** The sub-tutorial « Cards ». */
export const featureInfo: TourPart = {
    id: "feature-info",
    chapter: "cards",
    module: "feature-info",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "read", play: (stage) => openExampleCard(stage), mark: "card", needsExample: true },
        {
            id: "more",
            isOffered: (scene) => scene.canShow(hasDetails),
            play: openCardLike(hasDetails),
            mark: "card.more",
            needsExample: true,
        },
        {
            id: "actions",
            isOffered: (scene) => scene.canShow(hasButtons),
            play: openCardLike(isCircuit, hasButtons),
            mark: "card.actions",
            needsExample: true,
        },
        {
            id: "gallery",
            isOffered: (scene) => scene.canShow(hasPhotos),
            play: openCardLike(hasPhotos),
            mark: "card.gallery",
            needsExample: true,
        },
    ],
};
