/*!
 * GeoLeaf File Import Plugin — Text decoding
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Turns the bytes of a dropped file into text without losing its accents in silence.
 */

/** What a file's bytes read as. */
interface DecodedText {
    readonly text: string;
    /** The encoding assumed, when the file neither is UTF-8 nor says what it is. */
    readonly assumed: string | null;
}

/** The encoding a byte-order mark announces, UTF-8 left to the strict reading. */
function _markedEncoding(bytes: Uint8Array): string | null {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
    return null;
}

/** The encoding an XML prolog declares, read from its first bytes. */
function _declaredEncoding(bytes: Uint8Array): string | null {
    const head = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
    return /^\s*<\?xml[^>]*\sencoding=["']([\w.:-]+)["']/i.exec(head)?.[1] ?? null;
}

/** Decodes, or gives `null` when the encoding is unknown here or the bytes are not in it. */
function _strict(bytes: Uint8Array, encoding: string): string | null {
    try {
        return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
        return null;
    }
}

/**
 * Decodes the bytes of a text file.
 *
 * A byte-order mark is obeyed, then UTF-8 is tried strictly, then the encoding an XML prolog
 * declares. What is left is a file saved by a desktop tool in the Western European encoding of
 * its system: it is read as Windows-1252, and the caller is told, because nothing in the bytes
 * can prove it. A lenient UTF-8 decoding would replace every accent by U+FFFD without a word.
 *
 * @param buffer - The file.
 * @returns Its text, and the encoding that had to be assumed, or `null`.
 */
export function decodeText(buffer: ArrayBuffer | Uint8Array): DecodedText {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    for (const encoding of [_markedEncoding(bytes), "utf-8", _declaredEncoding(bytes)]) {
        const text = encoding === null ? null : _strict(bytes, encoding);
        if (text !== null) return { text, assumed: null };
    }
    return { text: new TextDecoder("windows-1252").decode(bytes), assumed: "Windows-1252" };
}
