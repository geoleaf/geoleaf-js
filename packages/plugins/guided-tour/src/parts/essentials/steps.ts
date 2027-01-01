/*!
 * @geoleaf-plugins/guided-tour — Essentials
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The short chapter « Start » follows: move, show a layer, change the theme, find a place, read a
 * card, and where the rest is. Only the interface and the core: it has something to show on any map.
 */
import type { TourPart } from "../../tour/model.js";
import { openExampleCard } from "../example-card.js";

/** The short chapter. */
export const essentials: TourPart = {
    id: "essentials",
    chapter: "essentials",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "move", isOnMap: true },
        { id: "layers", opens: "core.layers", mark: "layers.switch" },
        {
            id: "theme",
            fn: "shell.title",
            isOffered: ({ host }) => (host.ThemeSelector?.getOfferedThemes().length ?? 0) > 1,
        },
        { id: "search", fn: "geocoding.search" },
        { id: "card", play: (stage) => openExampleCard(stage), mark: "card", needsExample: true },
        { id: "settings", fn: "shell.settings" },
    ],
};
