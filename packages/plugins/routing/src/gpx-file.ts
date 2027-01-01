/*!
 * @geoleaf-plugins/routing — The GPX file of a track
 *
 * An itinerary or a circuit, with its altitudes when they are known, written and handed to the
 * device. Fetched the first time a file is asked for.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import {
    downloadBlob,
    getGeoLeaf,
    isUnknownRecord,
    getUINotifications,
    metresBetween,
    savesThroughShareSheet,
    stripMarkup,
    tLabel,
    writeGpx,
    type LinePosition,
} from "@geoleaf/host-runtime";
import type { TrackSource } from "./track-export.js";

/** How long a file waits for its altitudes, in MILLISECONDS: past it, it leaves without them. */
const PATIENCE_MS = 10_000;

/** Longest file name, extension left out: some systems refuse more than 255 BYTES. */
const MAX_NAME = 80;

/** The slice of a profile read here. */
interface Profile {
    readonly distances: ArrayLike<number>;
    readonly elevations: ArrayLike<number>;
    readonly credits: readonly string[];
}

/** What `GeoLeaf.ElevationProfile` answers: read by shape, the plugin is not a dependency. */
interface ElevationEntry {
    compute?(
        line: readonly LinePosition[],
        options: { signal: AbortSignal }
    ): Promise<{ ok: true; profile: Profile } | { ok: false }>;
}

/** The parts of a track, every vertex with the altitude known for it. */
interface Elevated {
    readonly parts: readonly (readonly LinePosition[])[];
    readonly credits: readonly string[];
}

/**
 * The altitude a vertex carries.
 *
 * ⚠️ A part whose altitudes are ALL zero has none: several exporters write `0` for « unknown ».
 */
function carriedAltitudes(part: readonly LinePosition[]): (number | undefined)[] {
    const carried = part.map((vertex) => vertex[2]);
    return carried.some((z) => z) ? carried : part.map(() => undefined);
}

/** The position with its altitude, or alone without one. */
function at([lon, lat]: LinePosition, altitude: number | undefined): LinePosition {
    return altitude === undefined ? [lon, lat] : [lon, lat, altitude];
}

/** A track with the altitudes of its own data, and no other. */
function asCarried(parts: TrackSource["parts"]): Elevated {
    return {
        parts: parts.map((part) => {
            const carried = carriedAltitudes(part);
            return part.map((vertex, i) => at(vertex, carried[i]));
        }),
        credits: [],
    };
}

/**
 * Reads a profile at the vertices of its line.
 *
 * The profile is evenly spaced, the vertices are not: each takes the altitude at its own distance
 * from the start, brought to the profile's own length — the two are measured apart.
 *
 * @param part The line.
 * @param profile Its profile.
 * @returns One altitude per vertex, to the decimetre.
 */
function altitudesAt(part: readonly LinePosition[], profile: Profile): (number | undefined)[] {
    const { distances, elevations } = profile;
    const last = distances.length - 1;
    const walked = [0];
    part.forEach((vertex, i) => {
        const previous = part[i - 1];
        if (previous) walked.push((walked[i - 1] ?? 0) + metresBetween(previous, vertex));
    });
    const scale = (distances[last] ?? 0) / (walked[walked.length - 1] || 1);
    let k = 1;
    return walked.map((metres) => {
        const d = metres * scale;
        while (k < last && (distances[k] ?? 0) < d) k++;
        const [from = 0, to = 0] = [distances[k - 1], distances[k]];
        const [low = NaN, high = NaN] = [elevations[k - 1], elevations[k]];
        const share = to > from ? Math.min(1, Math.max(0, (d - from) / (to - from))) : 0;
        const altitude = low + (high - low) * share;
        return Number.isFinite(altitude) ? Math.round(altitude * 10) / 10 : undefined;
    });
}

/** Whether the plugin is on the page; `compute` itself is checked at the call. */
function isElevationEntry(value: unknown): value is ElevationEntry {
    return isUnknownRecord(value);
}

/**
 * Completes the altitudes of a track: those of its data first, the elevation profile for the rest.
 *
 * No vertex is added nor lost. A part whose profile cannot be had keeps what its data says.
 *
 * @param parts The parts of the track.
 * @returns The parts, and the credits of the altitudes read elsewhere. Never rejects.
 */
async function elevate(parts: TrackSource["parts"]): Promise<Elevated> {
    const found: unknown = getGeoLeaf()?.["ElevationProfile"];
    const entry = isElevationEntry(found) ? found : null;
    const signal = AbortSignal.timeout(PATIENCE_MS);
    const credits = new Set<string>();
    const out: LinePosition[][] = [];
    for (const part of parts) {
        const carried = carriedAltitudes(part);
        let read: (number | undefined)[] = [];
        if (carried.includes(undefined) && !signal.aborted) {
            // The data's own line, altitudes included: those kept for offline use are found by it.
            const answer = await entry?.compute?.(part, { signal }).catch(() => null);
            if (answer?.ok) {
                read = altitudesAt(part, answer.profile);
                answer.profile.credits.forEach((credit) => credits.add(credit));
            }
        }
        out.push(part.map((vertex, i) => at(vertex, carried[i] ?? read[i])));
    }
    return { parts: out, credits: [...credits] };
}

/** A name a file can have: what a system forbids in one becomes a space. */
function fileName(title: string): string {
    const clean = [...title]
        .map((c) => (c < " " || '\\/:*?"<>|'.includes(c) ? " " : c))
        .join("")
        .replace(/\s+/g, " ")
        .trim()
        // A leading dot hides the file, a trailing one is refused.
        .replace(/^\.+|\.+$/g, "");
    return `${[...clean].slice(0, MAX_NAME).join("").trim() || "GeoLeaf"}.gpx`;
}

/** Writes the file and hands it over, synchronously: on iOS the gesture must still be warm. */
function save(source: TrackSource, { parts, credits }: Elevated): void {
    const text = (credit: string): string => stripMarkup(credit).replace(/\s+/g, " ").trim();
    const sources = new Set([...source.credits, ...credits].map(text).filter(Boolean));
    const stops = source.stops.map((stop) => ({
        name: stop.name,
        geometry: { type: "Point", coordinates: stop.coordinates },
    }));
    const track = {
        name: source.name,
        geometry: { type: "MultiLineString", coordinates: parts },
    };
    // Waypoints before the track: the format orders them.
    const gpx = writeGpx([...stops, track], source.name, [...sources]);
    void downloadBlob(new Blob([gpx], { type: "application/gpx+xml" }), fileName(source.name));
    if (parts.some((part) => part.some((vertex) => vertex[2] === undefined))) {
        getUINotifications()?.info(tLabel("routing.gpx.noAltitude"));
    }
}

/** The track whose altitudes were asked for ahead of the press, and what came back so far. */
let prepared: { readonly key: string; elevated: Elevated | null } | null = null;
/** A file is waiting for its altitudes: a second press waits for the first. */
let isWaiting = false;

const keyOf = (source: TrackSource): string => JSON.stringify(source.parts);

/**
 * Asks for the altitudes of a track before its button is pressed.
 *
 * @param source The track.
 */
export async function prepare(source: TrackSource): Promise<void> {
    const key = keyOf(source);
    if (prepared?.key === key) return;
    const entry: NonNullable<typeof prepared> = { key, elevated: null };
    prepared = entry;
    entry.elevated = await elevate(source.parts);
}

/**
 * Hands the file of a track over.
 *
 * Where a file goes through the share sheet, it leaves at the press with the altitudes at hand:
 * the sheet does not open after a wait. Everywhere else it waits for them, within reason.
 *
 * @param source The track.
 */
export async function exportTrack(source: TrackSource): Promise<void> {
    const ready = prepared?.key === keyOf(source) ? prepared.elevated : null;
    if (ready) return save(source, ready);
    if (savesThroughShareSheet()) return save(source, asCarried(source.parts));
    if (isWaiting) return;
    isWaiting = true;
    try {
        save(source, await elevate(source.parts));
    } finally {
        isWaiting = false;
    }
}
