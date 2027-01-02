/*!
 * @geoleaf/mcp — whether an SVG file of a profile is a drawing and nothing more
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A profile may carry SVG files — an icon sprite, a layer's legend — and the server that
 * publishes the profile serves them from the application's own origin: opened by its address, an
 * SVG that holds a script runs there. Cleaning one needs a document parser, which this server
 * does not have; so it does not clean, it refuses, and the file it accepts is published as its
 * author wrote it.
 *
 * It reads the file against a list of what a drawing is made of (`svg-names.ts`), not against one
 * of what is dangerous: an element, an attribute, a function of a style the list does not hold is
 * refused, and so is a file that is not well-formed — what a browser would make of it is not
 * known. The grammar read is the strict one of XML: each tag closed, each value quoted, no entity
 * but the five XML defines. Every value is judged once its references are decoded.
 *
 * The text read here must be the one a browser reads. A browser follows the file's byte order mark
 * or its XML declaration: the same bytes in UTF-16 or ISO-2022-JP can spell a script this reading
 * does not see. So an SVG is UTF-8, says nothing else, and holds no character XML forbids.
 */

import {
    ANIMATIONS,
    ELEMENTS,
    FREE_TEXT,
    STYLE_FUNCTIONS,
    STYLE_RULES,
    SVG_NS,
    TEXT_ONLY,
    XLINK_NS,
    XML_NS,
    isDrawingAttribute,
    isEditorNamespace,
} from "./svg-names.js";

/** What stops the reading: a reason, by the words a refusal names it with. */
class Refused extends Error {}

const refuse = (what: string): never => {
    throw new Refused(what);
};

const MALFORMED = "a text that is not well-formed XML";
const OUTSIDE = "a link outside the file";

/** An attribute as written: its name, and its value decoded. */
interface Attribute {
    readonly name: string;
    readonly value: string;
}

/** An open element: its name as written, what it is, and the namespaces in force inside it. */
interface Open {
    readonly name: string;
    /** Its local name in the SVG namespace; `null` for an editor's note. */
    readonly svg: string | null;
    readonly scope: ReadonlyMap<string, string>;
}

// ─── Values ──────────────────────────────────────────────────────────────────

const ENTITIES: ReadonlyMap<string, string> = new Map([
    ["amp", "&"],
    ["lt", "<"],
    ["gt", ">"],
    ["quot", '"'],
    ["apos", "'"],
]);

/** A character by its number, as many zeros as stand before it; refused when XML has none there. */
function character(digits: string): string {
    const isHex = /^x[0-9a-fA-F]+$/.test(digits);
    if (!isHex && !/^[0-9]+$/.test(digits)) return refuse(MALFORMED);
    const point = isHex ? parseInt(digits.slice(1), 16) : parseInt(digits, 10);
    const isText = point === 9 || point === 10 || point === 13 || point >= 0x20;
    return isText && point <= 0x10ffff ? String.fromCodePoint(point) : refuse(MALFORMED);
}

/** A text with its references replaced; an entity XML does not define is refused. */
function decoded(text: string): string {
    return text.replace(/&[#\w]*;?/g, (reference) => {
        if (!reference.endsWith(";")) refuse(MALFORMED);
        const name = reference.slice(1, -1);
        if (name.startsWith("#")) return character(name.slice(1));
        return ENTITIES.get(name) ?? refuse("an entity the file does not define");
    });
}

/** What a reference may name: a part of the file, or a raster image or a font written in it. */
const INSIDE =
    /^\s*(?:#|data:image\/(?:png|jpe?g|gif|webp)[;,]|data:font\/(?:woff2?|ttf|otf)[;,])/i;

/** How much of an address tells where it leads. */
const ADDRESS_HEAD = 200;

/** Refuses an address that leads out of the file; empty, it names the file. An inline SVG is a second file, unread here. */
function judgeAddress(value: string): void {
    // A line break or a tab is skipped inside a scheme.
    const head = value.slice(0, ADDRESS_HEAD).replace(/[\t\n\r]/g, "");
    if (/^\s*(?:javascript|vbscript|data\s*:\s*text)/i.test(head)) refuse("a script address");
    if (head !== "" && !INSIDE.test(head)) refuse(OUTSIDE);
}

/** The longest name of a function looked at: none of the list is near it. */
const FUNCTION_NAME = 40;

/** Refuses a style that imports another, or opens a rule the list does not hold. */
function judgeRules(text: string): void {
    for (const [, name = ""] of text.matchAll(/@([\w-]*)/g)) {
        const rule = name.toLowerCase();
        if (rule === "import") refuse("a style sheet import");
        if (!STYLE_RULES.has(rule)) refuse("an unknown rule in a style");
    }
}

/** Refuses a style that reads an address, calls an unknown function, or spells in escapes. */
function judgeStyle(text: string): void {
    if (text.includes("\\")) refuse("an escaped character in a style");
    judgeRules(text);
    for (let at = text.indexOf("("); at >= 0; at = text.indexOf("(", at + 1)) {
        const before = text.slice(Math.max(0, at - FUNCTION_NAME), at);
        const name = /[\w-]+$/.exec(before)?.[0].toLowerCase();
        if (name === undefined) continue;
        if (!STYLE_FUNCTIONS.has(name)) refuse("an unknown function in a style");
        if (name === "url") {
            const address = text.slice(at + 1, at + 1 + ADDRESS_HEAD);
            judgeAddress(address.replace(/^\s*["']/, ""));
        }
    }
}

// ─── Attributes ──────────────────────────────────────────────────────────────

const local = (name: string): string => name.slice(name.indexOf(":") + 1);
/** A name as a refusal quotes it: letters, digits and `_.-` by the grammar, and cut. */
const shown = (name: string): string => name.slice(0, 40);
const prefixOf = (name: string): string => name.slice(0, Math.max(0, name.indexOf(":")));

/** Judges an attribute without a prefix, on an element of the drawing. */
function judgePlain({ name, value }: Attribute, element: string): void {
    if (/^on/i.test(name)) refuse("an event handler");
    if (name === "href") return judgeAddress(value);
    if (name === "style") return judgeStyle(value);
    if (FREE_TEXT.has(name) || /^(?:data|aria)-[\w.-]+$/.test(name)) return;
    if (!isDrawingAttribute(name)) refuse(`an attribute a drawing does not need (${shown(name)})`);
    judgeStyle(value);
    if (name === "attributeName" && ANIMATIONS.has(element)) {
        // Animated, an address or a style would be another than the one judged.
        if (!isDrawingAttribute(value.trim())) refuse("an animated address or style");
    }
}

/** Judges an attribute whose prefix stands for the namespace `uri`. */
function judgePrefixed({ name, value }: Attribute, uri: string): void {
    if (uri === XLINK_NS && local(name) === "href") return judgeAddress(value);
    // `xml:base` moves every address of the file.
    if (uri === XML_NS && local(name) === "base") refuse(OUTSIDE);
}

/** Judges one attribute, its namespace known. */
function judgeAttribute(attribute: Attribute, element: Open): void {
    const prefix = prefixOf(attribute.name);
    if (attribute.name === "xmlns" || prefix === "xmlns") return;
    if (prefix === "") {
        if (element.svg !== null) return judgePlain(attribute, element.svg);
        // An editor's note does nothing; read as HTML, a handler written on it would.
        if (/^on/i.test(local(attribute.name))) refuse("an event handler");
        return;
    }
    judgePrefixed(attribute, element.scope.get(prefix) ?? refuse(MALFORMED));
}

/** What a prefix means when it is one of these, and nothing else. */
const FIXED_PREFIXES: ReadonlyMap<string, string> = new Map([
    ["", SVG_NS],
    ["xlink", XLINK_NS],
    ["xml", XML_NS],
]);

/** The most prefixes in force: an editor declares a dozen. */
const MAX_PREFIXES = 64;

/** The namespaces in force inside an element, its own declarations included. */
function scopeOf(
    attributes: readonly Attribute[],
    outer: ReadonlyMap<string, string>
): ReadonlyMap<string, string> {
    const declared = attributes.flatMap(({ name, value }): Array<[string, string]> => {
        if (name === "xmlns") return [["", value]];
        return prefixOf(name) === "xmlns" ? [[local(name), value]] : [];
    });
    // Read as HTML, `xlink:href` is a link whatever its prefix is bound to, and an element without
    // a prefix is SVG's: neither may mean anything else here.
    for (const [prefix, uri] of declared) {
        if ((FIXED_PREFIXES.get(prefix) ?? uri) !== uri) refuse("an element that is not SVG");
    }
    if (declared.length === 0) return outer;
    const scope = new Map([...outer, ...declared]);
    return scope.size > MAX_PREFIXES ? refuse(MALFORMED) : scope;
}

// ─── Elements ────────────────────────────────────────────────────────────────

const EMBEDDED = /^(?:foreignobject|iframe|frame|embed|object|handler|listener)$/i;

/** What an element is, by its namespace: one of the drawing's, or an editor's note. */
function elementOf(name: string, scope: ReadonlyMap<string, string>): string | null {
    const uri = scope.get(prefixOf(name)) ?? refuse(MALFORMED);
    const own = local(name);
    if (uri !== SVG_NS) return isEditorNamespace(uri) ? null : refuse("an element that is not SVG");
    if (ELEMENTS.has(own)) return own;
    if (/^script$/i.test(own)) refuse("a script");
    if (EMBEDDED.test(own)) refuse("an embedded document");
    return refuse(`an element a drawing does not need (${shown(own)})`);
}

/**
 * The document type the older editors write: it names a public definition, which no browser
 * fetches, and declares nothing of its own.
 */
const DOCTYPES: readonly RegExp[] = [
    /<!DOCTYPE\s+svg\s*>/y,
    /<!DOCTYPE\s+svg\s+PUBLIC\s+"-\/\/W3C\/\/DTD SVG [\w. ]+\/\/EN"\s+"https?:\/\/www\.w3\.org\/[\w./-]+"\s*>/y,
];
const DECLARATION = /<\?xml\s+version\s*=\s*["']1\.0["'][^?<>]*\?>/y;
/** A name as an SVG editor writes one: a longer alphabet is XML's, and no drawing's. */
const NAME = /[A-Za-z_][\w.:-]{0,127}/y;
const SPACES = /[ \t\r\n]*/y;

/** The deepest a drawing nests its groups. */
const MAX_DEPTH = 512;

/** Reads one SVG document, and stops at the first thing a drawing does not hold. */
class SvgReader {
    private at = 0;
    private readonly open: Open[] = [];
    private hasRoot = false;
    /** The style sheet being read, its sections put end to end: a word may run over two. */
    private sheet = "";

    constructor(private readonly text: string) {}

    read(): void {
        this.take(DECLARATION);
        while (this.at < this.text.length) {
            const next = this.text.indexOf("<", this.at);
            this.characters(this.text.slice(this.at, next < 0 ? undefined : next));
            if (next < 0) break;
            this.at = next;
            this.markup();
        }
        if (!this.hasRoot) refuse("no SVG element");
        if (this.open.length > 0) refuse(MALFORMED);
    }

    /** What a pattern matches here, read past; `null` when it does not. */
    private take(pattern: RegExp): string | null {
        pattern.lastIndex = this.at;
        const found = pattern.exec(this.text)?.[0] ?? null;
        this.at += found?.length ?? 0;
        return found;
    }

    /** What stands before the next `end`, read past. */
    private until(end: string): string {
        const stop = this.text.indexOf(end, this.at);
        if (stop < 0) refuse(MALFORMED);
        const held = this.text.slice(this.at, stop);
        this.at = stop + end.length;
        return held;
    }

    private name(): string {
        const name = this.take(NAME) ?? refuse(MALFORMED);
        return name.split(":").length > 2 || name.endsWith(":") ? refuse(MALFORMED) : name;
    }

    /** Text between two tags. */
    private characters(text: string): void {
        if (text === "") return;
        const value = decoded(text);
        const parent = this.open.at(-1);
        if (parent === undefined && /[^ \t\r\n]/.test(value)) {
            refuse(this.hasRoot ? MALFORMED : "no SVG element");
        }
        if (parent?.svg === "style") this.sheet += value;
    }

    private markup(): void {
        const starts = (head: string): boolean => this.text.startsWith(head, this.at);
        if (starts("<!--")) this.comment();
        else if (starts("<![CDATA[")) this.cdata();
        else if (starts("<?")) this.instruction();
        else if (starts("<!")) this.doctype();
        else if (starts("</")) this.close();
        else this.element();
    }

    /** A comment, closed where HTML would close it too; none in a style, which it would split. */
    private comment(): void {
        this.at += 4;
        const held = this.until("-->");
        if (/^-?>|--|-$/.test(held)) refuse(MALFORMED);
        if (this.open.at(-1)?.svg === "style") refuse("a comment that splits a style");
    }

    /** A literal section, for a style or an editor's note: nowhere else does HTML read it as XML. */
    private cdata(): void {
        this.at += 9;
        const held = this.until("]]>");
        const parent = this.open.at(-1);
        if (parent?.svg === "style" && !held.includes("<")) this.sheet += held;
        else if (parent?.svg !== null) refuse("a literal section");
        else if (/[<>]/.test(held)) refuse("a literal section");
    }

    /** An instruction: the marks Adobe puts around its metadata, and no other. */
    private instruction(): void {
        this.at += 2;
        const held = this.until("?>");
        if (/^xml-stylesheet/i.test(held)) refuse("a style sheet instruction");
        if (!/^(?:xpacket|adobe-xap-filters)\s[^<>]*$/.test(held)) {
            refuse("a processing instruction");
        }
    }

    private doctype(): void {
        const isBefore = !this.hasRoot && this.open.length === 0;
        if (!isBefore || DOCTYPES.every((type) => this.take(type) === null))
            refuse("a document type declaration");
    }

    private close(): void {
        this.at += 2;
        const name = this.name();
        this.take(SPACES);
        const closed = this.open.pop();
        if (this.until(">") !== "" || closed?.name !== name) refuse(MALFORMED);
        if (closed?.svg !== "style") return;
        judgeStyle(this.sheet);
        this.sheet = "";
    }

    /** The end of an opening tag, read past: whether the tag closes its element too. */
    private endOfTag(): boolean {
        const isEmpty = this.text[this.at] === "/";
        if (isEmpty) this.at += 1;
        if (this.text[this.at] !== ">") refuse(MALFORMED);
        this.at += 1;
        return isEmpty;
    }

    /** Takes an element that stands in no other: the one `svg` of the file. */
    private root(name: string): void {
        if (this.hasRoot) refuse(MALFORMED);
        if (local(name) !== "svg") refuse("no SVG element");
        this.hasRoot = true;
    }

    private element(): void {
        this.at += 1;
        const name = this.name();
        const parent = this.open.at(-1);
        const attributes = this.attributes();
        const isEmpty = this.endOfTag();
        const scope = scopeOf(attributes, parent?.scope ?? KNOWN_PREFIXES);
        if (parent === undefined) this.root(name);
        const element = { name, svg: elementOf(name, scope), scope };
        if (TEXT_ONLY.has(parent?.svg ?? "")) refuse("an element inside a text");
        for (const attribute of attributes) judgeAttribute(attribute, element);
        if (!isEmpty && this.open.push(element) > MAX_DEPTH) refuse("elements nested too deep");
    }

    /** A value between its quotes, as written. */
    private quoted(): string {
        const quote = this.text[this.at++] ?? "";
        if (quote !== '"' && quote !== "'") refuse(MALFORMED);
        return this.until(quote);
    }

    private attributes(): Attribute[] {
        const found: Attribute[] = [];
        const names = new Set<string>();
        for (;;) {
            const space = this.take(SPACES);
            if (/[/>]/.test(this.text[this.at] ?? ">")) return found;
            if (space === "") refuse(MALFORMED);
            const name = this.name();
            this.take(SPACES);
            if (this.text[this.at++] !== "=") refuse(MALFORMED);
            this.take(SPACES);
            const value = this.quoted();
            if (value.includes("<") || names.has(name)) refuse(MALFORMED);
            names.add(name);
            found.push({ name, value: decoded(value) });
        }
    }
}

/** The prefixes a fragment may use without declaring them, as its author means them. */
const KNOWN_PREFIXES: ReadonlyMap<string, string> = new Map([...FIXED_PREFIXES, ["svg", SVG_NS]]);

/**
 * Tells what an SVG file holds that a drawing does not.
 *
 * @param text - The file, decoded.
 * @returns The first thing met that is not part of a drawing — a script, an event handler, an
 *   embedded document, a link outside the file, an element or an attribute the list of a drawing
 *   does not hold, a text that is not well-formed XML… — or `null` for a drawing. A link is a
 *   fragment of the file or an inline raster image; the notes an editor leaves in a namespace of
 *   its own are accepted. `"no SVG element"` for a file that is not an SVG at all.
 * @example
 * activeSvg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h8v8z"/></svg>'); // null
 * activeSvg('<svg onload="alert(1)"/>'); // "an event handler"
 * activeSvg('<svg><a href="https://example.org"><path/></a></svg>'); // "a link outside the file"
 */
function activeSvg(text: string): string | null {
    try {
        new SvgReader(text).read();
        return null;
    } catch (err) {
        if (err instanceof Refused) return err.message;
        throw err;
    }
}

/**
 * A character no XML document may hold: a control other than tab and line breaks, or one of the two
 * non-characters. Halves of a pair pass: the text was decoded strictly, so each has the other.
 */
const NOT_XML = /[^\t\n\r\u0020-\uFFFD]/;

/** The XML declaration, the encodings it names, and the ones that read as UTF-8 does. */
const XML_DECLARATION = /^<\?xml\s[^?]*/i;
const DECLARED_ENCODING = /encoding\s*=\s*["']?([^"'\s?]*)/gi;
const READ_AS_UTF8 = /^(?:utf-?8|us-ascii)$/i;

/** Why a decoded SVG may read otherwise in a browser, or `null`. */
function misread(text: string): string | null {
    if (NOT_XML.test(text)) return "a control character";
    const declaration = XML_DECLARATION.exec(text)?.[0] ?? "";
    const declared = Array.from(declaration.matchAll(DECLARED_ENCODING), (found) => found[1] ?? "");
    return declared.every((name) => READ_AS_UTF8.test(name))
        ? null
        : "a declared encoding other than UTF-8";
}

/**
 * Tells what an SVG file holds that a drawing does not, from its bytes: what {@link activeSvg}
 * finds, once the file is known to read in a browser as it reads here.
 *
 * @param bytes - The file, as it will be served.
 * @returns What it holds: a text that is not UTF-8 (UTF-16 and UTF-32 included), a control
 *   character, a declared encoding other than UTF-8 or US-ASCII, or what {@link activeSvg} names;
 *   `null` for a drawing.
 */
export function activeSvgFile(bytes: Uint8Array): string | null {
    let text: string;
    try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
        return "a text that is not UTF-8";
    }
    return misread(text) ?? activeSvg(text);
}
