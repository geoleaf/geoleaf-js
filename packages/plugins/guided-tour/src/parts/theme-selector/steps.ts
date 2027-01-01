/*!
 * @geoleaf-plugins/guided-tour — Themes
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Goes from one subject to another.
 *
 * What the guided tour shows of `theme-selector`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";

/** The sub-tutorial « Themes ». */
export const themeSelector: TourPart = {
    id: "theme-selector",
    chapter: "themes",
    module: "theme-selector",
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
            id: "choose",
            fn: "shell.title",
            isOffered: ({ host }) => (host.ThemeSelector?.getOfferedThemes().length ?? 0) > 1,
        },
    ],
};
