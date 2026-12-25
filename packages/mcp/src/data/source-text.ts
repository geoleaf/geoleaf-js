/*!
 * @geoleaf/mcp — the text of a data source, whatever it was written in
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * GeoJSON is UTF-8 by definition, and the map reads it so. Some open data portals still serve
 * files written in Windows-1252 (Latin-1 and its additions), without saying so: a strict reader
 * refuses them, a lenient one turns every accent into a replacement character.
 *
 * A source is read as UTF-8 when its bytes are valid UTF-8, and as Windows-1252 otherwise — the
 * encoding of nearly all such files in French and Western European data. Every byte is a
 * character in Windows-1252, so the reading never fails: a file in yet another encoding would
 * come out wrong without error, which is why the reading is always reported to the model.
 */

/** How a source's bytes were read. */
export type SourceEncoding = "utf-8" | "windows-1252";

/**
 * Reads a source's bytes as text, falling back to Windows-1252 when they are not UTF-8.
 *
 * @param bytes - The bytes, as downloaded.
 * @param isPartial - True when the bytes are only the start of the file: a character cut at the
 *   end then does not count against UTF-8.
 * @returns The text; its UTF-8 bytes — the source's own when they were UTF-8, otherwise the text
 *   encoded in UTF-8; and the encoding read.
 */
export function readSourceText(
    bytes: Uint8Array,
    isPartial = false
): { readonly text: string; readonly bytes: Uint8Array; readonly encoding: SourceEncoding } {
    try {
        // A fresh decoder each time: a streaming one keeps the cut character for the next call.
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: isPartial });
        return { text, bytes, encoding: "utf-8" };
    } catch {
        const text = new TextDecoder("windows-1252").decode(bytes);
        return { text, bytes: new TextEncoder().encode(text), encoding: "windows-1252" };
    }
}

/** What the model is told of a source read as Windows-1252. */
export const LEGACY_ENCODING_NOTE =
    "the source is not UTF-8: read as Windows-1252, check that accented names read right; a linked layer would show them wrong on the map, export_profile embeds a UTF-8 copy";
