"use strict";
/**
 * readable-parts.cjs — opens what a text search cannot read as it lies on disk.
 *
 * ## Why this module exists
 *
 * `verify-deploy-no-secrets.cjs` looks for secret-shaped TEXT. A zip, a PDF and a vector tile
 * hold text too, under a form a search over the raw bytes does not see: deflated, cut in pieces
 * by the kerning of a line, or glued to a length byte that happens to be a letter. Those files
 * were skipped by extension, without a word: a profile offering its data as an archive could
 * have shipped a key in it under a green gate.
 *
 * {@link readableParts} yields the texts a file holds, each under the path that leads to it.
 * What it does not read is always SAID, in one of two ways:
 *
 *   • a **defect** — a format it opens, and could not open here (damaged, encrypted, over a
 *     bound). The caller must redden: the file claims to be readable and was not read.
 *   • a **note** — a format it does not open at all (an image, a font…), or a part of an opened
 *     file it passes over. The caller names it; nothing is wrong, and nothing was checked.
 *
 * ## What decides the format
 *
 * The first bytes, before the extension: an `.xlsx` or a `.kmz` is a zip, a tile is often
 * gzipped under a bare `.pbf`. The extension decides only where no signature exists.
 *
 * ## Bounds
 *
 * Every opening is bounded in bytes, entries, depth and time ({@link LIMITS}): an archive of a
 * few kilobytes opens into gigabytes, and a gate that never returns is a gate somebody removes.
 * A bound reached is a defect, never a silent stop.
 */

const path = require("node:path");
const zlib = require("node:zlib");

/** What one file of a deliverable may cost to open. */
const LIMITS = {
    /** Bytes coming out of every decompression of the file, all together. */
    bytes: 256 * 1024 * 1024,
    /** Entries of all the archives met in the file. */
    entries: 10_000,
    /** Containers inside containers. */
    depth: 4,
    /** Milliseconds, start to end. */
    ms: 20_000,
};

/** Formats named and not read: compressed pixels, glyph outlines, sound, other archives. */
const OPAQUE_EXT = new Set(
    (
        ".png .jpg .jpeg .gif .webp .avif .ico .woff .woff2 .ttf .otf .eot .tif .tiff .mp4 .webm " +
        ".pmtiles .mbtiles .parquet .7z .rar .xz .bz2 .zst"
    ).split(" ")
);

/** The same, told by their first bytes when the extension says something else. */
const OPAQUE_MAGIC = [
    { name: "PNG", bytes: [0x89, 0x50, 0x4e, 0x47] },
    { name: "JPEG", bytes: [0xff, 0xd8, 0xff] },
    { name: "archive 7z", bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c] },
    { name: "archive rar", bytes: [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07] },
    { name: "archive xz", bytes: [0xfd, 0x37, 0x7a, 0x58, 0x5a] },
    { name: "archive bzip2", bytes: [0x42, 0x5a, 0x68] },
    { name: "archive zstd", bytes: [0x28, 0xb5, 0x2f, 0xfd] },
    { name: "PMTiles", bytes: [0x50, 0x4d, 0x54, 0x69, 0x6c, 0x65, 0x73] },
];

const TILE_EXT = new Set([".pbf", ".mvt"]);

/**
 * @typedef {{ kind: "text", path: string, text: string }
 *   | { kind: "defect" | "note", path: string, why: string }} Part
 * @typedef {{ bytes: number, entries: number, deadline: number, limits: typeof LIMITS }} Budget
 */

/** A format this module opens, that would not open. Its message is what the gate prints. */
class Unreadable extends Error {}

/** @param {Uint8Array} bytes @param {number[]} magic */
const startsWith = (bytes, magic) => magic.every((b, i) => bytes[i] === b);

/** @param {Budget} budget */
function checkTime(budget) {
    if (performance.now() > budget.deadline) {
        throw new Unreadable(`lecture arrêtée après ${budget.limits.ms / 1000} s`);
    }
}

/**
 * Runs one of zlib's synchronous openers under what is left of the byte budget.
 *
 * @param {(b: Uint8Array, o: import("node:zlib").ZlibOptions) => Buffer} open
 * @param {Uint8Array} bytes
 * @param {Budget} budget
 * @param {import("node:zlib").ZlibOptions} [options]
 * @returns {Buffer}
 */
function inflate(open, bytes, budget, options = {}) {
    checkTime(budget);
    const left = Math.max(1, budget.limits.bytes - budget.bytes);
    try {
        const out = open(bytes, { ...options, maxOutputLength: left });
        budget.bytes += out.length;
        return out;
    } catch (e) {
        const code = /** @type {{ code?: string }} */ (e).code;
        throw new Unreadable(
            code === "ERR_BUFFER_TOO_LARGE"
                ? `s'ouvre au-delà de ${Math.round(budget.limits.bytes / 1024 / 1024)} Mo`
                : `décompression impossible (${code ?? String(e).slice(0, 60)})`
        );
    }
}

// ── zip ──────────────────────────────────────────────────────────────────────

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;

/**
 * Where the central directory of an archive starts, and how many entries it announces.
 *
 * @param {Buffer} zip
 * @returns {{ at: number, count: number, comment: string }}
 */
function zipDirectory(zip) {
    const lowest = Math.max(0, zip.length - 22 - 0xffff);
    for (let i = zip.length - 22; i >= lowest; i -= 1) {
        if (zip.readUInt32LE(i) !== END_OF_DIRECTORY) continue;
        const count = zip.readUInt16LE(i + 10);
        const at = zip.readUInt32LE(i + 16);
        if (count === 0xffff || at === 0xffffffff) throw new Unreadable("archive zip64");
        return { at, count, comment: zip.toString("utf-8", i + 22) };
    }
    throw new Unreadable("archive zip sans répertoire (tronquée ?)");
}

/**
 * The bytes of one entry, from its line of the central directory.
 *
 * @param {Buffer} zip
 * @param {number} at Offset of the entry's line in the directory.
 * @param {Budget} budget
 * @returns {Buffer}
 */
function zipEntry(zip, at, budget) {
    if ((zip.readUInt16LE(at + 8) & 1) !== 0) throw new Unreadable("entrée chiffrée");
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const local = zip.readUInt32LE(at + 42);
    const from = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (from + size > zip.length) throw new Unreadable("entrée hors de l'archive");
    const packed = zip.subarray(from, from + size);
    if (method === 0) return packed;
    if (method === 8) return inflate(zlib.inflateRawSync, packed, budget);
    throw new Unreadable(`méthode de compression ${method} inconnue`);
}

/**
 * @param {Buffer} zip @param {string} name @param {number} depth @param {Budget} budget
 * @returns {Generator<Part>}
 */
function* zipParts(zip, name, depth, budget) {
    const { at: start, count, comment } = zipDirectory(zip);
    if (comment !== "") yield { kind: "text", path: `${name}!(commentaire)`, text: comment };
    let at = start;
    for (let i = 0; i < count; i += 1) {
        if ((budget.entries += 1) > budget.limits.entries) {
            throw new Unreadable(`plus de ${budget.limits.entries} entrées`);
        }
        if (at + 46 > zip.length || zip.readUInt32LE(at) !== DIRECTORY_ENTRY) {
            throw new Unreadable("répertoire d'archive illisible");
        }
        const nameEnd = at + 46 + zip.readUInt16LE(at + 28);
        const entry = zip.toString("utf-8", at + 46, nameEnd);
        const inner = `${name}!${entry}`;
        if (!entry.endsWith("/")) {
            try {
                yield* openParts(zipEntry(zip, at, budget), inner, depth + 1, budget);
            } catch (e) {
                yield asDefect(e, inner);
            }
        }
        at = nameEnd + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    }
}

// ── PDF ──────────────────────────────────────────────────────────────────────

/** A parenthesised PDF string, its escapes included. */
const PDF_STRING = String.raw`\((?:\\[\s\S]|[^\\()])*\)`;
const PDF_SHOWN = new RegExp(
    String.raw`\[(?:${PDF_STRING}|<[0-9A-Fa-f\s]*>|[^\[\]()<>])*\]\s*TJ|(?:${PDF_STRING}|<[0-9A-Fa-f\s]*>)\s*(?:Tj|'|")`,
    "g"
);
const PDF_PIECE = new RegExp(`${PDF_STRING}|<[0-9A-Fa-f\\s]*>`, "g");

/** @param {string} piece A PDF string, `(…)` or `<…>`. @returns {string} */
function pdfString(piece) {
    if (piece.startsWith("<")) {
        return Buffer.from(piece.slice(1, -1).replace(/\s/g, ""), "hex").toString("latin1");
    }
    return piece
        .slice(1, -1)
        .replace(/\\(?:([0-7]{1,3})|\r?\n|([\s\S]))/g, (_whole, octal, char) =>
            octal === undefined ? (char ?? "") : String.fromCharCode(parseInt(octal, 8))
        );
}

/**
 * The text a page SHOWS, one line per text block: a line is written in pieces — cut by its
 * kerning (`[(to) -20 (ken)] TJ`), or one operator per letter — and a search over the
 * operators themselves sees none of it.
 *
 * @param {string} content A page's drawing operators.
 * @param {(piece: string) => string} read
 */
const pdfShown = (content, read) =>
    content
        .split(/\bET\b/)
        .map((block) => (block.match(PDF_SHOWN) ?? []).flatMap((s) => s.match(PDF_PIECE) ?? []))
        .map((pieces) => pieces.map(read).join(""))
        .filter((line) => line !== "")
        .join("\n");

/** @param {string} hex UTF-16 code units, as a glyph table writes them. */
const unicodeOf = (hex) =>
    String.fromCharCode(...(hex.match(/.{4}/g) ?? []).map((unit) => parseInt(unit, 16)));

/**
 * The glyph table a PDF font carries (`ToUnicode`), glyph number → letters. An office suite or a
 * browser writes its pages in glyph numbers: without the table there is no text in them at all.
 *
 * @param {string} content
 * @returns {Map<number, string>}
 */
function glyphTable(content) {
    /** @type {Map<number, string>} */
    const table = new Map();
    const sections = /beginbf(char|range)([\s\S]*?)endbf/g;
    for (const [, kind, body] of content.matchAll(sections)) {
        if (kind === "char") {
            for (const [, glyph, to] of body.matchAll(/<(\w+)>\s*<(\w+)>/g)) {
                table.set(parseInt(glyph, 16), unicodeOf(to));
            }
            continue;
        }
        const ranges = /<(\w+)>\s*<(\w+)>\s*(?:<(\w+)>|\[([^\]]*)\])/g;
        for (const [, first, last, to, list] of body.matchAll(ranges)) {
            const from = parseInt(first, 16);
            // Two bytes number a glyph: a range announcing more is damage, not a font.
            const count = Math.min(parseInt(last, 16) - from, 0xffff) + 1;
            const each = list?.match(/\w+/g);
            for (let i = 0; i < count; i += 1) {
                const letters = each
                    ? unicodeOf(each[i] ?? "")
                    : String.fromCharCode(parseInt(to, 16) + i);
                table.set(from + i, letters);
            }
        }
    }
    return table;
}

/**
 * The pages of a PDF read through its glyph tables — through EACH of them: which font a line is
 * set in is written three objects away, and a line read through another font's table is noise
 * that looks like no credential.
 *
 * @param {string[]} contents @param {Budget} budget
 * @returns {string[]}
 */
function glyphTexts(contents, budget) {
    const tables = contents.map(glyphTable).filter((table) => table.size > 0);
    const pages = contents.filter((content) => /\bBT\b/.test(content));
    return tables.flatMap((table) =>
        pages.map((page) => {
            checkTime(budget);
            return pdfShown(page, (piece) => {
                const bytes = Buffer.from(pdfString(piece), "latin1");
                let line = "";
                for (let i = 0; i + 1 < bytes.length; i += 2) {
                    line += table.get(bytes.readUInt16BE(i)) ?? "";
                }
                return line;
            });
        })
    );
}

/** Which strings of a PDF dictionary's `/Filter` this module undoes. */
const filtersOf = (/** @type {string} */ dictionary) =>
    /\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(dictionary)?.[1].match(/\/\w+/g) ?? [];

/**
 * The streams of a PDF opened, and what lies between them.
 *
 * @param {Buffer} pdf @param {string} name @param {Budget} budget
 * @returns {Generator<Part, { contents: string[], body: string }>}
 */
function* pdfStreams(pdf, name, budget) {
    const raw = pdf.toString("latin1");
    /** @type {string[]} */
    const contents = [];
    /** @type {string[]} */
    const outside = [];
    let images = false;
    let from = 0;
    const open = /\bstream\r?\n/g;
    for (let m = open.exec(raw); m !== null; m = open.exec(raw)) {
        const start = m.index + m[0].length;
        const end = raw.indexOf("endstream", start);
        if (end === -1) throw new Unreadable("flux de PDF sans fin");
        const dictionary = raw.slice(raw.lastIndexOf("obj", m.index), m.index);
        outside.push(raw.slice(from, m.index));
        from = end;
        open.lastIndex = end + "endstream".length;
        if (/\/Subtype\s*\/Image\b/.test(dictionary)) {
            images = true;
            continue;
        }
        const part = `${name}!flux@${start}`;
        const filters = filtersOf(dictionary);
        if (filters.length > 1 || (filters[0] ?? "/FlateDecode") !== "/FlateDecode") {
            yield {
                kind: "defect",
                path: part,
                why: `filtre de flux non lu (${filters.join(" ")})`,
            };
            continue;
        }
        try {
            const bytes = pdf.subarray(start, end);
            // `Z_SYNC_FLUSH`: the end-of-line before `endstream` is not part of the data.
            const finishFlush = zlib.constants.Z_SYNC_FLUSH;
            const opened =
                filters.length === 0
                    ? bytes
                    : inflate(zlib.inflateSync, bytes, budget, { finishFlush });
            const content = opened.toString("latin1");
            contents.push(content);
            yield { kind: "text", path: part, text: `${content}\n${pdfShown(content, pdfString)}` };
        } catch (e) {
            yield asDefect(e, part);
        }
    }
    outside.push(raw.slice(from));
    if (images) yield { kind: "note", path: name, why: "images d'un PDF" };
    return { contents, body: outside.join("\n") };
}

/**
 * @param {Buffer} pdf @param {string} name @param {Budget} budget
 * @returns {Generator<Part>}
 */
function* pdfParts(pdf, name, budget) {
    if (/\/Encrypt\b/.test(pdf.toString("latin1"))) throw new Unreadable("PDF chiffré");
    if (!pdf.includes("%%EOF")) throw new Unreadable("PDF tronqué");
    const { contents, body } = yield* pdfStreams(pdf, name, budget);
    // Titles, links and form values: every string of the document's own objects.
    const strings = (body.match(PDF_PIECE) ?? []).map(pdfString).join("\n").replace(/\0/g, "");
    yield { kind: "text", path: name, text: `${body}\n${strings}` };
    const read = glyphTexts(contents, budget);
    if (read.length > 0) {
        yield { kind: "text", path: `${name}!texte`, text: read.join("\n") };
    } else if ([body, ...contents].some((text) => /\/Identity-H\b/.test(text))) {
        yield { kind: "note", path: name, why: "texte d'un PDF en numéros de glyphes, sans table" };
    }
}

// ── protobuf: vector tiles and glyphs ────────────────────────────────────────

/**
 * @typedef {{ field: number, bytes?: Buffer, number?: number }} Field
 */

/** @param {Buffer} bytes @param {number} at @returns {[number, number] | null} value, next */
function varint(bytes, at) {
    let value = 0;
    for (let i = 0; i < 10; i += 1) {
        const byte = bytes[at + i];
        if (byte === undefined) return null;
        value += (byte & 0x7f) * 2 ** (7 * i);
        if (byte < 0x80) return [value, at + i + 1];
    }
    return null;
}

/** Bytes a fixed-width wire type takes. */
const FIXED = new Map([
    [1, 8],
    [5, 4],
]);

/**
 * The fields of a message, or `null` when the bytes are not one.
 *
 * @param {Buffer} bytes
 * @returns {Field[] | null}
 */
function message(bytes) {
    /** @type {Field[]} */
    const fields = [];
    let at = 0;
    while (at < bytes.length) {
        const tag = varint(bytes, at);
        if (tag === null || tag[0] < 8) return null;
        const field = Math.floor(tag[0] / 8);
        const wire = tag[0] % 8;
        at = tag[1];
        if (wire === 0 || wire === 2) {
            const value = varint(bytes, at);
            if (value === null) return null;
            at = value[1];
            if (wire === 0) fields.push({ field, number: value[0] });
            else {
                if (at + value[0] > bytes.length) return null;
                fields.push({ field, bytes: bytes.subarray(at, at + value[0]) });
                at += value[0];
            }
            continue;
        }
        const width = FIXED.get(wire);
        if (width === undefined || at + width > bytes.length) return null;
        fields.push({ field });
        at += width;
    }
    return fields;
}

/** Is this text and not a message? A message starts with a tag, and small tags are controls. */
const isPlainText = (/** @type {Buffer} */ bytes) => bytes.every((b) => b >= 0x20 && b !== 0x7f);

/**
 * Every string of a message, however deep, each on its own line — cut from the length byte
 * before it, which is a letter one time out of five.
 *
 * @param {Buffer} bytes @param {Set<string>} out @param {Budget} budget @param {number} depth
 */
function messageStrings(bytes, out, budget, depth = 0) {
    checkTime(budget);
    for (const { bytes: value } of message(bytes) ?? []) {
        if (value === undefined || value.length === 0) continue;
        if (!isPlainText(value) && depth < 8 && message(value) !== null) {
            messageStrings(value, out, budget, depth + 1);
        } else out.add(value.toString("utf-8"));
    }
}

/**
 * The `"key":"value"` pairs of a tile's features. A tile keeps names and values in two lists
 * and joins them by number: apart, a password's name and its value say nothing.
 *
 * @param {Buffer} tile @param {Set<string>} out @param {Budget} budget
 */
function tilePairs(tile, out, budget) {
    for (const layer of message(tile) ?? []) {
        if (layer.field !== 3 || layer.bytes === undefined) continue;
        const fields = message(layer.bytes) ?? [];
        const texts = (/** @type {number} */ field) =>
            fields.flatMap((f) => (f.field === field && f.bytes ? [f.bytes] : []));
        const keys = texts(3).map((b) => b.toString("utf-8"));
        const values = texts(4).map((b) =>
            message(b)
                ?.find((f) => f.field === 1)
                ?.bytes?.toString("utf-8")
        );
        for (const feature of texts(2)) {
            checkTime(budget);
            const tags = message(feature)?.find((f) => f.field === 2)?.bytes;
            if (tags === undefined) continue;
            for (let at = 0; at < tags.length;) {
                const key = varint(tags, at);
                const value = key && varint(tags, key[1]);
                if (!key || !value) break;
                at = value[1];
                const text = values[value[0]];
                if (text !== undefined) out.add(`"${keys[key[0]]}":"${text}"`);
            }
        }
    }
}

/**
 * @param {Buffer} tile @param {string} name @param {Budget} budget
 * @returns {Generator<Part>}
 */
function* tileParts(tile, name, budget) {
    if (message(tile) === null) throw new Unreadable("tuile illisible (pas un message protobuf)");
    /** @type {Set<string>} */
    const strings = new Set();
    messageStrings(tile, strings, budget);
    tilePairs(tile, strings, budget);
    yield { kind: "text", path: name, text: [...strings].join("\n") };
}

// ── The dispatcher ───────────────────────────────────────────────────────────

/** @param {unknown} e @param {string} at @returns {Part} */
function asDefect(e, at) {
    if (e instanceof Unreadable) return { kind: "defect", path: at, why: e.message };
    // A read past the end of a damaged file: `Buffer` throws a RangeError of its own.
    if (e instanceof RangeError) return { kind: "defect", path: at, why: "fichier endommagé" };
    throw e;
}

/** `PK` alone is a text that starts so; an archive goes on with one of two record types. */
const ZIP_MAGIC = [
    [0x50, 0x4b, 0x03, 0x04],
    [0x50, 0x4b, 0x05, 0x06],
];

/**
 * @param {Buffer} bytes
 * @param {string} name What the parts are named after.
 * @param {number} depth
 * @param {Budget} budget
 * @param {string} [as] The name the extension is read from: a compressed twin's original.
 * @returns {Generator<Part>}
 */
function* openParts(bytes, name, depth, budget, as = name) {
    checkTime(budget);
    if (depth > budget.limits.depth) {
        throw new Unreadable(`plus de ${budget.limits.depth} ouvertures imbriquées`);
    }
    const ext = path.extname(as).toLowerCase();
    const opaque = OPAQUE_MAGIC.find((m) => startsWith(bytes, m.bytes));
    if (opaque !== undefined || OPAQUE_EXT.has(ext)) {
        yield { kind: "note", path: name, why: opaque?.name ?? ext };
    } else if (startsWith(bytes, [0x1f, 0x8b]) || ext === ".gz") {
        const opened = inflate(zlib.gunzipSync, bytes, budget);
        yield* openParts(opened, name, depth + 1, budget, as.replace(/\.gz$/i, ""));
    } else if (ext === ".br") {
        const opened = inflate(zlib.brotliDecompressSync, bytes, budget);
        yield* openParts(opened, name, depth + 1, budget, as.replace(/\.br$/i, ""));
    } else if (ZIP_MAGIC.some((magic) => startsWith(bytes, magic)) || ext === ".zip") {
        yield* zipParts(bytes, name, depth, budget);
    } else if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46]) || ext === ".pdf") {
        yield* pdfParts(bytes, name, budget);
    } else if (TILE_EXT.has(ext)) {
        yield* tileParts(bytes, name, budget);
    } else {
        yield { kind: "text", path: name, text: bytes.toString("utf-8") };
    }
}

/**
 * Every text a file holds, and everything in it that was not read.
 *
 * @param {Buffer} bytes The file, as it lies on disk.
 * @param {string} name Its path — what the parts are named after, and where the extension is read.
 * @param {typeof LIMITS} [limits]
 * @returns {Generator<Part>}
 */
function* readableParts(bytes, name, limits = LIMITS) {
    const budget = { bytes: 0, entries: 0, deadline: performance.now() + limits.ms, limits };
    try {
        yield* openParts(bytes, name, 0, budget);
    } catch (e) {
        yield asDefect(e, name);
    }
}

module.exports = { LIMITS, readableParts };
