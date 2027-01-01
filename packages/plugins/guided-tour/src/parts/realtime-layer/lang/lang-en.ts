/*!
 * @geoleaf-plugins/guided-tour — Live layers, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Live layers », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Live layers » say in English. */
const en: PartTexts = {
    "guided-tour.realtime-layer.watch.title": "Follow a layer live",
    "guided-tour.realtime-layer.watch.text":
        "This layer updates by itself: new data arrives without reloading the page. Click or tap a point to read the latest value received.",
};

export default en;
