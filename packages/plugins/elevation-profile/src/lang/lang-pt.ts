/*!
 * @geoleaf-plugins/elevation-profile — Portuguese dictionary
 *
 * The panel's strings in Portuguese, registered when the panel is fetched.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys are flat and dotted: `getLabel` never splits on ".".
const panelPt: LangDict = {
    // The menu, the button, and what is said when the panel cannot be fetched
    "elevation-profile.menu.panel": "Perfil altimétrico",
    "elevation-profile.action.unavailable":
        "Não foi possível carregar o perfil. Verifique a ligação e tente novamente.",

    // The panel
    "elevation-profile.panel.hint": "Abra a ficha de um percurso e peça o seu perfil altimétrico.",
    "elevation-profile.figure.distance": "Distância",
    "elevation-profile.figure.ascent": "Subida",
    "elevation-profile.figure.descent": "Descida",
    "elevation-profile.figure.lowest": "Ponto mais baixo",
    "elevation-profile.figure.highest": "Ponto mais alto",
    "elevation-profile.figure.walking": "Tempo a pé",
    "elevation-profile.chart.end": "Chegada",
    "elevation-profile.cursor.label": "Posição no traçado",
    "elevation-profile.cursor.value": "{0} desde a partida, altitude {1}, inclinação {2}",
    "elevation-profile.key.title": "Inclinação",
    "elevation-profile.key.between": "{0}–{1} %",
    "elevation-profile.key.over": "> {0} %",
    "elevation-profile.credits": "Altitudes:",
    "elevation-profile.retry": "Tentar novamente",
    "elevation-profile.state.loading": "A calcular o perfil…",
    "elevation-profile.state.ready": "Perfil apresentado: {0}, {1} de subida, {2} de descida.",
    "elevation-profile.refusal.notFound":
        "Este traçado não se encontra no mapa: o seu perfil não pode ser calculado.",
    "elevation-profile.refusal.notALine": "Este elemento não é um traçado: não tem perfil.",
    "elevation-profile.refusal.inPieces":
        "Este traçado está em várias partes separadas: o seu perfil não pode ser desenhado de uma ponta à outra.",
    "elevation-profile.refusal.tooLong":
        "Este traçado é demasiado longo para calcular aqui o seu perfil.",
    "elevation-profile.refusal.unreachable":
        "Não foi possível ler as altitudes. Verifique a ligação e tente novamente.",
    "elevation-profile.refusal.offline":
        "Perfil indisponível sem rede: não foi guardado numa preparação offline.",
    "elevation-profile.refusal.noElevation":
        "Não há dados de altitude disponíveis para este traçado.",
    "elevation-profile.refusal.disabled": "O perfil altimétrico está desativado neste mapa.",
    "elevation-profile.kept.all": "Perfis altimétricos guardados: {0}.",
    "elevation-profile.kept.some": "Perfis altimétricos guardados: {0} de {1}.",
};

export default panelPt;
