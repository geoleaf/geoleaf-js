/*!
 * @geoleaf-plugins/routing — Entry points from a feature's card
 *
 * Listens for the profile-declared action buttons: one turns the clicked feature into a destination,
 * the other follows the clicked line.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { Waypoint } from "./model.js";
import { findLine, Log, sewLine, tLabel } from "@geoleaf/host-runtime";
import { getPluginConfig } from "./config.js";

/**
 * ## Why the button is declared in the PROFILE and not here
 *
 * The seam already exists: `feature-info` renders an `action` widget on both the popup and the
 * side panel, from a single dispatch table, and its guard is written. Placing the button from the
 * plugin would mean the core referencing a plugin — the boundary the repository keeps.
 *
 * ## Why the POI becomes the DESTINATION and not a via
 *
 * The operator starts from a POI they are already looking at, and wants to go there. The original
 * specification made this a P2 convenience that "adds it as a stop"; that is the wrong way round —
 * adding a stop to an itinerary that does not exist yet has no meaning, and being taken to a
 * destination does.
 *
 * ## Why `close()` comes from the event and is never `FeatureInfo.close()`
 *
 * The detail carries a `close` closure that shuts **the surface the button was rendered in** —
 * the popup or the side panel, never both. `GeoLeaf.FeatureInfo.close()` closes both and emits a
 * panel-close event: a popup button calling it would shut an unrelated side panel and announce
 * something nobody did.
 *
 * ## What `payloadFields` costs if it is forgotten
 *
 * Without it, `properties` arrives as `{}` — the default goes to confidentiality, because this is
 * a document event any script on the page can hear. The destination would then carry coordinates
 * and no name, and the step list would read "Étape 2" with nothing beside it. The profile must
 * NAME the label field; this module reads which one from its own configuration.
 */

/**
 * The feature a button of its card was pressed on.
 *
 * Declared here and not imported: the type reaches the published declarations, and
 * `@geoleaf/host-runtime` is not on the registry.
 */
export interface CircuitTarget {
    /** Layer of the feature. */
    readonly layerId?: string;
    /** Its identifier, `null` when the data declares none. */
    readonly featureId?: string | number | null;
    /** Where it was clicked. */
    readonly lngLat?: { readonly lat: number; readonly lng: number };
    /** What the button sends of it: tells two lines apart that share a path. */
    readonly properties?: Record<string, unknown>;
}

/** The slice of the action event this module reads. */
export interface ActionDetail extends CircuitTarget {
    readonly actionId: string;
    readonly properties: Record<string, unknown>;
    readonly close?: () => void;
}

/** The `actionId` the profile must declare for this plugin's button. */
const ACTION_ID = "routing.destination";

/** The `actionId` of the button that follows a line. */
const CIRCUIT_ACTION_ID = "routing.circuit";

/** The `actionId` of the button that exports a line. */
const GPX_ACTION_ID = "routing.gpx";

/**
 * The `actionId` a profile must declare on its `feature-info` action widget.
 *
 * A function and not the constant, because the façade may only DELEGATE — `check-facade-purity`
 * refuses a member that returns a value rather than calling something, and it is right to: the
 * day this stops being a literal, a façade that had inlined it would be the one place nobody
 * thinks to look.
 *
 * @returns The identifier.
 */
export function actionId(): string {
    return ACTION_ID;
}

/**
 * The `actionId` a profile must declare for the button that starts guidance along a line.
 *
 * @returns The identifier.
 */
export function circuitActionId(): string {
    return CIRCUIT_ACTION_ID;
}

/**
 * The `actionId` a profile must declare for the button that exports a line as a GPX file.
 *
 * @returns The identifier.
 */
export function gpxActionId(): string {
    return GPX_ACTION_ID;
}

/** Layers already reported by {@link departureOf}: said once, not at every click. */
const reported = new Set<string>();

/**
 * Where a clicked line starts.
 *
 * Going to a circuit means going to its start, not to the place the finger landed on. The start is
 * the one guidance along the circuit begins at: the first vertex of its sewn line. A circuit that
 * cannot be sewn still has the first vertex of its data.
 *
 * @param target The clicked feature.
 * @returns The start, or `null` when the feature is not a line or cannot be found again.
 */
function departureOf(target: CircuitTarget): readonly [number, number] | null {
    const found = findLine(target);
    if (found.ok) {
        const start = (sewLine(found.parts) ?? found.parts[0])?.[0];
        return start ? [start[0], start[1]] : null;
    }
    const layerId = target.layerId ?? "";
    if (found.reason === "not-found" && !reported.has(layerId)) {
        reported.add(layerId);
        Log.warn(
            `[routing] clicked feature not found again in layer "${layerId}" — going to the clicked ` +
                "point. Features without an `id`? Declare one."
        );
    }
    return null;
}

/**
 * Turns one action event into a destination.
 *
 * ⚠️ NOT exported: the listener has to filter, close the surface and hand over in the right ORDER,
 * and a test that called this alone would prove none of it. It is exercised through
 * `wireEntryPoint` and a dispatched event instead.
 *
 * @param detail The event detail.
 * @returns The destination, or `null` when the event carries no position.
 */
function destinationFromAction(detail: ActionDetail): Waypoint | null {
    const ll = detail.lngLat;
    // No position, no destination. Answering with `[0, 0]` would route the user to the Gulf of
    // Guinea, which is a real place and therefore a route that succeeds.
    if (typeof ll?.lng !== "number" || typeof ll.lat !== "number") return null;

    const departure = departureOf(detail);
    const named = resolveName(detail.properties);
    // Under the circuit's bare name, the last stop read as where the circuit leads.
    const name =
        named && departure
            ? tLabel("routing.circuit.start", "{0}").replace("{0}", () => named)
            : named;

    return {
        coordinates: departure ?? [ll.lng, ll.lat],
        ...(name ? { name } : {}),
    };
}

/**
 * Subscribes to one button.
 *
 * @param button.action The identifier of the button.
 * @param button.isCardKept `true` for a button that leaves the map, and the card, as they are.
 * @param read What the button hands over; `null` ignores the click, its card left open.
 * @param then Receives it.
 * @returns A function that unsubscribes.
 */
function wireAction<T>(
    { action, isCardKept = false }: { action: string; isCardKept?: boolean },
    read: (detail: ActionDetail) => T | null,
    then: (value: T) => void
): () => void {
    const listener = (e: Event): void => {
        const detail = (e as CustomEvent<ActionDetail>).detail;
        const value = detail?.actionId === action ? read(detail) : null;
        if (value === null) return;
        // Close the surface FIRST: the panel that opens next takes focus, and closing a popup
        // after something else has claimed focus returns it to nowhere.
        if (!isCardKept) detail.close?.();
        then(value);
    };

    // ⚠️ A raw `document` listener and not `GeoLeaf.Events.on`: the detail carries a live DOM node
    // and two closures, so the key lives in the RAW event map. The sanitising bus would have
    // delivered them as `{}` and `undefined` — without any error.
    document.addEventListener("geoleaf:popup:action", listener);
    return () => document.removeEventListener("geoleaf:popup:action", listener);
}

/**
 * Subscribes to the button that follows a line.
 *
 * @param onCircuit Called with the feature, its card already closed.
 * @returns A function that unsubscribes.
 */
export function wireCircuitEntry(onCircuit: (target: CircuitTarget) => void): () => void {
    return wireAction({ action: CIRCUIT_ACTION_ID }, (detail) => detail, onCircuit);
}

/**
 * Subscribes to the button that exports a line. Its card stays open: the next thing one does with a
 * circuit just saved is often to follow it.
 *
 * @param onExport Called with the feature.
 * @returns A function that unsubscribes.
 */
export function wireGpxEntry(onExport: (target: CircuitTarget) => void): () => void {
    return wireAction({ action: GPX_ACTION_ID, isCardKept: true }, (detail) => detail, onExport);
}

/**
 * Subscribes to the button that makes a feature the destination.
 *
 * @param onDestination Called with the destination, the card already closed.
 * @returns A function that unsubscribes.
 */
export function wireEntryPoint(onDestination: (destination: Waypoint) => void): () => void {
    return wireAction({ action: ACTION_ID }, destinationFromAction, onDestination);
}

/**
 * Which feature properties may carry the POI's label, in order of preference.
 *
 * Configurable because profiles differ, and because guessing is worse than asking: picking "the
 * first string property" would name a destination after a status code or an identifier, and the
 * user would have no way to know why.
 *
 * ⚠️ A LIST since 26/08/2026, and it is not a convenience. The button is declared PER LAYER in
 * the profile, while this setting is global to the plugin — so a profile whose layers spell
 * their label differently could only ever name one of them. Measured on a demonstration profile:
 * `Name`, `title`, `name`, `ville`, `place`, `vernacularName` — six layers, six spellings. The
 * single-string form still works and means a list of one.
 *
 * @returns The candidate property names.
 */
function labelFields(): readonly string[] {
    const v = getPluginConfig().labelField;
    if (typeof v === "string" && v.length > 0) return [v];
    if (Array.isArray(v)) {
        const named = v.filter((k): k is string => typeof k === "string" && k.length > 0);
        if (named.length > 0) return named;
    }
    return ["name"];
}

/**
 * The destination name, from the first candidate property the feature actually carries.
 *
 * ⚠️ Reads what the event DELIVERED, which the profile's `payloadFields` has already filtered.
 * A candidate named here but absent from that white-list can never match — the two lists have
 * to agree, and nothing but this comment says so.
 *
 * @param properties The filtered property bag from the action event.
 * @returns The name, or `undefined` when no candidate is present and non-empty.
 */
export function resolveName(properties: Record<string, unknown> | undefined): string | undefined {
    for (const field of labelFields()) {
        const raw = properties?.[field];
        if (typeof raw === "string" && raw.length > 0) return raw;
    }
    return undefined;
}
