/*!
 * @geoleaf-plugins/elevation-profile — The size an image announces
 *
 * A few dozen kilobytes of image can announce sixteen thousand pixels a side and decode to a
 * gigabyte. What an elevation tile announces is therefore read from its first bytes, before the
 * browser is asked to decode anything.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The width and height an image announces, in pixels. */
interface ImageSize {
    readonly width: number;
    readonly height: number;
}

const ascii = (bytes: Uint8Array, at: number, text: string): boolean =>
    [...text].every((char, i) => bytes[at + i] === char.charCodeAt(0));

function pngSize(bytes: Uint8Array, view: DataView): ImageSize | null {
    const isPng = bytes[0] === 0x89 && ascii(bytes, 1, "PNG") && ascii(bytes, 12, "IHDR");
    if (!isPng || bytes.length < 24) return null;
    return { width: view.getUint32(16), height: view.getUint32(20) };
}

function webpSize(bytes: Uint8Array, view: DataView): ImageSize | null {
    if (!ascii(bytes, 0, "RIFF") || !ascii(bytes, 8, "WEBP") || bytes.length < 30) return null;
    if (ascii(bytes, 12, "VP8X")) {
        const width = 1 + view.getUint16(24, true) + ((bytes[26] ?? 0) << 16);
        const height = 1 + view.getUint16(27, true) + ((bytes[29] ?? 0) << 16);
        return { width, height };
    }
    if (ascii(bytes, 12, "VP8L") && bytes[20] === 0x2f) {
        const bits = view.getUint32(21, true);
        return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
    }
    if (ascii(bytes, 12, "VP8 ") && bytes[23] === 0x9d && bytes[24] === 0x01) {
        return {
            width: view.getUint16(26, true) & 0x3fff,
            height: view.getUint16(28, true) & 0x3fff,
        };
    }
    return null;
}

function jpegSize(bytes: Uint8Array, view: DataView): ImageSize | null {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    for (let at = 2; at + 9 <= bytes.length;) {
        if (bytes[at] !== 0xff) return null;
        const marker = bytes[at + 1] ?? 0;
        // Start-of-frame markers carry the size; the four others in their range do not.
        const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
        if (isFrame) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
        at += 2 + view.getUint16(at + 2);
    }
    return null;
}

/**
 * Reads the size a PNG, WebP or JPEG image announces, from the beginning of its bytes.
 *
 * @param bytes The first bytes of the image; a few hundred are enough for a PNG or a WebP.
 * @returns The announced size, or `null` when the bytes are none of the three formats or stop
 *   before saying it.
 */
export function announcedImageSize(bytes: Uint8Array): ImageSize | null {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return pngSize(bytes, view) ?? webpSize(bytes, view) ?? jpegSize(bytes, view);
}
