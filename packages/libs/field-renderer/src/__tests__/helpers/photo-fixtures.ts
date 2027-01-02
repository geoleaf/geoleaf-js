/** Image files built byte by byte: small, sound, and carrying the metadata a test asks for. */

const ascii = (text: string): number[] => Array.from(text, (c) => c.charCodeAt(0));
const be16 = (n: number): number[] => [(n >> 8) & 255, n & 255];
const be32 = (n: number): number[] => [...be16(n >>> 16), ...be16(n & 0xffff)];
const le32 = (n: number): number[] => be32(n).reverse();

/** What the fixtures hide in the metadata; a clean file holds none of it. */
export const SECRET = "GPS48.85N";

/** An EXIF block declaring `orientation` and holding {@link SECRET}. */
export function exif(orientation: number, isLittle = false): number[] {
    const u16 = (n: number): number[] => (isLittle ? be16(n).reverse() : be16(n));
    const u32 = (n: number): number[] => (isLittle ? le32(n) : be32(n));
    return [
        ...ascii(isLittle ? "II" : "MM"),
        ...u16(42),
        ...u32(8),
        ...u16(2),
        // A maker's entry first: the orientation is not where a lazy reader would expect it.
        ...[...u16(0x010f), ...u16(2), ...u32(SECRET.length), ...u32(38)],
        ...[...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientation), 0, 0],
        ...u32(0),
        ...ascii(SECRET),
    ];
}

/** One JPEG segment. */
export const segment = (marker: number, body: number[]): number[] => [
    0xff,
    marker,
    ...be16(body.length + 2),
    ...body,
];

/** The coded data of the fixture's picture: a stuffed byte and a restart marker in it. */
const SCAN = [...segment(0xda, [1, 1, 0, 0, 63, 0]), 0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56];
const JFIF = segment(0xe0, [...ascii("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const ICC = segment(0xe2, [...ascii("ICC_PROFILE\0"), 1, 1, 7, 7]);
const TABLES = segment(0xdb, [0, 1, 2, 3]);

/** A JPEG: `extra` goes after its JFIF header, `after` behind its end. */
export function jpeg(extra: number[] = [], after: number[] = []): Uint8Array<ArrayBuffer> {
    return new Uint8Array([
        ...[0xff, 0xd8],
        ...JFIF,
        ...extra,
        ...ICC,
        ...TABLES,
        ...SCAN,
        ...[0xff, 0xd9],
        ...after,
    ]);
}

/** One PNG chunk; its checksum is not read by anything here. */
const chunk = (type: string, body: number[]): number[] => [
    ...be32(body.length),
    ...ascii(type),
    ...body,
    ...[1, 2, 3, 4],
];

/** A PNG, with `extra` chunks before its pixels and `after` behind its end. */
export function png(
    extra: ReadonlyArray<readonly [string, number[]]> = [],
    after: number[] = []
): Uint8Array<ArrayBuffer> {
    return new Uint8Array([
        ...[0x89, ...ascii("PNG\r\n"), 0x1a, 0x0a],
        ...chunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]),
        ...extra.flatMap(([type, body]) => chunk(type, body)),
        ...chunk("IDAT", [9, 9, 9]),
        ...chunk("IEND", []),
        ...after,
    ]);
}

const riff = (name: string, body: number[]): number[] => [
    ...ascii(name),
    ...le32(body.length),
    ...body,
    ...(body.length % 2 ? [0] : []),
];

/** An extended WebP announcing `flags`, with `extra` chunks after its pixels. */
export function webp(
    flags = 0,
    extra: ReadonlyArray<readonly [string, number[]]> = []
): Uint8Array<ArrayBuffer> {
    const body = [
        ...ascii("WEBP"),
        ...riff("VP8X", [flags, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
        ...riff("VP8 ", [5, 5, 5]),
        ...extra.flatMap(([name, bytes]) => riff(name, bytes)),
    ];
    return new Uint8Array([...ascii("RIFF"), ...le32(body.length), ...body]);
}

/** A GIF of one frame, with `extra` blocks before it. */
export function gif(extra: number[] = []): Uint8Array<ArrayBuffer> {
    return new Uint8Array([
        ...ascii("GIF89a"),
        ...[1, 0, 1, 0, 0x80, 0, 0],
        ...[0, 0, 0, 255, 255, 255],
        ...extra,
        ...[0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0],
        ...[2, 2, 0x44, 1, 0],
        0x3b,
    ]);
}

/** Bytes as text, one character a byte — to look for what should be gone. */
export const text = (bytes: Uint8Array): string =>
    Array.from(bytes, (b) => String.fromCharCode(b)).join("");

/** Text as bytes. */
export const bytesOf = ascii;
