/*!
 * @geoleaf-plugins/routing — Stop pins
 *
 * A pin on every stop of the itinerary, from the moment it is given: before any computation, and
 * whether or not an engine answers.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getGeoLeaf, tLabel } from "@geoleaf/host-runtime";
import { roleAt } from "./composition.js";
import type { Waypoint } from "./model.js";

/** The members of the map adapter this module calls. */
interface PinMap {
    createMarker(id: string, position: { lat: number; lng: number }, options: object): void;
    removeMarker(id: string): void;
}

type Role = ReturnType<typeof roleAt>;

/** A drop whose tip is the place, drawn in the colour of its class. */
const DROP =
    '<svg viewBox="0 0 24 32"><path fill="currentColor" stroke="#ffffff" stroke-width="1.5" d="M12 31C12 31 23 19.5 23 12A11 11 0 0 0 1 12C1 19.5 12 31 12 31z"/></svg>';

/**
 * The look of each role. The stylesheet gives the colours and writes the rank, by a counter: the
 * pins are put on the map in travel order, like the rows of the list.
 */
const LOOKS: Readonly<Record<Role, { className: string; width: number; height: number }>> = {
    origin: { className: "gl-routing-pin gl-routing-pin--origin", width: 33, height: 44 },
    via: { className: "gl-routing-pin gl-routing-pin--via", width: 24, height: 32 },
    destination: { className: "gl-routing-pin gl-routing-pin--destination", width: 33, height: 44 },
};

/** The pins on the map, by marker id. */
let shown: string[] = [];

/** Whether a map can carry the pins. */
function isPinMap(map: unknown): map is PinMap {
    return (
        typeof map === "object" &&
        map !== null &&
        "createMarker" in map &&
        typeof map.createMarker === "function" &&
        "removeMarker" in map &&
        typeof map.removeMarker === "function"
    );
}

function pinMap(): PinMap | null {
    const map: unknown = getGeoLeaf()?.Core?.getMap?.();
    return isPinMap(map) ? map : null;
}

function nameOf(role: Role): string {
    if (role === "origin") return tLabel("routing.step.origin");
    if (role === "destination") return tLabel("routing.step.destination");
    return tLabel("routing.step.via");
}

/** Whether pins stand on the map: they carry the ranks, which the layer need not write again. */
export function arePinsShown(): boolean {
    return shown.length > 0;
}

/**
 * Puts a pin on every stop, and takes the previous ones away. Without a map, does nothing.
 *
 * @param stops - The itinerary, in travel order; none clears the map.
 * @param isOriginMissing - The one stop is the arrival: its pin says so, and is the second.
 */
export function showStopPins(stops: readonly Waypoint[], isOriginMissing = false): void {
    const map = pinMap();
    for (const id of shown) map?.removeMarker(id);
    shown = [];
    if (!map) return;
    const before = isOriginMissing ? 1 : 0;
    stops.forEach((stop, i) => {
        const role = roleAt(i + before, stops.length + before);
        const { className, width, height } = LOOKS[role];
        const id = `__gl_routing_stop_${i}`;
        const [lng, lat] = stop.coordinates;
        map.createMarker(
            id,
            { lat, lng },
            {
                className: isOriginMissing ? `${className} gl-routing-pin--second` : className,
                icon: DROP,
                iconSize: [width, height],
                iconAnchor: [width / 2, height],
                title: stop.name ? `${nameOf(role)} : ${stop.name}` : nameOf(role),
            }
        );
        shown.push(id);
    });
}
