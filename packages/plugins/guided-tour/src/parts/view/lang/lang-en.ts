/*!
 * @geoleaf-plugins/guided-tour — The view, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « The view », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « The view » say in English. */
const en: PartTexts = {
    "guided-tour.view.zoom.title": "Zoom in and out",
    "guided-tour.view.zoom.text":
        "The + button brings the map closer, the − button moves it away. You can also use the mouse wheel, or spread or pinch two fingers on the screen.",
    "guided-tour.view.tilt.title": "Turn and tilt the map",
    "guided-tour.view.tilt.text":
        "With a mouse, drag with the right button. By touch, twist two fingers to turn, or slide both up to tilt. Press the compass to put north back at the top.",
    "guided-tour.view.position.title": "Find yourself on the map",
    "guided-tour.view.position.text":
        "This button shows where you are, if you allow it. It sends your position to no one.",
    "guided-tour.view.basemap.title": "Change the basemap",
    "guided-tour.view.basemap.text":
        "Open this group to choose the picture shown beneath the data: street map, aerial photo, terrain… The choice varies from one map to another.",
    "guided-tour.view.panes.title": "Open and close the panes",
    "guided-tour.view.panes.text":
        "Tools open in panes on the left, at the bottom or on the right. These buttons hide them, then bring them back just as you left them.",
    "guided-tour.view.fullscreen.title": "Go fullscreen",
    "guided-tour.view.fullscreen.text":
        "The map fills the whole screen. To return to the page, press this button again, or Esc on a keyboard.",
    "guided-tour.view.hide.title": "Show only the map",
    "guided-tour.view.hide.text":
        "All the buttons disappear, so you can look at the map or show it on its own. One small button stays to bring them back.",
};

export default en;
