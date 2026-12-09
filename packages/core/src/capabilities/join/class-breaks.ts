/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Class breaks of a numeric field — the bounds a graduated (choropleth) style draws.
 *
 * Three methods, the three a cartographer expects:
 * - `quantile` — each class holds about the same number of features;
 * - `jenks` — natural breaks (Fisher-Jenks): bounds where the values themselves gap, minimising
 *   the variance inside each class;
 * - `equal` — equal intervals between the minimum and the maximum.
 *
 * Pure: a list of values in, ascending bounds out. Only finite numbers count; anything else is
 * a value without data, counted apart and never placed in a class. Classes are upper-inclusive,
 * the first one also includes the minimum: class `i` holds `breaks[i] < v <= breaks[i + 1]`, and
 * class 0 holds `breaks[0] <= v <= breaks[1]`.
 *
 * Fewer distinct values than classes, or identical bounds, MERGE classes: the result says how
 * many it gave (`breaks.length - 1`) and `merged` says it gave fewer than asked — never a class
 * that no value can fall in.
 */

/** A classification method. */
export type ClassMethod = "quantile" | "jenks" | "equal";

/** The three methods, in the order a picker lists them. */
export const CLASS_METHODS: readonly ClassMethod[] = ["quantile", "jenks", "equal"];

/** Fewest classes a style may ask for. */
export const MIN_CLASSES = 2;

/** Most classes a style may ask for: beyond nine, colours no longer tell classes apart. */
export const MAX_CLASSES = 9;

/**
 * Above this many values, natural breaks run on an evenly spaced sample of the sorted values.
 * Fisher-Jenks costs `count × n²`: 35 000 values would take seconds on the main thread, a
 * 1 000-value sample takes milliseconds and keeps the minimum and the maximum.
 */
const JENKS_SAMPLE_SIZE = 1000;

/** What a classification gives. */
export interface ClassBreaks {
    method: ClassMethod;
    /** Classes asked for. */
    requestedCount: number;
    /** Ascending bounds, one more than the classes given: `[min, …, max]`. */
    breaks: number[];
    /** `true` when fewer classes were given than asked (too few distinct values). */
    merged: boolean;
    /** Values classified — finite numbers. */
    valueCount: number;
    /** Values left out — `null`, missing, text, `NaN`, infinite. */
    noDataCount: number;
}

function _at(sorted: readonly number[], index: number): number {
    return sorted[Math.min(Math.max(index, 0), sorted.length - 1)] ?? 0;
}

function _quantileBreaks(sorted: readonly number[], count: number): number[] {
    const n = sorted.length;
    const breaks = [_at(sorted, 0)];
    // The upper bound of class i is the last value of the i-th n/count slice.
    for (let i = 1; i < count; i++) breaks.push(_at(sorted, Math.ceil((i * n) / count) - 1));
    breaks.push(_at(sorted, n - 1));
    return breaks;
}

function _equalBreaks(sorted: readonly number[], count: number): number[] {
    const min = _at(sorted, 0);
    const max = _at(sorted, sorted.length - 1);
    const step = (max - min) / count;
    const breaks = [min];
    for (let i = 1; i < count; i++) breaks.push(min + i * step);
    breaks.push(max);
    return breaks;
}

function _sample(sorted: readonly number[]): readonly number[] {
    if (sorted.length <= JENKS_SAMPLE_SIZE) return sorted;
    const last = sorted.length - 1;
    const sample: number[] = [];
    for (let i = 0; i < JENKS_SAMPLE_SIZE; i++) {
        sample.push(_at(sorted, Math.round((i * last) / (JENKS_SAMPLE_SIZE - 1))));
    }
    return sample;
}

/** Fills the lower-class-limit matrix of Fisher-Jenks; flat, `(n + 1) × (count + 1)`, 1-based. */
function _jenksLowerLimits(data: readonly number[], count: number): Int32Array {
    const n = data.length;
    const width = count + 1;
    const lower = new Int32Array((n + 1) * width);
    const variance = new Float64Array((n + 1) * width);
    for (let j = 1; j <= count; j++) {
        lower[width + j] = 1;
        for (let i = 2; i <= n; i++) variance[i * width + j] = Infinity;
    }
    for (let l = 2; l <= n; l++) {
        let sum = 0;
        let sumSquares = 0;
        let v = 0;
        for (let m = 1; m <= l; m++) {
            const lowerIndex = l - m + 1;
            const value = data[lowerIndex - 1] ?? 0;
            sum += value;
            sumSquares += value * value;
            v = sumSquares - (sum * sum) / m;
            const previous = lowerIndex - 1;
            if (previous === 0) continue;
            for (let j = 2; j <= count; j++) {
                const candidate = v + (variance[previous * width + j - 1] ?? 0);
                if ((variance[l * width + j] ?? 0) >= candidate) {
                    lower[l * width + j] = lowerIndex;
                    variance[l * width + j] = candidate;
                }
            }
        }
        lower[l * width + 1] = 1;
        variance[l * width + 1] = v;
    }
    return lower;
}

function _jenksBreaks(sorted: readonly number[], count: number): number[] {
    const data = _sample(sorted);
    const n = data.length;
    const lower = _jenksLowerLimits(data, count);
    const width = count + 1;
    const breaks = new Array<number>(count + 1).fill(0);
    breaks[0] = _at(data, 0);
    breaks[count] = _at(data, n - 1);
    let k = n;
    for (let j = count; j >= 2; j--) {
        const lowerIndex = lower[k * width + j] ?? 1;
        // The upper bound of class j - 1 is the value just below the lower limit of class j.
        breaks[j - 1] = _at(data, lowerIndex - 2);
        k = lowerIndex - 1;
    }
    return breaks;
}

function _rawBreaks(sorted: readonly number[], method: ClassMethod, count: number): number[] {
    if (method === "quantile") return _quantileBreaks(sorted, count);
    if (method === "equal") return _equalBreaks(sorted, count);
    return _jenksBreaks(sorted, count);
}

function _distinctAscending(breaks: readonly number[]): number[] {
    const out: number[] = [];
    for (const b of breaks) if (out.length === 0 || b > (out[out.length - 1] ?? b)) out.push(b);
    return out;
}

/**
 * Computes the class bounds of a list of values.
 *
 * @param values - The values to classify; only finite numbers count, the rest is "no data".
 * @param method - `quantile`, `jenks` or `equal`.
 * @param count - Classes asked for, from {@link MIN_CLASSES} to {@link MAX_CLASSES}.
 * @returns The bounds, or `null` when no value is a finite number (nothing to classify).
 * @throws {RangeError} When `method` is unknown or `count` is not an integer in range.
 * @example
 * computeClasses([1, 2, 3, 10, 11, 12], "jenks", 2)?.breaks; // → [1, 3, 12]
 * computeClasses([5, 5, 5], "quantile", 4); // → { breaks: [5, 5], merged: true, … }
 */
export function computeClasses(
    values: readonly unknown[],
    method: ClassMethod,
    count: number
): ClassBreaks | null {
    if (!CLASS_METHODS.includes(method)) throw new RangeError(`Unknown class method: ${method}`);
    if (!Number.isInteger(count) || count < MIN_CLASSES || count > MAX_CLASSES) {
        throw new RangeError(
            `Class count must be an integer from ${MIN_CLASSES} to ${MAX_CLASSES}`
        );
    }
    const numbers = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (numbers.length === 0) return null;
    const sorted = numbers.sort((a, b) => a - b);
    const distinct = _distinctAscending(sorted);
    // No more distinct values than classes: one class per value, whatever the method — the
    // first class is [d0, d0], each next one (d[i-1], d[i]].
    const breaks =
        distinct.length <= count
            ? [distinct[0] ?? 0, ...distinct]
            : _distinctAscending(_rawBreaks(sorted, method, count));
    return {
        method,
        requestedCount: count,
        breaks,
        merged: breaks.length - 1 < count,
        valueCount: sorted.length,
        noDataCount: values.length - sorted.length,
    };
}
