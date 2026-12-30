/*!
 * @geoleaf-plugins/timeline — Portuguese dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The words of the bar in Portuguese. Keys are flat and dotted: the core never splits them on the dot. */
import type { LangDict } from "./lang-fr.js";

const lang_pt: LangDict = {
    "timeline.bar": "Linha do tempo",
    "timeline.play": "Reproduzir",
    "timeline.pause": "Pausar",
    "timeline.previous": "Data anterior",
    "timeline.next": "Data seguinte",
    "timeline.cursor": "Data apresentada",
    "timeline.speed": "Velocidade",
    "timeline.loop": "Reproduzir em ciclo",
    "timeline.missing": "«{0}»: nada chegou para {1}.",
    "timeline.now": "Agora",
    "timeline.forecast": "Previsão",
    "timeline.settings": "Escala e período",
    "timeline.scale": "Escala",
    "timeline.scale.data": "Datas dos dados",
    "timeline.scale.P1D": "Dia",
    "timeline.scale.P1W": "Semana",
    "timeline.scale.P1M": "Mês",
    "timeline.scale.P3M": "Trimestre",
    "timeline.scale.P6M": "Semestre",
    "timeline.scale.P1Y": "Ano",
    "timeline.start": "Início",
    "timeline.end": "Fim",
    "timeline.reset": "Repor",
    "timeline.refused.outside": "Nenhuma data neste período.",
    "timeline.refused.reversed": "O fim é anterior ao início.",
    "timeline.refused.too-many":
        "Demasiadas datas: escolha uma escala maior ou um período mais curto.",
    "timeline.at.week": "Sem. de {0}",
    "timeline.at.quarter": "T{0} {1}",
    "timeline.at.semester": "S{0} {1}",
};

export default lang_pt;
