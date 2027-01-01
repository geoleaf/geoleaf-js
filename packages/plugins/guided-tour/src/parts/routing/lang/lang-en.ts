/*!
 * @geoleaf-plugins/guided-tour — Itinerary, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Itinerary », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Itinerary » say in English. */
const en: PartTexts = {
    "guided-tour.routing.mode.title": "Choose how you are travelling",
    "guided-tour.routing.mode.text":
        "Car, bike or on foot: the route and the time it takes depend on it.",
    "guided-tour.routing.address.title": "Enter a start and a destination",
    "guided-tour.routing.address.text":
        "Type an address and pick a suggestion, then do the same for the next place. You need at least a start and a destination.",
    "guided-tour.routing.pick.title": "Or place the stops on the map",
    "guided-tour.routing.pick.text":
        "Press this button, then click or tap the map: each press adds a stop. Press the button again when you have finished.",
    "guided-tour.routing.steps.title": "Read and change the route",
    "guided-tour.routing.steps.text":
        "This route is an example and disappears when you move on. Each stop shows its distance and time. You can move or remove stops, then work out the route again.",
    "guided-tour.routing.export.title": "Take the route with you",
    "guided-tour.routing.export.text":
        "This button saves the route as a GPX file, which a watch, a GPS or a hiking app can open.",
};

export default en;
