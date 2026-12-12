/*!
 * @geoleaf-plugins/spatial-join — Point-in-contour assignment
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Which contour each point falls in — the one computation of the plugin, run in a worker or, when
 * no worker can start, on the main thread by slices.
 *
 * 🛑 `assignPoints` IS SELF-CONTAINED, AND MUST STAY SO. The worker is started from its SOURCE
 * TEXT (`Function.prototype.toString`, `run-assignment.ts`): a reference to anything declared
 * outside its body — a helper, a constant, an import — would be undefined in the worker, and
 * the main-thread fallback, which calls the very same function, would never show it. One
 * function, two runs: the guard `assign-points.test.ts` runs it from its text too.
 *
 * The method is the one measured: a uniform grid of the points (about four per cell), then, for
 * each contour, the cells under its bounding box, the box test, and the even-odd ray test on its
 * rings — holes subtracted, the parts of a multipolygon tried in turn. A point goes to the first
 * contour that holds it, in the layer's order. The cost follows the contours' vertices, not the
 * index: measured on 30 000 points and 101 dense contours, the grid beat a k-d tree of the points
 * and left no point placed differently.
 */

/**
 * Contours packed into flat, transferable arrays. Vertex `v` is `(coords[2v], coords[2v+1])`;
 * ring `r` spans vertices `ringStart[r]` to `ringStart[r+1]`; polygon `p` spans rings
 * `polyStart[p]` to `polyStart[p+1]`, its first ring the outer one; contour `c` spans polygons
 * `contourStart[c]` to `contourStart[c+1]`, and its box is `bbox[4c … 4c+3]`.
 */
export interface PackedContours {
    coords: Float64Array;
    ringStart: Int32Array;
    polyStart: Int32Array;
    contourStart: Int32Array;
    bbox: Float64Array;
}

/** The points, one coordinate pair each. */
export interface PackedPoints {
    xs: Float64Array;
    ys: Float64Array;
}

/** What one assignment run reads: the contours, the points, and which contours to try. */
export interface AssignmentJob extends PackedContours, PackedPoints {
    /** First contour to try. */
    from: number;
    /** One past the last contour to try. */
    to: number;
}

// 🛑 `istanbul ignore next` is not about coverage: under `test:coverage` the instrumenter would
// write its counters INTO the body, and the worker built from this text would meet an undefined
// counter. The guard that runs the function from its text is what this hint keeps green.
/* istanbul ignore next */
/**
 * Assigns each point to the first contour of `[from, to)` that holds it, writing into `owner` the
 * contour's index — leaving untouched a point already owned, or one no contour of the range holds.
 *
 * @param job - The packed contours and points, and the range of contours to try.
 * @param owner - Per point, the owning contour or `-1`; filled in place.
 * @returns `owner`.
 * @example
 * const owner = assignPoints({ ...contours, ...points, from: 0, to: 101 }, new Int32Array(n).fill(-1));
 */
export function assignPoints(job: AssignmentJob, owner: Int32Array): Int32Array {
    const { coords, ringStart, polyStart, contourStart, bbox, xs, ys } = job;
    const n = xs.length;
    if (n === 0) return owner;

    const inRing = (x: number, y: number, r: number): boolean => {
        let inside = false;
        const start = ringStart[r] as number;
        const end = ringStart[r + 1] as number;
        for (let i = start, j = end - 1; i < end; j = i++) {
            const xi = coords[2 * i] as number;
            const yi = coords[2 * i + 1] as number;
            const xj = coords[2 * j] as number;
            const yj = coords[2 * j + 1] as number;
            if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
    };
    const inContour = (x: number, y: number, c: number): boolean => {
        for (let p = contourStart[c] as number; p < (contourStart[c + 1] as number); p++) {
            const outer = polyStart[p] as number;
            if (!inRing(x, y, outer)) continue;
            let inHole = false;
            for (let r = outer + 1; r < (polyStart[p + 1] as number) && !inHole; r++) {
                inHole = inRing(x, y, r);
            }
            if (!inHole) return true;
        }
        return false;
    };

    // The grid of the points: cells of about four points, a counting sort of the points by cell.
    const extent = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
        const x = xs[i] as number;
        const y = ys[i] as number;
        extent[0] = Math.min(extent[0] as number, x);
        extent[1] = Math.min(extent[1] as number, y);
        extent[2] = Math.max(extent[2] as number, x);
        extent[3] = Math.max(extent[3] as number, y);
    }
    const [minX, minY, maxX, maxY] = extent as [number, number, number, number];
    const side = Math.max(1, Math.ceil(Math.sqrt(n / 4)));
    const cellW = (maxX - minX) / side || 1;
    const cellH = (maxY - minY) / side || 1;
    const clamp = (v: number): number => Math.min(side - 1, Math.max(0, Math.floor(v)));
    const col = (x: number): number => clamp((x - minX) / cellW);
    const row = (y: number): number => clamp((y - minY) / cellH);

    const buildGrid = (): { first: Int32Array; sorted: Int32Array } => {
        const cellOf = new Int32Array(n);
        const first = new Int32Array(side * side + 1);
        for (let i = 0; i < n; i++) {
            const cell = row(ys[i] as number) * side + col(xs[i] as number);
            cellOf[i] = cell;
            first[cell + 1] = (first[cell + 1] as number) + 1;
        }
        for (let k = 1; k <= side * side; k++) {
            first[k] = (first[k] as number) + (first[k - 1] as number);
        }
        const next = first.slice(0, side * side);
        const sorted = new Int32Array(n);
        for (let i = 0; i < n; i++) {
            const cell = cellOf[i] as number;
            sorted[next[cell] as number] = i;
            next[cell] = (next[cell] as number) + 1;
        }
        return { first, sorted };
    };
    const { first, sorted } = buildGrid();

    // The points of one cell that fall in contour `c`, whose box is `b`.
    const scanCell = (cell: number, c: number, b: readonly number[]): void => {
        for (let s = first[cell] as number; s < (first[cell + 1] as number); s++) {
            const i = sorted[s] as number;
            const x = xs[i] as number;
            const y = ys[i] as number;
            if (owner[i] !== -1 || x < (b[0] as number) || x > (b[2] as number)) continue;
            if (y < (b[1] as number) || y > (b[3] as number)) continue;
            if (inContour(x, y, c)) owner[i] = c;
        }
    };

    for (let c = job.from; c < job.to; c++) {
        const b = [bbox[4 * c], bbox[4 * c + 1], bbox[4 * c + 2], bbox[4 * c + 3]] as number[];
        // An empty contour (no polygon) has a NaN box: it holds nothing.
        if (Number.isNaN(b[0])) continue;
        if ((b[2] as number) < minX || (b[0] as number) > maxX) continue;
        if ((b[3] as number) < minY || (b[1] as number) > maxY) continue;
        for (let cy = row(b[1] as number); cy <= row(b[3] as number); cy++) {
            for (let cx = col(b[0] as number); cx <= col(b[2] as number); cx++) {
                scanCell(cy * side + cx, c, b);
            }
        }
    }
    return owner;
}
