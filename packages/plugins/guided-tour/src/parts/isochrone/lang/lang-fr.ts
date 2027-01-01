/*!
 * @geoleaf-plugins/guided-tour — Isochrones, in French
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The model of the other languages of « Isochrones »: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.isochrone.choose.title": "Jusqu'où aller en 15 minutes ?",
    "guided-tour.isochrone.choose.text":
        "Choisissez un mode de déplacement et une ou plusieurs durées. La carte dessinera tout ce que vous pouvez atteindre dans ce temps.",
    "guided-tour.isochrone.place.title": "Choisissez le point de départ",
    "guided-tour.isochrone.place.text":
        "Cliquez sur la carte ou touchez-la : les zones se dessinent autour de ce point, une couleur par durée. Elles restent affichées jusqu'à ce que vous les retiriez depuis le volet.",
};

/** The table of a language. */
export type PartTexts = Record<keyof typeof fr, string>;

export default fr;
