/*!
 * @geoleaf-plugins/studio — reading a QGIS style file
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A QGIS style (`.qml`) is XML from a third party, read into a neutral model that the conversion
 * (`qml-style.ts`) turns into a GeoLeaf style. It is read defensively, like a capabilities
 * document, with one difference: every `.qml` opens with `<!DOCTYPE qgis …>`, so a document type
 * is accepted — but only an external one, without an internal subset — and any entity
 * declaration is refused, since that is how an XML file expands into gigabytes.
 * CDATA sections are dropped before parsing: QGIS puts the Python code of its attribute forms
 * there, never a style value, and not every XML parser reads them.
 * Only the expected nodes are read, as direct children, so a symbol nested elsewhere (a label's
 * background marker, the selection colour) is never taken for the renderer's. Values stay
 * strings: their meaning — units, colours — is the conversion's business. Nothing here touches
 * the browser: the XML parser is handed in.
 */

import { isUnsafeKey } from "@geoleaf/profile-kit";

/** Characters read at most — the style files of the profiles weigh a few tens of kilobytes. */
export const MAX_QML_CHARS = 2 * 1024 * 1024;

/** An XML parser: the browser's `DOMParser`, handed in by the service. */
export type XmlParse = (text: string) => Document;

/** One layer of a symbol: its class (`SimpleFill`, `SimpleLine`…) and its properties. */
export interface QmlSymbolLayer {
    readonly cls: string;
    readonly enabled: boolean;
    readonly props: Readonly<Record<string, string>>;
    /** Whether a property of the layer is driven by an expression or a field. */
    readonly dataDefined: boolean;
}

/** A symbol: its kind (`fill`, `line`, `marker`), its opacity, its layers bottom-up. */
export interface QmlSymbol {
    readonly type: string;
    readonly alpha: number;
    readonly layers: readonly QmlSymbolLayer[];
}

/** A category of a categorized renderer. */
export interface QmlCategory {
    readonly value: string;
    /** The QGIS type of the value (`long`, `string`, `NULL`…). */
    readonly valueType: string;
    readonly label: string;
    readonly symbol: string;
    readonly render: boolean;
}

/** A range of a graduated renderer. */
interface QmlRange {
    readonly lower: number;
    readonly upper: number;
    readonly label: string;
    readonly symbol: string;
    readonly render: boolean;
}

/** The renderer: its kind, its attribute, its classes and its symbols by name. */
export interface QmlRenderer {
    readonly type: string;
    readonly attr: string | null;
    readonly categories: readonly QmlCategory[];
    readonly ranges: readonly QmlRange[];
    readonly symbols: ReadonlyMap<string, QmlSymbol>;
    readonly sourceSymbol: QmlSymbol | null;
}

/** The simple labelling of a layer, as its attributes say it. */
export interface QmlLabeling {
    /** `simple`, or another kind the conversion reports as lost. */
    readonly type: string;
    readonly text: Readonly<Record<string, string>>;
    readonly buffer: Readonly<Record<string, string>>;
    readonly placement: Readonly<Record<string, string>>;
    readonly rendering: Readonly<Record<string, string>>;
}

/** What a style file says. */
export interface QmlDocument {
    readonly renderer: QmlRenderer | null;
    /** Scale-based visibility of the layer: on, and its two denominators. */
    readonly scale: { readonly enabled: boolean; readonly min: number; readonly max: number };
    /** The layer's own opacity, which multiplies every colour's. */
    readonly opacity: number;
    readonly labelsEnabled: boolean;
    readonly labeling: QmlLabeling | null;
}

/** A read style file, or the translation key of the refusal. */
type QmlRead =
    | { readonly ok: true; readonly doc: QmlDocument }
    | { readonly ok: false; readonly reason: string };

/**
 * Reads a QGIS style file.
 *
 * @param text - The file, as received.
 * @param parse - The XML parser.
 * @returns The model of the style; or the translation key of the refusal (`studio.qml.tooLarge`,
 *   `studio.qml.entity`, `studio.qml.badXml`, `studio.qml.notQgis`).
 */
export function readQml(text: string, parse: XmlParse): QmlRead {
    if (text.length > MAX_QML_CHARS) return { ok: false, reason: "studio.qml.tooLarge" };
    if (/<!ENTITY/i.test(text) || hasInternalSubset(text)) {
        return { ok: false, reason: "studio.qml.entity" };
    }
    const stripped = withoutCdata(text);
    if (stripped === null) return { ok: false, reason: "studio.qml.badXml" };
    const doc = parse(stripped);
    const root = doc.documentElement;
    if (!root || doc.getElementsByTagName("parsererror").length) {
        return { ok: false, reason: "studio.qml.badXml" };
    }
    if (root.localName !== "qgis") return { ok: false, reason: "studio.qml.notQgis" };
    const rendererEl = child(root, "renderer-v2");
    return {
        ok: true,
        doc: {
            renderer: rendererEl ? readRenderer(rendererEl) : null,
            scale: {
                enabled: root.getAttribute("hasScaleBasedVisibilityFlag") === "1",
                min: num(root.getAttribute("minScale")),
                max: num(root.getAttribute("maxScale")),
            },
            opacity: layerOpacity(child(root, "layerOpacity")),
            labelsEnabled: root.getAttribute("labelsEnabled") === "1",
            labeling: readLabeling(child(root, "labeling")),
        },
    };
}

/** Whether the document type carries an internal subset (`<!DOCTYPE x [ … ]>`). */
function hasInternalSubset(text: string): boolean {
    const start = text.search(/<!DOCTYPE/i);
    if (start < 0) return false;
    const end = text.indexOf(">", start);
    return end < 0 || text.slice(start, end).includes("[");
}

/** The text without its CDATA sections; `null` when one is never closed. */
function withoutCdata(text: string): string | null {
    const open = "<![CDATA[";
    let out = "";
    let from = 0;
    for (let at = text.indexOf(open); at >= 0; at = text.indexOf(open, from)) {
        const close = text.indexOf("]]>", at + open.length);
        if (close < 0) return null;
        out += text.slice(from, at);
        from = close + 3;
    }
    return out + text.slice(from);
}

function readRenderer(el: Element): QmlRenderer {
    const symbols = new Map<string, QmlSymbol>();
    for (const s of children(child(el, "symbols"), "symbol")) {
        symbols.set(s.getAttribute("name") ?? "", readSymbol(s));
    }
    const source = child(child(el, "source-symbol"), "symbol");
    return {
        type: el.getAttribute("type") ?? "",
        attr: el.getAttribute("attr"),
        categories: children(child(el, "categories"), "category").map((c) => ({
            value: c.getAttribute("value") ?? "",
            valueType: c.getAttribute("type") ?? "",
            label: c.getAttribute("label") ?? "",
            symbol: c.getAttribute("symbol") ?? "",
            render: c.getAttribute("render") !== "false",
        })),
        ranges: children(child(el, "ranges"), "range").map((r) => ({
            lower: num(r.getAttribute("lower")),
            upper: num(r.getAttribute("upper")),
            label: r.getAttribute("label") ?? "",
            symbol: r.getAttribute("symbol") ?? "",
            render: r.getAttribute("render") !== "false",
        })),
        symbols,
        sourceSymbol: source ? readSymbol(source) : null,
    };
}

function readSymbol(el: Element): QmlSymbol {
    const alpha = Number(el.getAttribute("alpha") ?? "1");
    return {
        type: el.getAttribute("type") ?? "",
        alpha: Number.isFinite(alpha) ? alpha : 1,
        layers: children(el, "layer").map((l) => ({
            cls: l.getAttribute("class") ?? "",
            enabled: l.getAttribute("enabled") !== "0",
            props: readProps(l),
            dataDefined: hasActiveDefinition(child(l, "data_defined_properties")),
        })),
    };
}

/**
 * The properties of a symbol layer: `<Option name value>` under its map since QGIS 3.26,
 * `<prop k v>` before.
 */
function readProps(layer: Element): Record<string, string> {
    const props = new Map<string, string>();
    const pairs = [
        ...children(child(layer, "Option"), "Option").map((o) => pair(o, "name", "value")),
        ...children(layer, "prop").map((p) => pair(p, "k", "v")),
    ];
    for (const [key, value] of pairs) {
        if (key !== null && value !== null && !isUnsafeKey(key) && !props.has(key)) {
            props.set(key, value);
        }
    }
    // Built from entries: each key becomes an own property, never a prototype setter.
    return Object.fromEntries(props);
}

function pair(el: Element, key: string, value: string): [string | null, string | null] {
    return [el.getAttribute(key), el.getAttribute(value)];
}

/** Whether a `data_defined_properties` block turns on at least one property. */
function hasActiveDefinition(el: Element | null): boolean {
    if (!el) return false;
    for (const o of Array.from(el.getElementsByTagName("Option"))) {
        if (o.getAttribute("name") === "active" && o.getAttribute("value") === "true") return true;
    }
    for (const p of Array.from(el.getElementsByTagName("Property"))) {
        if (p.getAttribute("active") === "true") return true;
    }
    return false;
}

function readLabeling(el: Element | null): QmlLabeling | null {
    if (!el) return null;
    const settings = child(el, "settings");
    const text = child(settings, "text-style");
    return {
        type: el.getAttribute("type") ?? "",
        text: attributes(text),
        buffer: attributes(child(text, "text-buffer")),
        placement: attributes(child(settings, "placement")),
        rendering: attributes(child(settings, "rendering")),
    };
}

function attributes(el: Element | null): Record<string, string> {
    const list = el ? Array.from(el.attributes) : [];
    return Object.fromEntries(
        list.filter((a) => !isUnsafeKey(a.name)).map((a) => [a.name, a.value])
    );
}

/** The `<layerOpacity>` of the layer, between 0 and 1; 1 when absent or unreadable. */
function layerOpacity(el: Element | null): number {
    const n = Number(el?.textContent ?? "");
    return el && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
}

function child(el: Element | null, name: string): Element | null {
    return children(el, name)[0] ?? null;
}

function children(el: Element | null, name: string): Element[] {
    if (!el) return [];
    return Array.from(el.children).filter((c) => c.localName === name);
}

function num(value: string | null): number {
    const n = Number(value ?? "");
    return Number.isFinite(n) ? n : 0;
}
