/*!
 * @geoleaf-plugins/elevation-profile — The line in what is left of the map
 *
 * As the curve appears, and once more when the relief is drawn: the map is the user's afterwards.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { coveredInsets, getNativeMap, type Insets } from "@geoleaf/host-runtime";
import type { Position } from "./elevation-outcome.js";
import { cameraFor, type HighVertex, type Place } from "./tilted-fit.js";

type MoveEvent = "movestart" | "idle";

/** The slice of a MapLibre map used here. */
interface FittableMap {
    getContainer(): HTMLElement;
    easeTo(options: object, eventData: object): unknown;
    getBearing(): number;
    getPitch(): number;
    getVerticalFieldOfView(): number;
    /** The relief, when the basemap draws it. */
    getTerrain(): { readonly exaggeration?: number } | null | undefined;
    /** Height of the ground as drawn; `0` where its tiles have not arrived. */
    queryTerrainElevation(position: [number, number]): number | null;
    on(event: MoveEvent, listener: (event: object) => void): unknown;
    off(event: MoveEvent, listener: (event: object) => void): unknown;
}

/** The line, with the altitude of each of its points. */
interface HighLine {
    readonly positions: readonly Position[];
    readonly elevations: ArrayLike<number>;
}

/**
 * Carried by the events of our own moves. Not a flag held during the call: asked from a listener,
 * the engine announces a move after the call has returned.
 */
const OURS = { glElevationProfile: true } as const;
/** Room kept around the line, in px — then less, on a map most of which is covered. */
const MARGINS = [32, 12, 0] as const;
/** Least size of the place left, in px: below, the margin is given up. */
const LEAST_PLACE = 60;
const MOVE_MS = 600;
/** A line of a few metres would be looked at from the ground. */
const CLOSEST_ZOOM = 17;
/** Moves made at most once the map is drawn: the ground under the centre may differ by then. */
const MOST_CORRECTIONS = 2;
/** A camera this close to the one wanted is left alone: in zoom levels, and in px. */
const SAME_ZOOM = 0.02;
const SAME_PX = 4;

/** The line with each longitude next to the one before: across the antimeridian, it goes on. */
function unrolled(line: readonly Position[]): [number, number][] {
    const out: [number, number][] = [];
    for (const [lon, lat] of line) {
        const before = out[out.length - 1]?.[0] ?? lon;
        out.push([lon - 360 * Math.round((lon - before) / 360), lat]);
    }
    return out;
}

/**
 * What covers the map once the panel has finished sliding in: the panel, the open card, and the
 * map's credits, which the panel pushes up.
 */
function insetsWith(container: HTMLElement, panel: HTMLElement): Insets {
    // Everywhere and not only in the container: an application may move them out of it.
    const credits = document.querySelector<HTMLElement>(".maplibregl-ctrl-attrib");
    // Left out of the measure, then counted with the panel: pushed up on a short screen, they come
    // nearer to the top of the map than to its bottom, and would be taken for something up there.
    const visibility = credits?.style.visibility ?? "";
    credits?.style.setProperty("visibility", "hidden");
    const covered = coveredInsets(container, [".gl-poi-sidepanel.open"]);
    credits?.style.setProperty("visibility", visibility);
    // ⚠️ From the heights and not the places: the panel is still below the screen, and the credits
    // still at the bottom of the map.
    const box = container.getBoundingClientRect();
    const hidden = box.bottom - (window.innerHeight - panel.offsetHeight);
    const bottom = Math.max(0, hidden) + (credits?.offsetHeight ?? 0);
    return { ...covered, bottom: Math.max(covered.bottom, bottom) };
}

/** The part of the map left for the line, or `null` when nothing is. */
function placeLeft(container: HTMLElement, panel: HTMLElement): Place | null {
    const { width, height } = container.getBoundingClientRect();
    const covered = insetsWith(container, panel);
    for (const margin of MARGINS) {
        const place = {
            left: covered.left + margin,
            top: covered.top + margin,
            right: width - covered.right - margin,
            bottom: height - covered.bottom - margin,
        };
        const least = margin > 0 ? LEAST_PLACE : 1;
        if (place.right - place.left >= least && place.bottom - place.top >= least) return place;
    }
    return null;
}

/** The altitude of the point of the line nearest to a place: the ground there, near enough. */
function heightNear(line: readonly HighVertex[], lon: number, lat: number): number {
    let nearest = Infinity;
    let height = 0;
    const narrowing = Math.cos((lat * Math.PI) / 180);
    for (const [x, y, h] of line) {
        const away = ((x - lon) * narrowing) ** 2 + (y - lat) ** 2;
        if (away < nearest) [nearest, height] = [away, h];
    }
    return height;
}

/** The line as the map draws it: on the relief, stretched as the map stretches it, or flat. */
function asDrawn(map: FittableMap, { positions, elevations }: HighLine): HighVertex[] {
    const terrain = map.getTerrain();
    const stretch = terrain ? (terrain.exaggeration ?? 1) : 0;
    return unrolled(positions).map(([lon, lat], i) => [lon, lat, (elevations[i] ?? 0) * stretch]);
}

/** The camera that shows the line, or `null` when nothing is left of the map. */
function wantedCamera(
    map: FittableMap,
    line: HighLine,
    panel: HTMLElement
): ReturnType<typeof cameraFor> {
    const container = map.getContainer();
    const place = placeLeft(container, panel);
    if (!place) return null;
    const { width, height } = container.getBoundingClientRect();
    const vertices = asDrawn(map, line);
    const view = {
        bearing: map.getBearing(),
        pitch: map.getPitch(),
        fieldOfView: map.getVerticalFieldOfView(),
        width,
        height,
    };
    // `0` is also what the map answers before its tiles arrive: the line knows better.
    const groundAt = (lon: number, lat: number): number =>
        map.queryTerrainElevation([lon, lat]) || heightNear(vertices, lon, lat);
    return cameraFor(vertices, view, place, groundAt, CLOSEST_ZOOM);
}

type Camera = NonNullable<ReturnType<typeof cameraFor>>;

/** Whether two cameras show the same picture, near enough. */
function same(a: Camera, b: Camera): boolean {
    const px = (512 * 2 ** a.zoom) / 360;
    return (
        Math.abs(a.zoom - b.zoom) < SAME_ZOOM &&
        Math.abs(a.center[0] - b.center[0]) * px < SAME_PX &&
        Math.abs(a.center[1] - b.center[1]) * px < SAME_PX
    );
}

/**
 * Brings the line into the part of the map that the panel and the open card leave free. The map keeps
 * its tilt and its bearing.
 *
 * The camera is computed from the altitudes of the line, and the map moves once. It moves again only
 * if the relief, once drawn, puts the ground elsewhere than the line said. Any other move ends it: the
 * map is then in someone's hands.
 *
 * @param line The line.
 * @param panel The panel, open.
 * @returns Gives up the corrections: to call when the panel closes.
 */
export function frameLine(line: HighLine, panel: HTMLElement): () => void {
    const map = getNativeMap<FittableMap>();
    if (!map) return () => undefined;
    let shown: Camera | null = null;
    let corrections = 0;

    const move = (): boolean => {
        const camera = wantedCamera(map, line, panel);
        if (!camera || (shown && same(shown, camera))) return false;
        shown = camera;
        // ⚠️ Not `essential`: the engine then spares whoever asked for less motion.
        map.easeTo({ ...camera, duration: MOVE_MS }, OURS);
        return true;
    };
    const onDrawn = (): void => {
        corrections++;
        if (!move() || corrections === MOST_CORRECTIONS) stop();
    };
    const onStart = (event: object): void => {
        if (!("glElevationProfile" in event)) stop();
    };
    const stop = (): void => {
        map.off("movestart", onStart);
        map.off("idle", onDrawn);
    };
    if (!move()) return () => undefined;
    map.on("movestart", onStart);
    map.on("idle", onDrawn);
    return stop;
}
