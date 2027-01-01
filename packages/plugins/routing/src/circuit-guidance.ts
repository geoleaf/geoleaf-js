/*!
 * @geoleaf-plugins/routing — Following a circuit
 *
 * From the card of a line to a guidance along it, without an engine and without the network.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { findLine, getUINotifications, Log, tLabel } from "@geoleaf/host-runtime";
import { circuitRoute } from "./circuit-route.js";
import type { CircuitTarget } from "./entry-point.js";
import { isGuidanceReachable, loadGuidance } from "./guidance.js";
import { decodePolyline } from "./polyline.js";

/** Why a circuit cannot be followed, each with its own sentence. */
type CircuitRefusal = "notFound" | "inPieces" | "noGuidance";

/**
 * Tells the user why nothing starts.
 *
 * ⚠️ In the page's notifications and not in the itinerary panel: the panel is not open, and the
 * gesture came from a card that has just closed.
 *
 * @param why The refusal.
 */
function refuse(why: CircuitRefusal): void {
    const text = tLabel(`routing.circuit.${why}`);
    const notifications = getUINotifications();
    if (notifications) notifications.warning(text);
    else Log.warn(`[routing] ${text}`);
}

/**
 * Starts a guidance along the clicked line.
 *
 * ⚠️ The button of a card cannot be withheld when guidance is missing — the core renders it from
 * the profile, and knows only whether a plugin is LOADED, which a lazy one never is. So the
 * refusal is said at the press.
 *
 * @param target The feature whose card carried the button.
 */
export async function startCircuit(target: CircuitTarget): Promise<void> {
    if (!isGuidanceReachable()) return refuse("noGuidance");
    const found = findLine(target);
    if (!found.ok) return refuse("notFound");
    const circuit = circuitRoute(found.parts);
    if (!circuit.ok) return refuse("inPieces");

    const nav = await loadGuidance();
    if (!nav) return refuse("noGuidance");
    nav.start(circuit.route, circuit.line, {
        kind: "circuit",
        elevationLine: circuit.elevationLine,
        // Guidance asks for nothing on a circuit. A version that does not know the kind would, and
        // gets a refusal rather than an engine: the way back is the circuit, not another route.
        recompute: () => Promise.resolve({ ok: false, reason: "refused" }),
        decodeGeometry: (geometry) => decodePolyline(geometry, 5),
    });
}
