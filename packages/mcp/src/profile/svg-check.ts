/*!
 * @geoleaf/mcp — whether an SVG file of a profile holds active content
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A profile may carry SVG files — an icon sprite, a layer's legend — and the server that
 * publishes the profile serves them from the application's own origin: opened by its address, an
 * SVG that holds a script runs there. Cleaning one needs a document parser, which this server
 * does not have; so it does not clean, it refuses. The reading is on the text, and errs on the
 * side of refusing: a file that only looks active is refused too, and the profile's author cleans
 * it or leaves it out.
 */

/** A numeric character reference: `&#106;`, `&#x6A;`, with or without its semicolon. */
const CHAR_REF = /&#(x[0-9a-f]{1,6}|[0-9]{1,7});?/gi;

/** What an address parser skips inside a scheme, and the entities that spell the same. */
const SKIPPED = /[\t\n\r]|&(?:tab|newline);/gi;

/** The namespace prefix of an element's name: `<svg:script` is read as `<script`. */
const ELEMENT_PREFIX = /<[a-z0-9]+:/g;

/** What makes an SVG active, each by the word a refusal names it with. */
const ACTIVE: ReadonlyArray<readonly [string, RegExp]> = [
    // An entity declared in the file can spell anything below once expanded.
    ["a document type declaration", /<!(?:doctype|entity)/],
    ["a script", /<script[\s/>]/],
    ["an embedded document", /<(?:foreignobject|iframe|embed|object|handler|listener)[\s/>]/],
    ["an event handler", /[\s"'/]on[a-z]+\s*=/],
    ["a script address", /(?:javascript|vbscript|livescript)\s*:|data\s*:\s*text\//],
    // A reference is a fragment of the file or an inline raster image; anything else is fetched or
    // opened — an SVG written in the address included, a second file nothing here reads.
    [
        "a link outside the file",
        /href\s*=\s*(?:"\s*(?!#|data:image\/(?:png|jpe?g|gif|webp)[;,])|'\s*(?!#|data:image\/(?:png|jpe?g|gif|webp)[;,])|[^\s"'#])/,
    ],
    ["a link outside the file", /url\(\s*["']?\s*(?!#|data:image\/(?:png|jpe?g|gif|webp)[;,])/],
    ["a style sheet import", /@import/],
    // A style sheet escape spells `url(` or `@import` without writing them.
    ["an escaped character in a style", /\\[0-9a-f]/],
];

/**
 * Tells whether an SVG file holds active content, as a text read without a parser.
 *
 * @param text - The file, decoded.
 * @returns What it holds — a script, an event handler, an embedded document, a link outside the
 *   file, a document type declaration, an import, an escaped character in a style — or `null` for a drawing that holds none.
 *   `"no SVG element"` for a file that is not an SVG at all.
 * @example
 * activeSvg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h8v8z"/></svg>'); // null
 * activeSvg('<svg onload="alert(1)"/>'); // "an event handler"
 * activeSvg('<svg><a href="https://example.org"><path/></a></svg>'); // "a link outside the file"
 */
export function activeSvg(text: string): string | null {
    const read = text
        .replace(CHAR_REF, (_, code: string) => {
            const point = /^x/i.test(code) ? parseInt(code.slice(1), 16) : parseInt(code, 10);
            return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
        })
        .replace(/&colon;/gi, ":")
        .replace(SKIPPED, "")
        .toLowerCase()
        .replace(ELEMENT_PREFIX, "<");
    if (!/<svg[\s/>]/.test(read)) return "no SVG element";
    for (const [what, pattern] of ACTIVE) if (pattern.test(read)) return what;
    return null;
}
