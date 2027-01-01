/*!
 * @geoleaf-plugins/guided-tour — Offline
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The map without a network.
 *
 * What the guided tour shows of `offline-ui`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Offline ». */
export const offlineUi: TourPart = {
    id: "offline-ui",
    chapter: "share",
    module: "offline-ui",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "ready", opens: "offline-ui.cache", mark: "offline.ready" },
        { id: "download", opens: "offline-ui.cache", mark: "offline.download" },
        { id: "sync", opens: "offline-ui.cache", mark: "offline.sync" },
    ],
};
