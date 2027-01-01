/*!
 * @geoleaf-plugins/guided-tour — Layers
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Shows, hides and adjusts each layer.
 *
 * What the guided tour shows of `layers`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Layers ». */
export const layers: TourPart = {
    id: "layers",
    chapter: "themes",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "switch", opens: "core.layers", mark: "layers.switch" },
        { id: "group", opens: "core.layers", mark: "layers.group" },
        { id: "style", opens: "core.layers", mark: "layers.style" },
    ],
};
