/*!
 * @geoleaf-plugins/guided-tour — Guidance, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Guidance », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Guidance » say in English. */
const en: PartTexts = {
    "guided-tour.navigation.start.title": "Let the map guide you",
    "guided-tour.navigation.start.text":
        "Once the route is ready, this button guides you from where you are. You see the next turns and the time left, and a voice can announce the turns.",
    "guided-tour.navigation.circuit.title": "Follow a trail",
    "guided-tour.navigation.circuit.text":
        "On a trail's card, “Follow the trail” guides you along the way. You see the distance and the climb still ahead, and an alert warns you if you leave the trail.",
};

export default en;
