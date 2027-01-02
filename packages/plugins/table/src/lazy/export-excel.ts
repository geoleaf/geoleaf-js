/*!
 * @geoleaf-plugins/table
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Lazy Chunk — Excel Export
 * Loaded on demand via dynamic import() when the user selects Excel format.
 * Uses the in-house minimal OOXML writer (no third-party xlsx dependency).
 */
import type { ExportOptions } from "../export.js";
import { exportColumns } from "../export-columns.js";
import { _str } from "../feature-id.js";
import { buildXlsx } from "./xlsx-writer.js";

interface GeoJSONFeature {
    id?: string | number;
    properties?: Record<string, unknown>;
    geometry?: unknown;
}

/**
 * Builds an Excel workbook buffer from an array of GeoJSON features.
 * Properties become columns; geometry is excluded. Titles and moments are written as in a CSV file.
 *
 * @param features - The features to export.
 * @param options - Column titles.
 * @returns The bytes of the workbook.
 */
export function buildExcelBuffer(features: GeoJSONFeature[], options?: ExportOptions): Uint8Array {
    const allKeys = new Set<string>();
    for (const f of features) {
        if (f.properties) {
            for (const k of Object.keys(f.properties)) allKeys.add(k);
        }
    }
    const keys = Array.from(allKeys);

    const { titles, cell } = exportColumns(keys, options);

    // `fromEntries` defines each cell: a column named `__proto__` stays a column.
    const rows: Record<string, unknown>[] = features.map((f) =>
        Object.fromEntries(
            keys.map((k, i) => {
                const v = cell(k, f.properties?.[k]);
                const isNested = typeof v === "object" && v !== null;
                return [titles[i] ?? k, isNested ? _str(v) : (v ?? "")];
            })
        )
    );

    return buildXlsx(titles, rows, "GeoLeaf Export");
}
