/*!
 * @geoleaf-plugins/elevation-profile — Spanish dictionary
 *
 * The panel's strings in Spanish, registered when the panel is fetched.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// Keys are flat and dotted: `getLabel` never splits on ".".
const panelEs = {
    "elevation-profile.panel.title": "Perfil",
    "elevation-profile.panel.titled": "Perfil — {0}",
    "elevation-profile.panel.close": "Cerrar el perfil",
    "elevation-profile.panel.resize": "Altura del perfil",
    "elevation-profile.figure.distance": "Distancia",
    "elevation-profile.figure.ascent": "Subida",
    "elevation-profile.figure.descent": "Bajada",
    "elevation-profile.figure.lowest": "Punto más bajo",
    "elevation-profile.figure.highest": "Punto más alto",
    "elevation-profile.figure.walking": "Tiempo a pie",
    "elevation-profile.chart.start": "Salida",
    "elevation-profile.chart.end": "Llegada",
    "elevation-profile.cursor.label": "Posición en el trazado",
    "elevation-profile.cursor.value": "{0} desde la salida, altitud {1}, pendiente {2}",
    "elevation-profile.key.title": "Pendiente",
    "elevation-profile.key.between": "{0}–{1} %",
    "elevation-profile.key.over": "> {0} %",
    "elevation-profile.credits": "Altitudes:",
    "elevation-profile.retry": "Reintentar",
    "elevation-profile.state.loading": "Calculando el perfil…",
    "elevation-profile.state.ready": "Perfil mostrado: {0}, {1} de subida, {2} de bajada.",
    "elevation-profile.refusal.notFound":
        "No se encuentra este trazado en el mapa: no se puede calcular su perfil.",
    "elevation-profile.refusal.notALine": "Este elemento no es un trazado: no tiene perfil.",
    "elevation-profile.refusal.inPieces":
        "Este trazado está en varios tramos separados: no se puede dibujar su perfil de principio a fin.",
    "elevation-profile.refusal.tooLong":
        "Este trazado es demasiado largo para calcular aquí su perfil.",
    "elevation-profile.refusal.unreachable":
        "No se han podido leer las altitudes. Compruebe la conexión e inténtelo de nuevo.",
    "elevation-profile.refusal.offline":
        "Perfil no disponible sin conexión: no se guardó en una preparación sin conexión.",
    "elevation-profile.refusal.noElevation":
        "No hay datos de altitud disponibles para este trazado.",
    "elevation-profile.refusal.disabled": "El perfil altimétrico está desactivado en este mapa.",
    "elevation-profile.kept.all": "Perfiles altimétricos guardados: {0}.",
    "elevation-profile.kept.some": "Perfiles altimétricos guardados: {0} de {1}.",
} satisfies Record<string, string>;

export default panelEs;
