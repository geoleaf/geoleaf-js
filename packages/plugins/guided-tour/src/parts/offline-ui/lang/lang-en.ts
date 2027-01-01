/*!
 * @geoleaf-plugins/guided-tour — Offline, in English
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The English words of « Offline », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Offline » say in English. */
const en: PartTexts = {
    "guided-tour.offline-ui.ready.title": "Check the map works offline",
    "guided-tour.offline-ui.ready.text":
        "This box shows what is still missing to use the map without a connection. Check it before you set off.",
    "guided-tour.offline-ui.download.title": "Download the map",
    "guided-tour.offline-ui.download.text":
        "This button downloads the map to your device. To include the basemap too, first choose the area you want, further up the pane.",
    "guided-tour.offline-ui.sync.title": "Send what you have entered",
    "guided-tour.offline-ui.sync.text":
        "When you are offline, your additions wait on the device. They are sent when the connection returns, or when you press here.",
};

export default en;
