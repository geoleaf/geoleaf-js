/*!
 * @geoleaf/host-runtime — The parts of a line, put end to end
 *
 * Public data often cuts a trail at every crossing and writes the pieces in no useful order. This
 * finds one walk that goes through each piece once, turning a piece round when it must.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
/** A position as GeoJSON writes it: longitude, latitude, then an altitude when the data has one. */
export type LinePosition = readonly [number, number, ...number[]];

/** Mean radius of the Earth, in METRES. */
const EARTH_RADIUS_METRES = 6_371_000;

/** Up to this distance, two parts of a line are one path cut in two by the data. METRES. */
const SEAM_METRES = 50;

/** How near two ends must be to meet when the parts are put in order, the strictest first. METRES. */
const MEETING_METRES = [1, 15, SEAM_METRES];

/**
 * Great-circle distance between two positions. Altitudes are ignored.
 *
 * @param a One position.
 * @param b The other.
 * @returns The distance, in METRES.
 */
export function metresBetween(a: LinePosition, b: LinePosition): number {
    const rad = Math.PI / 180;
    const dLat = (b[1] - a[1]) * rad;
    const dLon = (b[0] - a[0]) * rad;
    const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_RADIUS_METRES * Math.asin(Math.min(1, Math.sqrt(h)));
}

type Part = readonly LinePosition[];

/** A part, and the junctions its two ends stand at. */
interface Link {
    readonly part: Part;
    readonly from: number;
    readonly to: number;
}

/** A part as the walk goes through it: the way the data wrote it, or backwards. */
interface Step {
    readonly link: Link;
    readonly forward: boolean;
}

const startOf = (part: Part): LinePosition => part[0] as LinePosition;
const endOf = (part: Part): LinePosition => part[part.length - 1] as LinePosition;

/**
 * Names the junction at each end of each part: two ends within the tolerance share one.
 *
 * @param parts The parts.
 * @param tolerance How far apart two ends may be, in METRES.
 * @returns One link per part, in the order of the data.
 */
function linksOf(parts: readonly Part[], tolerance: number): Link[] {
    const junctions: LinePosition[] = [];
    const at = (end: LinePosition): number => {
        const known = junctions.findIndex((j) => metresBetween(j, end) <= tolerance);
        return known < 0 ? junctions.push(end) - 1 : known;
    };
    return parts.map((part) => ({ part, from: at(startOf(part)), to: at(endOf(part)) }));
}

/**
 * Walks through every part once (Hierholzer's algorithm), from the start of the data's first part —
 * or, on an open line it does not begin, from an end: a junction met by an odd number of parts.
 * Parts that branch off come out as a leap in the walk, which the measure of the seams refuses.
 *
 * @param links The parts.
 * @returns The walk, in the direction of the data's first part; shorter than the parts when some
 *   cannot be reached.
 */
function walkThrough(links: readonly Link[]): Step[] {
    const first = links[0] as Link;
    const ends = new Set<number>();
    for (const junction of links.flatMap(({ from, to }) => [from, to])) {
        if (!ends.delete(junction)) ends.add(junction);
    }
    const [end = first.from] = ends;
    const left = new Set(links);
    const trail: { at: number; by?: Step }[] = [{ at: ends.has(first.from) ? first.from : end }];
    const walk: Step[] = [];
    for (let here = trail[0]; here; here = trail[trail.length - 1]) {
        const { at } = here;
        const link = [...left].find(({ from, to }) => from === at || to === at);
        if (link) {
            const forward = link.from === at;
            left.delete(link);
            trail.push({ at: forward ? link.to : link.from, by: { link, forward } });
        } else {
            trail.pop();
            if (here.by) walk.push(here.by);
        }
    }
    // The walk comes out backwards: left so when that is the way the data goes.
    return walk.find(({ link }) => link === first)?.forward === false
        ? walk.map(({ link, forward }) => ({ link, forward: !forward }))
        : walk.reverse();
}

/**
 * Puts the parts of a line end to end, whatever their order and their direction in the data.
 *
 * Each part is walked once. Where the line crosses itself, the order of the passages is this
 * function's choice: the data does not say it. Two ends may each be near a junction and not near
 * each other: the caller still measures every seam.
 *
 * @param parts The parts, two positions or more each.
 * @param tolerance How far apart two ends may be to meet, in METRES.
 * @returns The parts in the order and the direction of the walk, or `null` when there is none.
 */
function chainParts(parts: readonly Part[], tolerance: number): Part[] | null {
    const walk = walkThrough(linksOf(parts, tolerance));
    if (walk.length < parts.length) return null;
    let here: LinePosition | undefined;
    return walk.map(({ link: { part }, forward }) => {
        // By the nearest end: a part whose two ends meet at one junction has no direction of its own.
        const asWritten = here
            ? metresBetween(here, startOf(part)) <= metresBetween(here, endOf(part))
            : forward;
        const along = asWritten ? part : [...part].reverse();
        here = endOf(along);
        return along;
    });
}

/**
 * Joins the parts of a line end to end.
 *
 * The order and the direction of the data are kept when they already make one line. Otherwise the
 * parts are put in order, some turned round, each walked once; the line then starts where the first
 * part of the data does on a loop, and at the end that part leads away from on an open line.
 *
 * @param parts The parts.
 * @returns One line, or `null` when the parts leave a gap or branch off.
 */
export function sewLine(parts: readonly (readonly LinePosition[])[]): LinePosition[] | null {
    const asWritten = joinInOrder(parts);
    if (asWritten) return asWritten;
    // The strictest meeting first: a looser one is tried only when it leaves a gap or a branch.
    for (const tolerance of MEETING_METRES) {
        const ordered = chainParts(parts, tolerance);
        const line = ordered && joinInOrder(ordered);
        if (line) return line;
    }
    return null;
}

/**
 * Joins parts in the order they come.
 *
 * @param parts The parts.
 * @returns One line, or `null` when two that follow do not meet.
 */
function joinInOrder(parts: readonly (readonly LinePosition[])[]): LinePosition[] | null {
    const line: LinePosition[] = [];
    for (const part of parts) {
        const end = line[line.length - 1];
        const start = part[0] as LinePosition;
        const gap = end ? metresBetween(end, start) : null;
        if (gap !== null && gap > SEAM_METRES) return null;
        part.forEach((vertex, i) => {
            // The same vertex written twice, at the end of one part and the start of the next.
            if (i > 0 || gap !== 0) line.push(vertex);
        });
    }
    return line;
}
