/*!
 * @geoleaf-plugins/guided-tour — An itinerary to look at
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Computes a short itinerary for the steps that explain one, across the middle of the map. An
 * itinerary of the user is never touched: the steps then explain theirs.
 */
import { hostMap, type Stop } from "../tour/host-view.js";
import type { Stage } from "../tour/stage.js";

/** The part of the width of the map the example runs across. */
const SPAN = 0.25;
/** In degrees: a longer one would keep the service, and the user, waiting. */
const LONGEST = 4;

/** Two places either side of the middle of the map. */
function exampleStops(): Stop[] {
    const map = hostMap();
    if (!map) return [];
    const { lng, lat } = map.getCenter();
    const { west, east } = map.getBounds();
    const half = Math.min((east - west) * SPAN, LONGEST) / 2;
    return [{ coordinates: [lng - half, lat] }, { coordinates: [lng + half, lat] }];
}

/** Puts an itinerary in the panel. `false`: the service does not answer, or finds no road. */
export async function playExampleRoute({ host, onLeave }: Stage): Promise<boolean> {
    const { Routing } = host;
    if (!Routing?.getItinerary || !Routing.setItinerary) return false;
    if (Routing.getItinerary().length > 0) return true;
    const stops = exampleStops();
    if (stops.length === 0 || !navigator.onLine) return false;
    onLeave(() => Routing.setItinerary?.([]));
    return Routing.setItinerary(stops);
}
