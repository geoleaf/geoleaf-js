/*!
 * @geoleaf-plugins/guided-tour — Layers, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Layers », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Layers » say in English. */
const en: PartTexts = {
    "guided-tour.layers.switch.title": "Turn a layer on or off",
    "guided-tour.layers.switch.text":
        "Each row is a layer: a set of items of the same kind, shown together. Its switch shows or hides it straight away.",
    "guided-tour.layers.group.title": "Open a group",
    "guided-tour.layers.group.text":
        "Layers are sorted into groups. Click or tap a heading to open or close it.",
    "guided-tour.layers.style.title": "Change how a layer looks",
    "guided-tour.layers.style.text":
        "Some layers can be shown in several ways. Use this list to choose what their colours stand for.",
};

export default en;
