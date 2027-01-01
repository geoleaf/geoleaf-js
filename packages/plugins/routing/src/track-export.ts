/*!
 * @geoleaf-plugins/routing — A track leaves the map
 *
 * What the panel and the cards call to export a track. The writing itself is fetched on demand.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import {
    findLine,
    getGeoLeaf,
    getUINotifications,
    isUnknownRecord,
    savesThroughShareSheet,
    tLabel,
} from "@geoleaf/host-runtime";
import { resolveName, type CircuitTarget } from "./entry-point.js";
import type { RouteResult, Waypoint } from "./model.js";
import { decodePolyline } from "./polyline.js";

/** A position of the data, with or without an altitude. */
type LinePosition = readonly [number, number, ...number[]];

/** What a file is made of. */
export interface TrackSource {
    readonly name: string;
    /** The pieces of the line: a hole between two of them stays a hole. */
    readonly parts: readonly (readonly LinePosition[])[];
    readonly stops: readonly { readonly name: string; readonly coordinates: LinePosition }[];
    /** Who made the line; may hold markup. */
    readonly credits: readonly string[];
}

/** The slice of a stored layer read here. */
interface StoredLayer {
    readonly label?: string;
    readonly config?: {
        readonly attributes?: unknown;
        readonly data?: { readonly attribution?: unknown; readonly licence?: unknown };
    };
}

type Writer = typeof import("./gpx-file.js");
let writer: Writer | null = null;

/** Hands a track to the writer: at once when it is there, a gesture does not survive a wait. */
function withWriter(use: (w: Writer) => Promise<void>): void {
    if (writer) {
        void use(writer);
        return;
    }
    import("./gpx-file.js").then(
        (loaded) => {
            writer = loaded;
            return use(loaded);
        },
        () => getUINotifications()?.error(tLabel("routing.gpx.failed"))
    );
}

/** Exports a track; `isAhead`, only readies what its press will need, where that matters. */
function send(source: TrackSource | null, isAhead: boolean): void {
    if (!source) return;
    if (!isAhead) withWriter((w) => w.exportTrack(source));
    else if (savesThroughShareSheet()) withWriter((w) => w.prepare(source));
}

/**
 * Exports a computed itinerary.
 *
 * ⚠️ The stops are those the user gave, with the names they gave: several engines answer snapped
 * points without any.
 *
 * @param route The route.
 * @param stops The stops it was computed for.
 * @param isAhead Only gets ready for a press to come.
 */
export function exportItinerary(
    route: RouteResult,
    stops: readonly Waypoint[],
    isAhead = false
): void {
    const named = stops.map(({ name, coordinates }, i) => {
        const role = i === 0 ? "origin" : i === stops.length - 1 ? "destination" : "via";
        return { name: name || tLabel(`routing.step.${role}`), coordinates };
    });
    const name = `${named[0]?.name} – ${named[named.length - 1]?.name}`;
    const parts = [decodePolyline(route.geometry, 5)];
    send({ name, parts, stops: named, credits: [route.attribution] }, isAhead);
}

/** Every member is optional, and read as `unknown` where it comes from a profile. */
function isStoredLayer(value: unknown): value is StoredLayer {
    return isUnknownRecord(value);
}

/** The layer as the map holds it. */
function storedLayer(layerId = ""): StoredLayer | undefined {
    const layer: unknown = getGeoLeaf()?.GeoJSON?.getLayerById?.(layerId);
    return isStoredLayer(layer) ? layer : undefined;
}

/** Who made the data of a layer, and under which licence. */
function creditsOf(layer: StoredLayer | undefined): string[] {
    const { attribution, licence } = layer?.config?.data ?? {};
    return [attribution, licence].filter((c): c is string => typeof c === "string");
}

/**
 * Exports the clicked line, whatever it is made of: a circuit in several pieces cannot be followed,
 * and can be carried away.
 *
 * @param target The feature whose card carries the button.
 * @param isAhead Only gets ready for a press to come.
 */
export function exportCircuit(target: CircuitTarget, isAhead = false): void {
    const found = findLine(target);
    if (!found.ok) {
        if (!isAhead) getUINotifications()?.warning(tLabel("routing.gpx.notFound"));
        return;
    }
    const layer = storedLayer(target.layerId);
    const named = resolveName(target.properties) ?? resolveName(found.feature.properties ?? {});
    const name = named ?? layer?.label ?? "GeoLeaf";
    send({ name, parts: found.parts, stops: [], credits: creditsOf(layer) }, isAhead);
}

/** Whether an event says what was clicked; each member is read as optional. */
function isClicked(value: unknown): value is CircuitTarget {
    return isUnknownRecord(value);
}

/**
 * Readies the file of a circuit as its card opens — for the layers whose card has the button, and
 * the devices that need it.
 *
 * @param action The identifier of the button.
 */
export function readyOnCard(action: string): void {
    document.addEventListener("geoleaf:feature:click", (event) => {
        const detail: unknown = event instanceof CustomEvent ? event.detail : null;
        if (!isClicked(detail) || !savesThroughShareSheet()) return;
        const fields = JSON.stringify(storedLayer(detail.layerId)?.config?.attributes ?? "");
        if (fields.includes(`"${action}"`)) exportCircuit(detail, true);
    });
}
