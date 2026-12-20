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

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `satisfies Record<string, string>` makes a nested entry a
// compile error rather than a silent fallback to French; keep it.
const langTemplateEs = {
    "routing.toolbar.button": "Ruta",
    "routing.panel.title": "Ruta",
    "routing.panel.close": "Cerrar",
    "routing.add.field": "Dirección o coordenadas (lat, lon)",
    "routing.add.submit": "Añadir",
    "routing.add.pick": "Elegir en el mapa",
    "routing.add.picking": "Haga clic en el mapa…",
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
    "routing.panel.empty": "Aún no hay paradas. Añada un origen y un destino.",
    "routing.step.origin": "Origen",
    "routing.step.via": "Parada",
    "routing.step.destination": "Destino",
    "routing.step.moveUp": "Subir «{name}»",
    "routing.step.moveDown": "Bajar «{name}»",
    "routing.step.remove": "Quitar «{name}»",
    "routing.steps.label": "Etapas del itinerario",
    "routing.step.moved": "«{name}», posición {rank} de {count}",
    "routing.mode.label": "Modo de desplazamiento",
    "routing.mode.car": "Coche",
    "routing.mode.foot": "A pie",
    "routing.mode.bike": "Bicicleta",
    "routing.mode.hike": "Senderismo",
    "routing.leg.straight": "en línea recta",
    "routing.straight.leg":
        "No se encontró ningún camino: los dos puntos se han unido directamente.",
    "routing.straight.gap":
        "La red termina antes de una etapa: el tramo restante se traza en línea recta.",
    "routing.origin.you": "Su posición",
    "routing.error.timeout": "El servicio de rutas no respondió a tiempo. Inténtelo de nuevo.",
    "routing.error.network": "No se pudo enviar la solicitud. Compruebe su conexión.",
    "routing.error.http": "El servicio de rutas rechazó la solicitud.",
    "routing.error.malformed": "El servicio respondió algo ilegible.",
    "routing.error.noRoute": "No hay ruta entre estos puntos.",
    "routing.error.outOfReach":
        "Trayecto demasiado largo o fuera de la zona cubierta por el servicio.",
    "routing.error.refused": "Se rechazó la configuración del servicio de rutas.",
    "routing.error.capReached": "Se alcanzó el número máximo de paradas.",
    "routing.error.noLayer": "El perfil no declara ninguna capa donde dibujar la ruta.",
    "routing.error.originDenied": "Posición denegada. Introduzca un punto de partida.",
    "routing.error.originNoFix":
        "Posición aún desconocida. Inténtelo de nuevo o introduzca un punto de partida.",
    "routing.error.originUnavailable": "La geolocalización no está disponible aquí.",
    "routing.action.destination": "Ir",
    "routing.action.circuit": "Empezar",
    "routing.circuit.start": "Inicio de {0}",
    "routing.circuit.notFound":
        "Este circuito no se encuentra en el mapa: el guiado no puede empezar.",
    "routing.circuit.inPieces":
        "Este circuito está en varios tramos separados: no se puede seguir de principio a fin.",
    "routing.circuit.noGuidance": "El guiado no está disponible aquí.",
} satisfies Record<string, string>;

export default langTemplateEs;
