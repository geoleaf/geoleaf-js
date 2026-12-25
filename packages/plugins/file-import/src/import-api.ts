/*!
 * GeoLeaf File Import Plugin — API implementation
 * © 2026 Mattieu Pottier — MIT License
 *
 * convert(), importAsLayer(), getSupportedFormats(), registerConverter(), plus the
 * converter registry and the KMZ unwrapping they share. Split out of `public-api.ts`,
 * which held the whole conversion chain rather than delegating it.
 * `public-api.ts` now re-exports from here and carries no logic (INV-FACADE).
 * https://geoleaf.dev
 */
import type {
    ConvertResult,
    GeoJSONFeatureCollection,
    IFileConverter,
} from "./converters/i-converter.js";
import {
    detectConverter,
    isKmz,
    getSupportedExtensions,
    registerConverter as _registerConverter,
} from "./format-detector.js";
import { extractKmlFromKmz } from "./kmz-extractor.js";
import { kmlConverter } from "./converters/kml-converter.js";
import { refused, withIssue } from "./converters/issues.js";
import { decodeText } from "./decode-text.js";
import { errorMessage } from "@geoleaf/host-runtime";

// ─── Types ────────────────────────────────────────────────────────────────────

/** Options for importAsLayer(). */
export interface ImportLayerOptions {
    /** Custom layer ID. Auto-generated if omitted. */
    layerId?: string;
    /** Layer display name. Defaults to file name. */
    layerName?: string;
    /** Initial visibility. Defaults to true. */
    visible?: boolean;
    /** Enable clustering. Defaults to false. */
    cluster?: boolean;
    /**
     * How the layer is painted — the core's flat style keys (`color`, `weight`, `fillColor`,
     * `fillOpacity`, `radius`…), merged over {@link IMPORT_DEFAULT_STYLE}.
     *
     * @example `{ color: "#1d4ed8", fillColor: "#3b82f6" }`
     */
    style?: Record<string, unknown>;
}

/**
 * What an imported layer looks like when the caller says nothing.
 *
 * 🛑 Without it the adapter's own default applied — `#cccccc`, 5 px, no outline —, near
 * invisible on a light basemap: the user imported a file and saw nothing. A contrasted fill with
 * an outline, readable on light and dark maps alike.
 */
const IMPORT_DEFAULT_STYLE: Readonly<Record<string, unknown>> = {
    color: "#c2410c",
    weight: 2,
    opacity: 1,
    fillColor: "#f97316",
    fillOpacity: 0.35,
    radius: 6,
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Auto-increment used to generate unique layer ids when none is supplied. */
let _layerSeq = 0;

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * The KMZ path. The BUILT-IN `.kmz` entry decompresses the archive and hands the KML inside to
 * the converter registered for `.kml`; a converter registered for `.kmz` replaces that path and
 * receives the file's bytes, as `IFileConverter` provides for a binary format (FI-09). It used
 * to be bypassed: the built-in KML converter ran whatever was registered.
 */
async function _convertKmz(converter: IFileConverter, buffer: ArrayBuffer): Promise<ConvertResult> {
    if (converter !== kmlConverter) return converter.convert(buffer);
    const { kml, ...said } = extractKmlFromKmz(new Uint8Array(buffer));
    if (!kml) return { data: { type: "FeatureCollection", features: [] }, ...said };
    const { issues, ...result } = await (detectConverter("a.kml") ?? kmlConverter).convert(kml);
    const warnings = [...said.warnings, ...(result.warnings ?? [])];
    // One list of issues for one list of warnings, or none: a registered converter may give
    // warnings alone.
    const both = [...(said.issues ?? []), ...(issues ?? [])];
    return { ...result, warnings, ...(both.length === warnings.length ? { issues: both } : {}) };
}

/**
 * Convert a file to GeoJSON.
 * Detects the format by file extension and delegates to the appropriate converter.
 *
 * Never throws, and never rejects: a file that cannot be read, or a converter — built in or
 * registered — that throws or rejects, gives an empty collection and the error's message as a
 * warning. A file dropped by a user is ordinary hostile input.
 *
 * A text file that is neither UTF-8 nor says what it is, is read as Windows-1252 — what a desktop
 * spreadsheet writes — and a warning says so.
 *
 * @param file - The File object from an <input> or drag-and-drop.
 * @returns The conversion result with GeoJSON data and any warnings.
 */
export async function convert(file: File): Promise<ConvertResult> {
    if (!file || !file.name) return refused("noFile");

    const converter = detectConverter(file.name);
    if (!converter) return refused("unsupported", { file: file.name });

    try {
        const buffer = await file.arrayBuffer();
        if (isKmz(file.name)) return await _convertKmz(converter, buffer);
        const { text, assumed } = decodeText(buffer);
        const result = await converter.convert(text);
        return assumed === null ? result : withIssue(result, "encoding", { encoding: assumed });
    } catch (err) {
        return refused("failed", { file: file.name, detail: errorMessage(err) });
    }
}

/** Shape of the core map adapter used to render the converted layer. */
interface MapAdapterLike {
    addGeoJSONLayer?: (
        id: string,
        data: GeoJSONFeatureCollection,
        opts?: Record<string, unknown>
    ) => void;
}

/**
 * Convert a file and add it as a GeoJSON layer on the map.
 *
 * The converted GeoJSON is rendered through the core map adapter
 * (`GeoLeaf.Core.getMap().addGeoJSONLayer`) — the same path the core layer loader
 * uses: a GeoJSON source plus fill/line/circle sub-layers are created and drawn.
 *
 * Note: the layer is rendered on the map but is NOT registered in the layer-manager
 * panel (that registration is core-internal and not reachable from a plugin). Use
 * `convert()` when you need full control over how the data is displayed.
 *
 * @param file - The File object.
 * @param options - Layer configuration options.
 * @returns The layer ID created (auto-generated when `options.layerId` is omitted).
 * @throws If no feature is extracted, or if the map adapter is unavailable.
 */
export async function importAsLayer(file: File, options?: ImportLayerOptions): Promise<string> {
    const result = await convert(file);

    if (result.data.features.length === 0) {
        throw new Error(
            `No features extracted from "${file.name}". ${result.warnings?.join("; ") || ""}`
        );
    }

    const gl = (globalThis as Record<string, unknown>).GeoLeaf as
        { Core?: { getMap?: () => MapAdapterLike | null } } | undefined;

    const adapter = gl?.Core?.getMap?.();
    if (!adapter?.addGeoJSONLayer) {
        throw new Error(
            "[FileImport] Map adapter unavailable. Ensure @geoleaf/core is loaded and the map is initialized before importAsLayer()."
        );
    }

    const layerId = options?.layerId ?? `fileimport-${(_layerSeq += 1)}`;
    adapter.addGeoJSONLayer(layerId, result.data, {
        ...IMPORT_DEFAULT_STYLE,
        ...(options?.style ?? {}),
        layerName: options?.layerName ?? file.name,
        visible: options?.visible ?? true,
        cluster: options?.cluster ?? false,
    });

    return layerId;
}

/**
 * Get the list of supported file format extensions.
 */
export function getSupportedFormats(): string[] {
    return getSupportedExtensions();
}

/**
 * Register a custom file converter for a given extension.
 * @param ext - File extension including dot (e.g. ".geojsonl"). Every extension but `.kmz`
 *   receives the file as decoded text.
 * @param converter - Converter implementing IFileConverter.
 */
export function registerConverter(ext: string, converter: IFileConverter): void {
    _registerConverter(ext, converter);
}
