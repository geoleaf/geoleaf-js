/*!
 * @geoleaf-plugins/guided-tour — Layers, in Spanish
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Spanish words of « Layers », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Layers » say in Spanish. */
const es: PartTexts = {
    "guided-tour.layers.switch.title": "Active o desactive una capa",
    "guided-tour.layers.switch.text":
        "Cada línea es una capa: un conjunto de elementos del mismo tipo que se muestran juntos. Su interruptor la muestra o la oculta al instante.",
    "guided-tour.layers.group.title": "Despliegue un grupo",
    "guided-tour.layers.group.text":
        "Las capas están ordenadas por grupos. Pulse un título para desplegarlo o plegarlo.",
    "guided-tour.layers.style.title": "Cambie el aspecto de una capa",
    "guided-tour.layers.style.text":
        "Algunas capas pueden mostrarse de varias maneras. En esta lista puede elegir qué representan sus colores.",
};

export default es;
