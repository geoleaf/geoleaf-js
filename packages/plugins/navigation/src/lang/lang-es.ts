/*!
 * @geoleaf-plugins/navigation — Spanish dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Spanish dictionary for `@geoleaf-plugins/navigation`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. A data module: every
 * key it declares exists in the sibling dictionaries, and the catalogue test holds the six
 * to the same key set and the same placeholders.
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `LangDict` makes a missing, extra or nested key a
// compile error rather than a silent fallback to French; keep it.
const langTemplateEs: LangDict = {
    "navigation.maneuver.depart": "Salida",
    "navigation.maneuver.arrive": "Llegada",
    "navigation.maneuver.continue": "Siga recto",
    "navigation.maneuver.turn.left": "Gire a la izquierda",
    "navigation.maneuver.turn.right": "Gire a la derecha",
    "navigation.maneuver.turn.slight-left": "Gire ligeramente a la izquierda",
    "navigation.maneuver.turn.slight-right": "Gire ligeramente a la derecha",
    "navigation.maneuver.turn.sharp-left": "Gire bruscamente a la izquierda",
    "navigation.maneuver.turn.sharp-right": "Gire bruscamente a la derecha",
    "navigation.maneuver.uturn": "Dé media vuelta",
    "navigation.maneuver.merge": "Incorpórese",
    "navigation.maneuver.fork.left": "Manténgase a la izquierda en la bifurcación",
    "navigation.maneuver.fork.right": "Manténgase a la derecha en la bifurcación",
    "navigation.maneuver.on-ramp.left": "Tome el acceso a la izquierda",
    "navigation.maneuver.on-ramp.right": "Tome el acceso a la derecha",
    "navigation.maneuver.off-ramp.left": "Tome la salida a la izquierda",
    "navigation.maneuver.off-ramp.right": "Tome la salida a la derecha",
    "navigation.maneuver.roundabout": "Tome la rotonda",
    "navigation.session.stop": "Detener el guiado",
    "navigation.session.voice": "Avisos de voz",
    "navigation.session.finish": "Terminar",
    "navigation.session.arrived": "Ha llegado.",
    "navigation.session.stopReached": "Parada alcanzada.",
    "navigation.notice.road":
        "El código de circulación y las condiciones reales prevalecen sobre la ruta sugerida.",
    "navigation.notice.path":
        "El terreno, la señalización y su capacidad prevalecen sobre el trazado sugerido.",
    "navigation.notice.background":
        "⚠️ El guiado se detiene si sale de la aplicación o bloquea la pantalla: mantenga esta página en primer plano.",
    "navigation.notice.dismiss": "Entendido",
    "navigation.voice.unit.metres": "metros",
    "navigation.voice.unit.kilometres": "kilómetros",
    "navigation.voice.ahead": "En {0}, {1}",
    "navigation.maneuver.unknown": "Continúe",
    "navigation.position.far":
        "No conseguimos localizarle cerca de la ruta. El guiado empezará cuando se acerque a ella.",
    "navigation.position.waiting": "Esperando su posición…",
    "navigation.position.unsupported":
        "Este dispositivo no da ninguna posición: el guiado no puede seguirle.",
    "navigation.position.denied": "Ubicación denegada: permítala para ser guiado.",
    "navigation.position.unavailable": "Posición no encontrada por ahora: esperando al GPS.",
    "navigation.position.timeout": "No se recibió ninguna posición: esperando al GPS.",
    "navigation.reroute.network":
        "Fuera de ruta: no se puede recalcular sin red. El guiado continúa por la ruta preparada.",
    "navigation.reroute.timeout":
        "Fuera de ruta: el servicio de rutas no respondió a tiempo. Nuevo intento automático.",
    "navigation.reroute.no-route": "Fuera de ruta: no hay ruta desde su posición.",
    "navigation.reroute.out-of-reach": "Fuera de ruta: demasiado lejos para el servicio de rutas.",
    "navigation.reroute.unsupported-mode":
        "Fuera de ruta: el servicio no calcula este modo de desplazamiento.",
    "navigation.reroute.refused": "Fuera de ruta: el servicio rechazó el nuevo cálculo.",
    "navigation.reroute.http": "Fuera de ruta: el servicio de rutas devolvió un error.",
    "navigation.reroute.malformed": "Fuera de ruta: respuesta ilegible del servicio.",
    "navigation.circuit.away": "Fuera del circuito",
    "navigation.circuit.back": "De vuelta en el circuito",
    "navigation.circuit.remaining": "por recorrer",
    "navigation.circuit.travelled": "Recorrido: {0}",
    "navigation.climb.left": "Queda por subir: {0}",
    "navigation.climb.altitude": "Altitud: {0}",
    "navigation.climb.ahead": "Subida en {0}: ↗ {1}",
    "navigation.climb.under": "Aún ↗ {0} en {1}",
    "navigation.climb.sayAhead": "Subida en {0}, {1} de desnivel",
    "navigation.climb.sayUnder": "En subida, quedan {0} de desnivel en {1}",
    "navigation.compass.n": "norte",
    "navigation.compass.ne": "noreste",
    "navigation.compass.e": "este",
    "navigation.compass.se": "sureste",
    "navigation.compass.s": "sur",
    "navigation.compass.sw": "suroeste",
    "navigation.compass.w": "oeste",
    "navigation.compass.nw": "noroeste",
};

export default langTemplateEs;
