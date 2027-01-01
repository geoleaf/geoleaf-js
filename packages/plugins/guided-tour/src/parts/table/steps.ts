/*!
 * @geoleaf-plugins/guided-tour — Table
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The data of a layer, in rows.
 *
 * What the guided tour shows of `table`, step by step, and the examples it plays.
 */

import type { TourPart } from "../../tour/model.js";
import { fillTable } from "./example-table.js";

/** The sub-tutorial « Table ». */
export const table: TourPart = {
    id: "table",
    chapter: "table",
    module: "table",
    langs: {
        fr: () => import("./lang/lang-fr.js"),
        en: () => import("./lang/lang-en.js"),
        es: () => import("./lang/lang-es.js"),
        pt: () => import("./lang/lang-pt.js"),
        it: () => import("./lang/lang-it.js"),
        de: () => import("./lang/lang-de.js"),
    },
    steps: [
        { id: "layer", opens: "table.panel", playInside: fillTable, mark: "table.layer" },
        { id: "search", opens: "table.panel", playInside: fillTable, mark: "table.search" },
        {
            id: "sort",
            opens: "table.panel",
            playInside: fillTable,
            mark: "table.sort",
            needsExample: true,
        },
        {
            id: "select",
            opens: "table.panel",
            playInside: fillTable,
            mark: "table.select",
            needsExample: true,
        },
        {
            id: "export",
            opens: "table.panel",
            playInside: fillTable,
            mark: "table.export",
            needsExample: true,
        },
    ],
};
