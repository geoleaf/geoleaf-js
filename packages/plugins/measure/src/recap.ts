/*!
 * @geoleaf-plugins/measure — Value and vertices of the measure
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The measure under way: its value and the table of its vertices, both shown among the options of
 * the tool. The engine drives both; a finished measure keeps its value on screen until
 * the next one, its vertices go.
 */
import { announce } from "@geoleaf/host-runtime";
import { _el, _getLabel } from "./internal.js";
import {
    segmentLengths,
    perimeter,
    area,
    formatDistance,
    formatArea,
    withClosingVertex,
} from "./compute.js";
import type { MeasureDecimals, MeasureFeature, Units } from "./types.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** One row in the recap table: a vertex and the segment that reaches it. */
interface RecapRow {
    /** Vertex index (1-based). */
    index: number;
    /** Formatted coordinate string, e.g. "2.35010 ; 48.85020". */
    coordStr: string;
    /** Formatted segment length, e.g. "124 m" — empty on the first vertex. */
    lengthStr: string;
}

/** Footer row summarising the complete measurement. */
interface RecapTotal {
    /** Total perimeter / cumulative distance string. */
    perimeterStr: string;
    /** Optional area string (only for closed polygon measurements). */
    areaStr?: string;
}

let _recapEl: HTMLElement | null = null;
let _tbody: HTMLTableSectionElement | null = null;
let _tfoot: HTMLTableSectionElement | null = null;
let _hasRows = false;

/** The value of the measure under way, else of the last one finished. */
let _value = "";
let _onChange: (() => void) | null = null;

function _setValue(value: string): void {
    if (value === _value) return;
    _value = value;
    _onChange?.();
}

/** What is measured, written out; empty before the first measure. */
export function currentValue(): string {
    return _value;
}

/** The table of the vertices, while there is a measure under way; `null` otherwise. */
export function currentTable(): HTMLElement | null {
    return _hasRows ? _recapEl : null;
}

/** Calls `listener` whenever the value changes, or the table comes or goes. `null` stops it. */
export function onRecapChange(listener: (() => void) | null): void {
    _onChange = listener;
}

/** Forgets the last value: another kind of measure is chosen, or everything is cleared. */
export function forgetValue(): void {
    _setValue("");
}

function _showTable(hasRows: boolean): void {
    if (hasRows === _hasRows) return;
    _hasRows = hasRows;
    _onChange?.();
}

/**
 * Formats a coordinate pair for the "Coord X;Y" column.
 * Five decimals ≈ 1 m at the equator — the finest resolution the tool can measure.
 */
function _formatCoord(coord: [number, number]): string {
    return `${coord[0].toFixed(5)} ; ${coord[1].toFixed(5)}`;
}

/** Builds the table of the vertices. */
export function initRecap(): void {
    destroyRecap();
    _recapEl = _el("div", "gl-measure-recap");

    const table = _el("table", "gl-measure-recap__table");
    // The table's name: said by a screen reader on entering it, hidden on screen.
    const caption = table.createCaption();
    caption.className = "gl-measure-recap__caption";
    caption.textContent = _getLabel("measure.recap.caption");

    // Table header
    const thead = table.createTHead();
    const headRow = thead.insertRow();
    const thIndex = document.createElement("th");
    thIndex.textContent = _getLabel("measure.recap.header.index");
    const thCoord = document.createElement("th");
    thCoord.textContent = _getLabel("measure.recap.header.coord");
    const thLength = document.createElement("th");
    thLength.textContent = _getLabel("measure.recap.header.length");
    headRow.appendChild(thIndex);
    headRow.appendChild(thCoord);
    headRow.appendChild(thLength);

    // Table body (rows filled by renderRecap)
    _tbody = table.createTBody();

    // Table footer (total row)
    _tfoot = table.createTFoot();

    _recapEl.append(table);
}

/**
 * Renders the given rows and total in the table, and the total as the value of the measure.
 * All text is inserted via textContent — never innerHTML.
 */
export function renderRecap(rows: RecapRow[], total: RecapTotal): void {
    if (!_tbody || !_tfoot) return;

    // Rebuild body rows
    _tbody.textContent = "";
    for (const row of rows) {
        const tr = _tbody.insertRow();
        const tdIdx = tr.insertCell();
        tdIdx.textContent = String(row.index);
        const tdCoord = tr.insertCell();
        tdCoord.textContent = row.coordStr;
        const tdLen = tr.insertCell();
        tdLen.textContent = row.lengthStr;
    }

    // Rebuild footer
    _tfoot.textContent = "";
    const footRow = _tfoot.insertRow();
    footRow.className = "gl-measure-recap__total";
    const tdLabel = footRow.insertCell();
    tdLabel.colSpan = 2;
    tdLabel.textContent = _getLabel("measure.recap.total");
    const tdPerim = footRow.insertCell();
    const value = total.areaStr ? `${total.areaStr} — ${total.perimeterStr}` : total.perimeterStr;
    tdPerim.textContent = value;
    _setValue(value);
    _showTable(true);
}

/**
 * Renders the recap table straight from the active session state.
 *
 * One row per vertex, carrying the length of the segment that reaches it — the first
 * vertex has no incoming segment, so its length cell stays empty. On a closed ring the
 * closing edge is not given a row of its own (it would repeat vertex 1) but it IS
 * counted in the footer perimeter, which is what the CDC promises.
 *
 * Recomputes lengths rather than receiving the engine's: the two call sites pass
 * different arrays (open vs. ring-closed) and the cost is O(n) on a handful of
 * vertices — CDC §2.13 rules this negligible.
 */
export function renderRecapFromSession(
    vertices: [number, number][],
    isClosed: boolean,
    units: Units,
    decimals: MeasureDecimals
): void {
    if (vertices.length === 0) {
        clearRecap();
        return;
    }

    const isRing = isClosed && vertices.length >= 3;
    const segLens = segmentLengths(isRing ? withClosingVertex(vertices) : vertices);

    const rows: RecapRow[] = vertices.map((coord, i) => ({
        index: i + 1,
        coordStr: _formatCoord(coord),
        lengthStr:
            i === 0 ? "" : formatDistance(segLens[i - 1] ?? 0, units.distance, decimals.distance),
    }));

    const total: RecapTotal = {
        perimeterStr: formatDistance(
            perimeter(vertices, isRing),
            units.distance,
            decimals.distance
        ),
    };
    if (isRing) {
        total.areaStr = formatArea(area([vertices]), units.area, decimals.area);
    }

    renderRecap(rows, total);
}

/** The measures whose result is said; an annotation is not one. */
const _SAID = new Set(["distance", "polygon", "rect", "circle", "gps"]);

/**
 * Keeps the value of a finished measure on screen, and says it once, politely.
 *
 * @param feature - The measure just added to the collection.
 * @param units - The units in force.
 * @param decimals - The decimals the profile fixes, if any.
 */
export function announceMeasureResult(
    feature: MeasureFeature,
    units: Units,
    decimals: MeasureDecimals
): void {
    const p = feature.properties;
    if (!_SAID.has(p.measureType)) return;
    const said = { key: "measure:result" };
    const length = formatDistance(p.lengthM ?? 0, units.distance, decimals.distance);
    if (typeof p.areaM2 !== "number") {
        _setValue(length);
        announce(_getLabel("measure.announce.distance").replace("{length}", length), said);
        return;
    }
    const surface = formatArea(p.areaM2, units.area, decimals.area);
    _setValue(`${surface} — ${length}`);
    const text = _getLabel("measure.announce.area")
        .replace("{area}", surface)
        .replace("{perimeter}", length);
    announce(text, said);
}

/** Empties the table. The value stays: it is the result the user has just measured. */
export function clearRecap(): void {
    if (_tbody) _tbody.textContent = "";
    if (_tfoot) _tfoot.textContent = "";
    _showTable(false);
}

/** Takes the table away: the application is unmounted. */
export function destroyRecap(): void {
    _recapEl?.remove();
    _recapEl = null;
    _tbody = null;
    _tfoot = null;
    _hasRows = false;
    _value = "";
}
