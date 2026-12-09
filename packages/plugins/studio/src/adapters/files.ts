/*!
 * @geoleaf-plugins/studio — dropped files, their bytes, and what the core lends to read them
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The browser side of an import: a `File` seen through the {@link DroppedFile} contract, the
 * digest that keys its bytes, and the two helpers the studio borrows rather than writes — the
 * core's SVG sanitizer, and `file-import`'s conversion, loaded on demand.
 */

import { getGeoLeaf } from "@geoleaf/host-runtime";

import type { DroppedFile, ImportDeps } from "../services/import.js";

/** The plugin that converts GPX, KML, KMZ, CSV, TSV and TopoJSON. */
const FILE_IMPORT = "file-import";

/**
 * The host members this file calls that `GeoLeafHost` does not name: the registry's lazy-loading
 * pair and the core's SVG sanitizer. All three exist at runtime, but the core's published
 * namespace types declare none of them, and the host type may only name what the core declares
 * — so they are read through the untyped tail and typed here, for this file alone.
 */
interface LazyRegistry {
    isLoaded?(name: string): boolean;
    isLazyAvailable?(name: string): boolean;
    load?(name: string): Promise<void>;
}
type SvgSanitizer = (svg: string) => SVGElement | null;

/** The plugin registry, typed for what this file calls. */
function registry(): LazyRegistry | undefined {
    return getGeoLeaf()?.plugins as LazyRegistry | undefined;
}

/** `GeoLeaf.FileImport`, as far as the studio calls it. */
interface FileImportApi {
    convert(file: File): Promise<{ data: unknown; warnings: string[] }>;
}

/**
 * Sees a browser file through the import contract. Its bytes are read only when asked for — the
 * import checks the size first.
 *
 * @param file - The file the user dropped or picked.
 * @returns The file, for {@link importFile}.
 */
export function toDroppedFile(file: File): DroppedFile & { readonly file: File } {
    return { name: file.name, size: file.size, read: () => file.arrayBuffer(), file };
}

/**
 * The key of some bytes in the byte store: their SHA-256, in hexadecimal.
 *
 * @param bytes - The content.
 * @returns 64 lowercase hexadecimal digits.
 */
export async function digestHex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Sanitizes an SVG document with the core's sanitizer — never a second one.
 *
 * @param text - The untrusted SVG.
 * @returns The sanitized document as text, or `null` when it is not SVG or the core offers no
 *   sanitizer (then nothing is written).
 */
export function sanitizeSvg(text: string): string | null {
    const sanitize = getGeoLeaf()?.Security?.sanitizeSvgContent as SvgSanitizer | undefined;
    if (typeof sanitize !== "function") return null;
    const element = sanitize(text);
    return element ? new XMLSerializer().serializeToString(element) : null;
}

/**
 * Tells whether `file-import` can convert here: loaded, or registered to load on demand.
 *
 * @returns `true` when the host offers it.
 */
export function canConvert(): boolean {
    const plugins = registry();
    return (
        plugins?.isLoaded?.(FILE_IMPORT) === true ||
        plugins?.isLazyAvailable?.(FILE_IMPORT) === true
    );
}

/**
 * The conversion `file-import` lends, loading the plugin on first use.
 *
 * @returns The converter, or `undefined` when the host does not offer `file-import`.
 */
export function fileImportConverter(): ImportDeps["convert"] {
    if (!canConvert()) return undefined;
    return async (dropped) => {
        const plugins = registry();
        if (plugins?.isLoaded?.(FILE_IMPORT) !== true) await plugins?.load?.(FILE_IMPORT);
        const api = getGeoLeaf()?.FileImport as FileImportApi | undefined;
        const file = (dropped as Partial<ReturnType<typeof toDroppedFile>>).file;
        if (typeof api?.convert !== "function" || !(file instanceof File)) {
            return { data: null, warnings: [] };
        }
        return api.convert(file);
    };
}
