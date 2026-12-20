/*!
 * @geoleaf-plugins/elevation-profile — The camera that shows a line in relief
 *
 * Where to put the camera, keeping the way it looks, for a line with its altitudes to fill a given
 * part of the screen. Pure arithmetic: no map, no document.
 *
 * The engine's own fit works on the ground seen from straight above. On a tilted map with relief, a
 * mountain path then lands off centre, and partly out of the screen.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** A vertex: longitude, latitude, and the height it is drawn at, in metres. */
export type HighVertex = readonly [lon: number, lat: number, height: number];

/** The way the camera looks, and the size of its picture, in px. */
interface View {
    /** Degrees, clockwise from north. */
    readonly bearing: number;
    /** Degrees, `0` looking straight down. */
    readonly pitch: number;
    /** Vertical field of view, in degrees. */
    readonly fieldOfView: number;
    readonly width: number;
    readonly height: number;
}

/** A part of the screen, in px from its top left corner. */
export interface Place {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}

type Vector = readonly [number, number, number];

const EARTH_CIRCUMFERENCE_M = 40_075_016.7;
/** Size of the world at zoom 0, in px. */
const TILE_PX = 512;
/** Looking for the ground under the centre: each step divides the error on a usual slope. */
const GROUND_STEPS = 12;

const radians = (degrees: number): number => (degrees * Math.PI) / 180;
const dot = (a: Vector, b: Vector): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** `a` less `s` times `b`. */
const less = (a: Vector, s: number, b: Vector): Vector => [
    a[0] - s * b[0],
    a[1] - s * b[1],
    a[2] - s * b[2],
];

const mercatorY = (lat: number): number =>
    0.5 - Math.log(Math.tan(Math.PI / 4 + radians(lat) / 2)) / (2 * Math.PI);
const latitudeOf = (y: number): number =>
    (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** Lowest and highest of the projections of the points on a direction. */
function extent(points: readonly Vector[], direction: Vector): [number, number] {
    let low = Infinity;
    let high = -Infinity;
    for (const point of points) {
        const at = dot(point, direction);
        low = Math.min(low, at);
        high = Math.max(high, at);
    }
    return [low, high];
}

/**
 * One axis of the screen: between which limits the camera may stand along it, by how deep it is.
 *
 * A point is past the edge `s` of the picture when its offset across exceeds `s` times its depth. That
 * is linear in the place of the camera, so the whole line comes down to its one farthest point.
 */
function axis(points: readonly Vector[], across: Vector, ahead: Vector, from: number, to: number) {
    const [least] = extent(points, less(across, from, ahead));
    const [, most] = extent(points, less(across, to, ahead));
    return {
        /** The deepest the camera may go before the line touches both edges. */
        deepest: (least - most) / (to - from),
        /** The place across that leaves as much room on both sides, at a depth. */
        middle: (depth: number): number => (least + from * depth + most + to * depth) / 2,
    };
}

/**
 * The centre and the zoom that make a line fill a place of the screen.
 *
 * @param line The line, longitudes next to one another across the antimeridian.
 * @param view The way the camera looks: it does not change.
 * @param place Where the line must stand.
 * @param groundAt Height of the ground at a longitude and a latitude, as the map draws it.
 * @param closest The zoom not to go beyond.
 * @returns The camera, or `null` when there is no place to fill.
 */
export function cameraFor(
    line: readonly HighVertex[],
    view: View,
    place: Place,
    groundAt: (lon: number, lat: number) => number,
    closest: number
): { center: [number, number]; zoom: number } | null {
    const middleVertex = line[line.length >> 1];
    if (!middleVertex || place.right <= place.left || place.bottom <= place.top) return null;
    const perMetre = 1 / (EARTH_CIRCUMFERENCE_M * Math.cos(radians(middleVertex[1])));
    const points = line.map(([lon, lat, h]): Vector => [lon / 360, mercatorY(lat), h * perMetre]);

    // The axes of the picture in the world: x to the east, y to the south, z up.
    const [bearing, pitch] = [radians(view.bearing), radians(view.pitch)];
    const right: Vector = [Math.cos(bearing), Math.sin(bearing), 0];
    const north: Vector = [Math.sin(bearing), -Math.cos(bearing), 0];
    const up: Vector = [north[0] * Math.cos(pitch), north[1] * Math.cos(pitch), Math.sin(pitch)];
    const ahead: Vector = [
        north[0] * Math.sin(pitch),
        north[1] * Math.sin(pitch),
        -Math.cos(pitch),
    ];

    const focal = view.height / 2 / Math.tan(radians(view.fieldOfView) / 2);
    const edgeX = (px: number): number => (px - view.width / 2) / focal;
    const edgeY = (px: number): number => (view.height / 2 - px) / focal;
    const x = axis(points, right, ahead, edgeX(place.left), edgeX(place.right));
    const y = axis(points, up, ahead, edgeY(place.bottom), edgeY(place.top));

    const solve = (depth: number): { center: [number, number]; distance: number } => {
        const [a, b] = [x.middle(depth), y.middle(depth)];
        const camera = [0, 1, 2].map(
            (i) => a * (right[i] ?? 0) + b * (up[i] ?? 0) + depth * (ahead[i] ?? 0)
        ) as [number, number, number];
        let height = middleVertex[2];
        let distance = 0;
        let center: [number, number] = [0, 0];
        for (let step = 0; step < GROUND_STEPS; step++) {
            distance = (camera[2] - height * perMetre) / Math.cos(pitch);
            const at = less(camera, -distance, ahead);
            center = [at[0] * 360, latitudeOf(at[1])];
            // Half-way each time: on a slope steeper than the view, going all the way swings.
            height += (groundAt(...center) - height) / 2;
        }
        return { center, distance };
    };
    const depth = Math.min(x.deepest, y.deepest);
    const nearest = focal / (TILE_PX * 2 ** closest);
    let found = solve(depth);
    if (found.distance < nearest) {
        // Stepping back also re-centres the line, so the distance does not grow by the same length:
        // the first step back gives the rate, the second one lands.
        const step = nearest - found.distance;
        const gained = solve(depth - step).distance - found.distance;
        if (gained > 0) found = solve(depth - (step * step) / gained);
    }
    return { center: found.center, zoom: Math.log2(focal / found.distance / TILE_PX) };
}
