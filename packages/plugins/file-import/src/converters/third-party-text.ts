/*!
 * GeoLeaf File Import Plugin — Third-party text
 * What a file says about its features is written by whoever made the file: it leaves the
 * converters as plain text, with web links only, and never under a key that reaches a prototype.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { stripMarkup } from "@geoleaf/host-runtime";

/** Keys that would reach an object's prototype if a file were allowed to name them. */
const PROTOTYPE_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Whether a key read from a file must never be written onto a properties object.
 *
 * @param key - A property name taken from the file.
 * @returns `true` for `__proto__`, `constructor` and `prototype`.
 */
export function isReservedKey(key: string): boolean {
    return PROTOTYPE_KEYS.has(key);
}

/** What opens a tag, a comment or a declaration: the mark of text that is still markup. */
const TAG_OPENER = /<[a-z!/?]/i;

/**
 * The text of a string, in which nothing opens a tag any more.
 *
 * Without a `<` there is no tag and without a `&` no entity: the string is its own text, and the
 * parse is skipped — a track carries a time and an elevation per point, and a hundred thousand
 * parses of a date is what a long file would cost.
 *
 * 🛑 One parse is not enough: markup escaped twice (`&amp;lt;img&amp;gt;` in the file) comes
 * out of the first as `<img>`, text that a page would read as a tag. The parse is run again
 * while a tag opener is left, and what still opens one after that loses its `<`.
 */
function _textOf(text: string): string {
    if (!/[<&]/.test(text)) return text.trim();
    let out = stripMarkup(text);
    for (let pass = 0; pass < 3 && TAG_OPENER.test(out); pass += 1) out = stripMarkup(out);
    return (TAG_OPENER.test(out) ? out.replaceAll("<", "") : out).trim();
}

/**
 * Reduces a value read from a file to plain text.
 *
 * A string goes through a real HTML parse (`stripMarkup`): tags are dropped, `<script>` and
 * `<style>` bodies with them, entities are decoded. The object form `{ "@type": "html", value }`
 * — how `@tmcw/togeojson` hands over a description written as HTML or in a CDATA section — is
 * reduced the same way from its `value`. A finite number becomes its text.
 *
 * @param value - The value as read: a string, a number, or the object form of a description.
 * @returns The trimmed text; an empty string for anything else.
 */
export function toPlainText(value: unknown): string {
    if (typeof value === "string") return _textOf(value);
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
        const inner = (value as { value?: unknown }).value;
        return typeof inner === "string" ? _textOf(inner) : "";
    }
    return "";
}

/**
 * Keeps an address only when it is an absolute `http:` or `https:` URL.
 *
 * @param href - The address as written in the file.
 * @returns The address, trimmed, or `null` for any other scheme or a relative address.
 */
export function safeWebLink(href: string): string | null {
    const trimmed = typeof href === "string" ? href.trim() : "";
    if (!trimmed) return null;
    try {
        const { protocol } = new URL(trimmed);
        return protocol === "http:" || protocol === "https:" ? trimmed : null;
    } catch {
        return null;
    }
}

/** How deep {@link plainTextDeep} follows nested values. Deeper, a value is dropped. */
const MAX_TEXT_DEPTH = 8;

/**
 * Reduces every text a value holds to plain text, however it is nested.
 *
 * A converter that hands its parsing to a library does not know every property the library
 * writes — a time span as an object, a style address, whatever a later version adds. Rather than
 * naming them, everything the library returned goes through here: strings and the object form of
 * an HTML description become text, arrays and objects are followed, a key that reaches a
 * prototype is dropped, numbers and booleans are kept.
 *
 * @param value - What a library returned for the properties of a feature.
 * @returns A copy in which no string opens a tag.
 * @example
 * plainTextDeep({ timespan: { begin: "<b>2026</b>" }, visible: true });
 * // → { timespan: { begin: "2026" }, visible: true }
 */
export function plainTextDeep(value: unknown): unknown {
    return _deep(value, 0);
}

/** {@link plainTextDeep}, with the depth it has reached. */
function _deep(value: unknown, depth: number): unknown {
    if (typeof value === "string") return _textOf(value);
    if (value === null || typeof value !== "object") return value;
    if (depth >= MAX_TEXT_DEPTH) return "";
    if (Array.isArray(value)) return value.map((item) => _deep(item, depth + 1));
    if ((value as { "@type"?: unknown })["@type"] === "html") return toPlainText(value);
    return Object.fromEntries(
        Object.entries(value)
            .filter(([key]) => !isReservedKey(key))
            .map(([key, item]) => [key, _deep(item, depth + 1)])
    );
}
