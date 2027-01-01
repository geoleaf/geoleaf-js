/*!
 * @geoleaf-plugins/guided-tour — The view
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Moves, zooms and frames the map, with the buttons of the interface itself.
 *
 * What the guided tour shows of `view`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « The view ». */
export const view: TourPart = {
    id: "view",
    chapter: "map",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "zoom", fn: "shell.zoom-in" },
        { id: "tilt", isOnMap: true },
        { id: "position", fn: "shell.position" },
        { id: "basemap", opens: "core.layers", mark: "layers.basemap" },
        { id: "panes", fn: "shell.left" },
        { id: "fullscreen", fn: "shell.fullscreen" },
        { id: "hide", fn: "shell.hide" },
    ],
};
