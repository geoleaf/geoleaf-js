/*!
 * @geoleaf-plugins/routing — English dictionary
 *
 * The English counterpart of `lang-fr.ts`. A shape test asserts both files declare the SAME key
 * set — a key present on one side only resolves to nothing and falls back silently.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted ("<plugin>.toolbar.button"). `GeoLeaf.I18n.getLabel`
// indexes the merged table directly and never splits on "." — a nested dictionary
// resolves to nothing and silently falls back to French (audit C-5).
// `LangDict` makes a missing, extra or nested key a compile error rather than a
// runtime surprise; keep it.
const langTemplateEn: LangDict = {
    "routing.toolbar.button": "Route",
    "routing.add.field": "Address or coordinates (lat, lon)",
    "routing.add.picking": "Finish",
    "routing.add.hint":
        "Click on the map to add stops. The first one is the start, the last one the destination.",
    "routing.add.notCoordinates": "Enter an address, or coordinates as “latitude, longitude”.",
    "routing.add.outOfRange":
        "Those coordinates are not a place: latitude runs −90 to 90, longitude −180 to 180.",
    "routing.add.noMatch": "No place matches that search.",
    "routing.add.searchFailed":
        "The address search did not answer. Try again, or enter coordinates.",
    "routing.panel.clear": "Clear route",
    "routing.panel.compute": "Compute",
    "routing.panel.startGuidance": "Start guidance",
    "routing.panel.exportGpx": "Export as GPX",
    "routing.panel.empty": "No stops yet. Add a start and a destination.",
    "routing.step.origin": "Start",
    "routing.step.destination": "Destination",
    "routing.step.moveUp": "Move “{name}” up",
    "routing.step.moveDown": "Move “{name}” down",
    "routing.step.remove": "Remove “{name}”",
    "routing.steps.label": "Route stops",
    "routing.step.moved": "“{name}”, position {rank} of {count}",
    "routing.mode.hike": "Hiking",
    "routing.leg.straight": "straight line",
    "routing.straight.leg": "No path found: the two points were joined directly.",
    "routing.straight.gap": "The network ends before a stop: the gap is drawn as a straight line.",
    "routing.origin.off": "GPS is off: press “Your position”, or choose a starting point.",
    "routing.step.missing": "To be set",
    "routing.origin.you": "Your position",
    "routing.error.malformed": "The service answered something unreadable.",
    "routing.error.noRoute": "No route between these points.",
    "routing.error.outOfReach": "Trip too long, or outside the area the service covers.",
    "routing.error.unsupportedMode": "This service does not cover this travel mode.",
    "routing.error.capReached": "Maximum number of stops reached.",
    "routing.error.noLayer": "The profile declares no layer to draw the route on.",
    "routing.error.originDenied": "Position denied. Enter a starting point.",
    "routing.error.originNoFix": "Position not known yet. Try again or enter a starting point.",
    "routing.error.originUnavailable": "Geolocation is not available here.",
    "routing.action.destination": "Go",
    "routing.action.circuit": "Follow the trail",
    "routing.action.gpx": "GPX",
    "routing.gpx.noAltitude": "File saved without all its elevations.",
    "routing.gpx.notFound": "This trail cannot be found on the map, so it cannot be exported.",
    "routing.gpx.failed": "The export could not be loaded. Check the connection, then try again.",
    "routing.circuit.start": "Start of {0}",
    "routing.circuit.notFound": "This circuit cannot be found on the map: guidance cannot start.",
    "routing.circuit.inPieces":
        "This circuit is in several separate pieces: it cannot be followed from end to end.",
    "routing.circuit.noGuidance": "Guidance is not available here.",
};

export default langTemplateEn;
