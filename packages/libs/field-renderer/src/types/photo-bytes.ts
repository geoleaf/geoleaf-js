/*!
 * @geoleaf/field-renderer — what a photo's bytes say, and what they say too much
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Reads the container of an image file: which of the accepted types it really is, and the
 * metadata it carries beside the picture.
 *
 * 🛑 **A PHOTO SAYS MORE THAN WHAT IT SHOWS.** A phone writes the position, the date, the device
 * and sometimes its serial number into the file. Uploaded as it is, that travels with the picture
 * to everyone who can download it. {@link stripMetadata} takes it out WITHOUT decoding the
 * picture: the segments that hold it are left behind, every other byte is copied.
 *
 * ⚠️ **The file is untrusted.** Every length read is checked against what is left before it is
 * followed, every loop moves forward, and a container that does not hold together is answered
 * `null`. One cut after its picture began is not in that case: it is cleaned as far as it goes,
 * since a browser draws it.
 *
 * Nothing here touches the DOM, the network or a canvas.
 */

/** Tells a byte run from a text, character by character (ASCII). */
function _hasText(bytes: Uint8Array, at: number, text: string): boolean {
    if (at + text.length > bytes.length) return false;
    for (let i = 0; i < text.length; i++) {
        if (bytes[at + i] !== text.charCodeAt(i)) return false;
    }
    return true;
}

/** One byte; `0` past the end, where every walk below stops on its own bound. */
function _byte(bytes: Uint8Array, at: number): number {
    return bytes[at] ?? 0;
}

const PNG_SIGNATURE = "\x89PNG\r\n\x1a\n";

/**
 * The accepted image type a file's first bytes announce.
 *
 * @param bytes - The start of the file; twelve bytes are enough.
 * @returns The MIME type — JPEG, PNG, WebP or GIF — or `null` for anything else.
 * @example
 * sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])); // "image/jpeg"
 */
export function sniffImageType(bytes: Uint8Array): string | null {
    if (_hasText(bytes, 0, "\xff\xd8\xff")) return "image/jpeg";
    if (_hasText(bytes, 0, PNG_SIGNATURE)) return "image/png";
    if (_hasText(bytes, 0, "RIFF") && _hasText(bytes, 8, "WEBP")) return "image/webp";
    if (_hasText(bytes, 0, "GIF87a") || _hasText(bytes, 0, "GIF89a")) return "image/gif";
    return null;
}

/** Joins byte runs into one. */
function _concat(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        out.set(part, at);
        at += part.length;
    }
    return out;
}

function _view(bytes: Uint8Array): DataView {
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

// ─── Orientation ─────────────────────────────────────────────────────────────────

const ORIENTATION_TAG = 0x0112;
const TIFF_SHORT = 3;

/** The orientation written in the directory entry at `at`; `1` when it cannot be read. */
function _readOrientation(view: DataView, at: number, isLittle: boolean): number {
    const value = view.getUint16(at + 8, isLittle);
    const isRead = view.getUint16(at + 2, isLittle) === TIFF_SHORT && value >= 1 && value <= 8;
    return isRead ? value : 1;
}

/**
 * The orientation an EXIF block (a TIFF structure) declares.
 *
 * @param tiff - The block, from its byte-order mark.
 * @returns 2 to 8; `1` when it declares none, or one that cannot be read.
 */
function _orientationOf(tiff: Uint8Array): number {
    const isLittle = _hasText(tiff, 0, "II");
    if (tiff.length < 14 || (!isLittle && !_hasText(tiff, 0, "MM"))) return 1;
    const view = _view(tiff);
    const ifd = view.getUint32(4, isLittle);
    if (ifd + 2 > tiff.length) return 1;
    const count = view.getUint16(ifd, isLittle);
    for (let i = 0; i < count; i++) {
        const at = ifd + 2 + i * 12;
        if (at + 12 > tiff.length) return 1;
        if (view.getUint16(at, isLittle) === ORIENTATION_TAG) {
            return _readOrientation(view, at, isLittle);
        }
    }
    return 1;
}

/** An EXIF block holding the orientation and nothing else. */
function _orientationOnly(orientation: number): Uint8Array {
    // prettier-ignore
    return new Uint8Array([
        0x4d, 0x4d, 0, 42, 0, 0, 0, 8, // "MM", the magic number, where the directory is
        0, 1, // one entry
        0x01, 0x12, 0, TIFF_SHORT, 0, 0, 0, 1, 0, orientation, 0, 0, // the orientation
        0, 0, 0, 0, // no other directory
    ]);
}

const EXIF_HEADER = "Exif\0\0";
const _ascii = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0));

// ─── JPEG ────────────────────────────────────────────────────────────────────────

/** Markers that stand alone, without a length: TEM, and the restart markers. */
const _isBare = (marker: number): boolean => marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);

/**
 * Whether a JPEG segment is part of the picture. Of the application segments, three are: the
 * JFIF header, the colour profile and Adobe's colour transform — told by their content, since a
 * maker writes its own under the same markers. Every other one — EXIF, XMP, IPTC, content
 * credentials — and the comments are about the picture, or about who took it.
 */
function _isPictureSegment(marker: number, body: Uint8Array): boolean {
    if (marker === 0xfe) return false;
    if (marker < 0xe0 || marker > 0xef) return true;
    if (marker === 0xe2) return _hasText(body, 0, "ICC_PROFILE\0");
    if (marker === 0xe0) return _hasText(body, 0, "JFIF\0");
    return marker === 0xee && _hasText(body, 0, "Adobe");
}

/**
 * Where the JPEG segment starting at `at` ends, its coded data not included; `-1` when its length
 * does not hold. A marker that stands alone is a segment of two bytes.
 */
function _endOfSegment(bytes: Uint8Array, at: number): number {
    if (_isBare(_byte(bytes, at + 1))) return at + 2;
    if (at + 4 > bytes.length) return -1;
    const length = _view(bytes).getUint16(at + 2);
    const end = at + 2 + length;
    return length < 2 || end > bytes.length ? -1 : end;
}

/** The orientation a JPEG segment declares; `1` when it is not an EXIF one. */
function _segmentOrientation(marker: number, body: Uint8Array): number {
    if (marker !== 0xe1 || !_hasText(body, 0, EXIF_HEADER)) return 1;
    return _orientationOf(body.subarray(EXIF_HEADER.length));
}

/** Where the coded data that starts at `from` ends: at the next marker that is not part of it. */
function _endOfScan(bytes: Uint8Array, from: number): number {
    let at = bytes.indexOf(0xff, from);
    while (at !== -1 && at + 1 < bytes.length) {
        const next = _byte(bytes, at + 1);
        if (next !== 0 && next !== 0xff && !_isBare(next)) return at;
        at = bytes.indexOf(0xff, at + (next === 0xff ? 1 : 2));
    }
    return bytes.length;
}

/** The pieces of a JPEG that are kept, and the orientation its EXIF declares. */
interface JpegPieces {
    readonly kept: Uint8Array[];
    readonly orientation: number;
}

/**
 * Walks a JPEG, and keeps what draws the picture. What follows the end of the picture is left
 * out: a camera appends a second image there, or a film, each with metadata of its own.
 */
function _walkJpeg(bytes: Uint8Array): JpegPieces | null {
    const kept: Uint8Array[] = [];
    let orientation = 1;
    let hasScan = false;
    let at = 2;
    while (at + 1 < bytes.length) {
        if (bytes[at] !== 0xff) return null;
        const marker = _byte(bytes, at + 1);
        if (marker === 0xff) {
            at += 1; // fill byte
            continue;
        }
        if (marker === 0xd9) {
            kept.push(bytes.subarray(at, at + 2));
            break;
        }
        let end = _endOfSegment(bytes, at);
        if (end === -1) return null;
        const body = bytes.subarray(at + 4, end); // empty for a marker that stands alone
        if (orientation === 1) orientation = _segmentOrientation(marker, body);
        if (marker === 0xda) {
            hasScan = true;
            end = _endOfScan(bytes, end);
        }
        if (_isPictureSegment(marker, body)) kept.push(bytes.subarray(at, end));
        at = end;
    }
    // Without its end marker, the file was cut: a browser still draws what there is.
    return hasScan ? { kept, orientation } : null;
}

function _stripJpeg(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
    const walked = _walkJpeg(bytes);
    if (!walked) return null;
    const { kept, orientation } = walked;
    if (orientation !== 1) {
        const exif = _concat([_ascii(EXIF_HEADER), _orientationOnly(orientation)]);
        const head = new Uint8Array([0xff, 0xe1, 0, exif.length + 2]);
        // After the JFIF header, which must come first when there is one.
        const isJfif = kept[0]?.[1] === 0xe0;
        kept.splice(isJfif ? 1 : 0, 0, _concat([head, exif]));
    }
    return _concat([bytes.subarray(0, 2), ...kept]);
}

// ─── PNG ─────────────────────────────────────────────────────────────────────────

/**
 * The ancillary chunks that change what a PNG shows: transparency, colours, size, animation.
 * Every other one — text, EXIF, date, content credentials, a maker's own — only speaks about it.
 */
const PNG_PICTURE = new Set(
    "tRNS gAMA cHRM sRGB iCCP sBIT bKGD hIST sPLT pHYs cICP mDCV cLLI acTL fcTL fdAT".split(" ")
);

/** Whether a PNG cannot be drawn without this chunk: its name then starts with a capital. */
const _isCritical = (type: string): boolean => /^[A-Z]/.test(type);

/** The checksum a PNG chunk carries: CRC-32 over its name and its body. */
function _crc32(bytes: Uint8Array): number {
    let crc = 0xffffffff;
    for (const byte of bytes) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

/** One PNG chunk: its length, its name, its body, its checksum. */
function _pngChunk(type: string, body: Uint8Array): Uint8Array {
    const chunk = _concat([new Uint8Array(4), _ascii(type), body, new Uint8Array(4)]);
    const view = _view(chunk);
    view.setUint32(0, body.length);
    view.setUint32(chunk.length - 4, _crc32(chunk.subarray(4, chunk.length - 4)));
    return chunk;
}

/** Cut before its end, a PNG whose pixels were reached is kept as far as it goes, as it is drawn. */
function _stripPng(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
    const kept = [bytes.subarray(0, PNG_SIGNATURE.length)];
    const view = _view(bytes);
    let hasPixels = false;
    let at = PNG_SIGNATURE.length;
    while (at + 8 <= bytes.length) {
        const end = at + 12 + view.getUint32(at);
        const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
        if (type === "IDAT") hasPixels = true;
        if (type === "eXIf" && end <= bytes.length) {
            const orientation = _orientationOf(bytes.subarray(at + 8, end - 4));
            if (orientation !== 1) kept.push(_pngChunk("eXIf", _orientationOnly(orientation)));
        } else if (_isCritical(type) || PNG_PICTURE.has(type)) {
            kept.push(bytes.subarray(at, Math.min(end, bytes.length)));
        }
        if (type === "IEND") break;
        at = end;
    }
    return hasPixels ? _concat(kept) : null;
}

// ─── WebP ────────────────────────────────────────────────────────────────────────

const WEBP_EXIF_FLAG = 0x08;
const WEBP_XMP_FLAG = 0x04;

/** The chunks that draw a WebP, its colour profile included. EXIF and XMP are not among them. */
const WEBP_PICTURE = new Set(["VP8 ", "VP8L", "ALPH", "ANIM", "ANMF", "ICCP"]);
const WEBP_PIXELS = new Set(["VP8 ", "VP8L", "ANMF"]);

/** One RIFF chunk: its name, its length, its body, padded to an even length. */
function _riffChunk(name: string, body: Uint8Array): Uint8Array {
    const head = new Uint8Array(8);
    head.set(_ascii(name));
    _view(head).setUint32(4, body.length, true);
    return _concat([head, body, new Uint8Array(body.length % 2)]);
}

/** The pieces of a WebP that are kept, and what its header must say of them. */
interface WebpPieces {
    readonly kept: Uint8Array[];
    /** The header of the extended format, a copy held in `kept`; `null` for a simple file. */
    readonly extended: Uint8Array | null;
    readonly orientation: number;
}

/**
 * Walks a WebP, and keeps what draws the picture. Cut before its end, one whose pixels were
 * reached is kept as far as it goes.
 */
function _walkWebp(bytes: Uint8Array): WebpPieces | null {
    if (bytes.length < 20) return null;
    const view = _view(bytes);
    const total = Math.min(8 + view.getUint32(4, true), bytes.length);
    const kept: Uint8Array[] = [];
    let extended: Uint8Array | null = null;
    let orientation = 1;
    let hasPixels = false;
    for (let at = 12; at + 8 <= total;) {
        const size = view.getUint32(at + 4, true);
        // The last chunk of a careless writer lacks its padding.
        const end = at + 8 + size + (size % 2);
        const body = bytes.subarray(at + 8, Math.min(at + 8 + size, total));
        const name = String.fromCharCode(...bytes.subarray(at, at + 4));
        if (WEBP_PIXELS.has(name)) hasPixels = true;
        if (name === "EXIF") {
            const tiff = _hasText(body, 0, EXIF_HEADER) ? body.subarray(EXIF_HEADER.length) : body;
            orientation = _orientationOf(tiff);
        } else if (name === "VP8X" && body.length > 0) {
            extended = _riffChunk("VP8X", body);
            kept.push(extended);
        } else if (WEBP_PICTURE.has(name)) {
            kept.push(bytes.subarray(at, Math.min(end, total)));
        }
        at = end;
    }
    return hasPixels ? { kept, extended, orientation } : null;
}

function _stripWebp(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
    const walked = _walkWebp(bytes);
    if (!walked) return null;
    const { kept, extended, orientation } = walked;
    if (orientation !== 1) kept.push(_riffChunk("EXIF", _orientationOnly(orientation)));
    if (extended) {
        const flags = _byte(extended, 8) & ~(WEBP_EXIF_FLAG | WEBP_XMP_FLAG);
        extended[8] = orientation === 1 ? flags : flags | WEBP_EXIF_FLAG;
    }
    const out = _concat([bytes.subarray(0, 12), ...kept]);
    _view(out).setUint32(4, out.length - 8, true);
    return out;
}

// ─── GIF ─────────────────────────────────────────────────────────────────────────

/** Where a run of GIF sub-blocks ends, its terminator included — at the end of a file cut in it. */
function _endOfSubBlocks(bytes: Uint8Array, from: number): number {
    let at = from;
    while (at < bytes.length) {
        const size = _byte(bytes, at);
        at += size + 1;
        if (size === 0) return at;
    }
    return bytes.length;
}

/** Bytes a GIF colour table takes, read from the flags that announce it. */
const _colourTable = (flags: number): number => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);

/** Where the GIF block starting at `at` ends; `-1` when it is not one. */
function _endOfGifBlock(bytes: Uint8Array, at: number): number {
    if (bytes[at] === 0x21) return _endOfSubBlocks(bytes, at + 2);
    if (bytes[at] !== 0x2c) return -1;
    return _endOfSubBlocks(bytes, at + 11 + _colourTable(_byte(bytes, at + 9)));
}

/**
 * Whether a GIF block is about the picture and not part of it: a comment, or an application's own
 * — content credentials and XMP are there. The loop of an animation and its colour profile are
 * applications too, and are kept.
 */
function _isGifMetadata(bytes: Uint8Array, at: number): boolean {
    if (bytes[at] !== 0x21) return false;
    if (bytes[at + 1] === 0xfe) return true;
    if (bytes[at + 1] !== 0xff) return false;
    return !["NETSCAPE2.0", "ANIMEXTS1.0", "ICCRGBG1012"].some((name) =>
        _hasText(bytes, at + 3, name)
    );
}

/** Cut before its last byte, a GIF whose first image was reached is kept as far as it goes. */
function _stripGif(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
    if (bytes.length < 14) return null;
    let at = 13 + _colourTable(_byte(bytes, 10));
    const kept = [bytes.subarray(0, at)];
    let hasImage = false;
    while (at < bytes.length) {
        if (bytes[at] === 0x3b) return _concat([...kept, bytes.subarray(at, at + 1)]);
        const end = _endOfGifBlock(bytes, at);
        if (end === -1) return null;
        if (bytes[at] === 0x2c) hasImage = true;
        if (!_isGifMetadata(bytes, at)) kept.push(bytes.subarray(at, end));
        at = end;
    }
    return hasImage ? _concat(kept) : null;
}

const STRIPPERS: ReadonlyMap<string, (bytes: Uint8Array) => Uint8Array<ArrayBuffer> | null> =
    new Map([
        ["image/jpeg", _stripJpeg],
        ["image/png", _stripPng],
        ["image/webp", _stripWebp],
        ["image/gif", _stripGif],
    ]);

/**
 * An image file without its metadata, the picture untouched — not decoded, not compressed again.
 *
 * What is kept is named, everything else is left out: EXIF, XMP, IPTC, content credentials
 * (C2PA), comments, maker's segments, and whatever follows the end of the picture (the film of a
 * « live » photo, a depth map, a second image). Kept: the picture, its colour profile, its
 * transparency and its frames — and the orientation of a JPEG, a PNG or a WebP, in an EXIF block
 * that holds nothing else, or the photo would be shown lying down.
 *
 * @param bytes - The whole file.
 * @param type - Its real type, as {@link sniffImageType} answered it.
 * @returns The bytes to keep — `bytes` itself when there was nothing to take out — or `null` when
 *   the container cannot be followed as far as its picture.
 * @example
 * const clean = stripMetadata(bytes, "image/jpeg");
 */
export function stripMetadata(
    bytes: Uint8Array<ArrayBuffer>,
    type: string
): Uint8Array<ArrayBuffer> | null {
    const stripped = STRIPPERS.get(type)?.(bytes) ?? null;
    if (!stripped || stripped.length !== bytes.length) return stripped;
    return stripped.every((byte, i) => byte === bytes[i]) ? bytes : stripped;
}
