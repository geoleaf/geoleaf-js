/*!
 * @geoleaf-plugins/routing — Spanish dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Spanish dictionary for `@geoleaf-plugins/routing`.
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
    "routing.toolbar.button": "Ruta",
    "routing.add.field": "Dirección o coordenadas (lat, lon)",
    "routing.add.picking": "Terminar",
    "routing.add.hint":
        "Haga clic en el mapa para añadir paradas. La primera es la salida, la última la llegada.",
    "routing.add.notCoordinates":
        "Introduzca una dirección, o coordenadas en la forma «latitud, longitud».",
    "routing.add.outOfRange":
        "Esas coordenadas no son un lugar: la latitud va de −90 a 90 y la longitud de −180 a 180.",
    "routing.add.noMatch": "Ningún lugar coincide con esa búsqueda.",
    "routing.add.searchFailed":
        "La búsqueda de direcciones no respondió. Inténtelo de nuevo o introduzca coordenadas.",
    "routing.panel.clear": "Borrar la ruta",
    "routing.panel.compute": "Calcular",
    "routing.panel.startGuidance": "Iniciar el guiado",
    "routing.panel.exportGpx": "Exportar a GPX",
    "routing.panel.empty": "Aún no hay paradas. Añada un origen y un destino.",
    "routing.step.origin": "Origen",
    "routing.step.destination": "Destino",
    "routing.step.moveUp": "Subir «{name}»",
    "routing.step.moveDown": "Bajar «{name}»",
    "routing.step.remove": "Quitar «{name}»",
    "routing.steps.label": "Etapas del itinerario",
    "routing.step.moved": "«{name}», posición {rank} de {count}",
    "routing.mode.hike": "Senderismo",
    "routing.leg.straight": "en línea recta",
    "routing.straight.leg":
        "No se encontró ningún camino: los dos puntos se han unido directamente.",
    "routing.straight.gap":
        "La red termina antes de una etapa: el tramo restante se traza en línea recta.",
    "routing.origin.off": "GPS no activado: pulse «Su posición» o elija un punto de partida.",
    "routing.step.missing": "Por definir",
    "routing.origin.you": "Su posición",
    "routing.error.malformed": "El servicio respondió algo ilegible.",
    "routing.error.noRoute": "No hay ruta entre estos puntos.",
    "routing.error.outOfReach":
        "Trayecto demasiado largo o fuera de la zona cubierta por el servicio.",
    "routing.error.unsupportedMode": "Este servicio no calcula este modo de desplazamiento.",
    "routing.error.capReached": "Se alcanzó el número máximo de paradas.",
    "routing.error.noLayer": "El perfil no declara ninguna capa donde dibujar la ruta.",
    "routing.error.originDenied": "Posición denegada. Introduzca un punto de partida.",
    "routing.error.originNoFix":
        "Posición aún desconocida. Inténtelo de nuevo o introduzca un punto de partida.",
    "routing.error.originUnavailable": "La geolocalización no está disponible aquí.",
    "routing.action.destination": "Ir",
    "routing.action.circuit": "Seguir el trazado",
    "routing.action.gpx": "GPX",
    "routing.gpx.noAltitude": "Archivo guardado sin todas sus altitudes.",
    "routing.gpx.notFound": "No se encuentra este circuito en el mapa: no se puede exportar.",
    "routing.gpx.failed":
        "No se pudo cargar la exportación. Compruebe la conexión e inténtelo de nuevo.",
    "routing.circuit.start": "Inicio de {0}",
    "routing.circuit.notFound":
        "Este circuito no se encuentra en el mapa: el guiado no puede empezar.",
    "routing.circuit.inPieces":
        "Este circuito está en varios tramos separados: no se puede seguir de principio a fin.",
    "routing.circuit.noGuidance": "El guiado no está disponible aquí.",
};

export default langTemplateEs;
