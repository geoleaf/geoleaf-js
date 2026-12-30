/*!
 * @geoleaf-plugins/timeline — Spanish dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The words of the bar in Spanish. Keys are flat and dotted: the core never splits them on the dot. */
import type { LangDict } from "./lang-fr.js";

const lang_es: LangDict = {
    "timeline.bar": "Línea de tiempo",
    "timeline.play": "Reproducir",
    "timeline.pause": "Pausar",
    "timeline.previous": "Fecha anterior",
    "timeline.next": "Fecha siguiente",
    "timeline.cursor": "Fecha mostrada",
    "timeline.speed": "Velocidad",
    "timeline.loop": "Reproducir en bucle",
    "timeline.missing": "«{0}»: no ha llegado nada para {1}.",
    "timeline.now": "Ahora",
    "timeline.forecast": "Previsión",
    "timeline.settings": "Escala y periodo",
    "timeline.scale": "Escala",
    "timeline.scale.data": "Fechas de los datos",
    "timeline.scale.P1D": "Día",
    "timeline.scale.P1W": "Semana",
    "timeline.scale.P1M": "Mes",
    "timeline.scale.P3M": "Trimestre",
    "timeline.scale.P6M": "Semestre",
    "timeline.scale.P1Y": "Año",
    "timeline.start": "Inicio",
    "timeline.end": "Fin",
    "timeline.reset": "Restablecer",
    "timeline.refused.outside": "Ninguna fecha en este periodo.",
    "timeline.refused.reversed": "El fin es anterior al inicio.",
    "timeline.refused.too-many":
        "Demasiadas fechas: elija una escala mayor o un periodo más corto.",
    "timeline.at.week": "Sem. del {0}",
    "timeline.at.quarter": "T{0} {1}",
    "timeline.at.semester": "S{0} {1}",
};

export default lang_es;
