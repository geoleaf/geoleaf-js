/*!
 * @geoleaf/mcp — the dates an image service offers
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Reads the layers of a WMS or WMTS capabilities document, and the dates each can be asked for.
 *
 * Not an XML parser: tags are walked once, with a stack of their names. Entities, sections and
 * comments are left alone — nothing is resolved, nothing is fetched. Every text is the service's:
 * it is cleaned and cut before it is handed back.
 */

import { DATE_STEP, isMapDate } from "../data/dates.js";
import type { ToolJson } from "../tool.js";
import { MAX_ITEMS, safeText } from "./sniff.js";

/** The dates of one layer listed one by one; a longer series is cut, and its count told. */
const MAX_DATES = 100;

/** The deepest nesting followed: a service nests its layers three or four deep. */
const MAX_DEPTH = 64;

/** A tag — its slash, name and attributes — and the text that follows it. */
const TAG = /<(\/?)([A-Za-z][\w:.-]{0,63})([^<>]{0,2000})>([^<]*)/g;

interface Layer {
    name: string;
    title: string;
    /** The values of its time dimension, as written; those of the layer around it until its own. */
    time: string;
    readonly inherited: string;
}

/** An interval `from/to/step`, or `null` for anything else. */
function intervalOf(item: string): ToolJson | null {
    const [from = "", to = "", step = ""] = item.split("/");
    if (step === "") return null;
    const isRead = isMapDate(from) && isMapDate(to) && DATE_STEP.test(step);
    // A service may offer « until now » or a step the map does not read: said as it is written.
    return isRead ? { from, to, step } : { asWritten: safeText(item) };
}

/** The dates a dimension's value lists: single ones, and intervals `from/to/step`. */
function datesOf(value: string): ToolJson | null {
    const items = value
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== "");
    const [first] = items;
    if (first === undefined) return null;
    const interval = items.length === 1 ? intervalOf(first) : null;
    if (interval !== null) return interval;
    if (!items.every(isMapDate)) return { asWritten: safeText(value) };
    return items.length <= MAX_DATES
        ? items
        : { count: items.length, first, last: items.at(-1) ?? first };
}

/** What a walk through the document keeps. */
interface Walk {
    readonly layers: Layer[];
    readonly open: Layer[];
    readonly stack: string[];
    /** The name of the WMTS dimension being read. */
    dimension: string;
}

/** An element that has just opened, and the text it starts with. */
interface Opened {
    readonly tag: string;
    readonly attributes: string;
    readonly text: string;
}

/** What an element says of the layer it is written in. */
function readOfLayer(layer: Layer, { tag, attributes, text }: Opened): void {
    if (tag === "Name" || tag === "Identifier") layer.name = text;
    if (tag === "Title") layer.title = text;
    // WMS 1.3 writes the values in Dimension, WMS 1.1 in Extent.
    const isTime = /\bname\s*=\s*["']time["']/i.test(attributes);
    if ((tag === "Dimension" || tag === "Extent") && isTime) layer.time = text;
}

/** What an element says of the WMTS dimension it is written in. */
function readOfDimension(walk: Walk, layer: Layer, { tag, text }: Opened): void {
    if (tag === "Identifier") walk.dimension = text.toLowerCase();
    if (tag === "Value" && walk.dimension === "time") {
        layer.time = layer.time === layer.inherited ? text : `${layer.time},${text}`;
    }
}

/** Reads the text of an element that has just opened. */
function readElement(walk: Walk, element: Opened): void {
    const layer = walk.open.at(-1);
    const parent = walk.stack.at(-2);
    if (layer === undefined || element.text === "") return;
    if (parent === "Layer") readOfLayer(layer, element);
    else if (parent === "Dimension") readOfDimension(walk, layer, element);
}

function openElement(walk: Walk, element: Opened): void {
    const { tag } = element;
    walk.stack.push(tag);
    if (tag === "Layer") {
        const inherited = walk.open.at(-1)?.time ?? "";
        walk.open.push({ name: "", title: "", time: inherited, inherited });
    }
    if (tag === "Dimension") walk.dimension = "";
    readElement(walk, element);
}

function closeElement(walk: Walk, tag: string): void {
    walk.stack.pop();
    const layer = tag === "Layer" ? walk.open.pop() : undefined;
    // A layer without a name only groups others: it cannot be asked for.
    if (layer !== undefined && layer.name !== "") walk.layers.push(layer);
}

/**
 * The layers of a capabilities document that have dates, and how many it lists in all.
 *
 * @param text - The document.
 * @returns `layers` — name, title and dates, at most {@link MAX_ITEMS}, `dates` written as
 *   `set_timeline` takes them, or `asWritten` when the map cannot read them —, `layerCount`, and
 *   `datedCount`.
 */
export function datedLayers(text: string): { readonly [key: string]: ToolJson } {
    const walk: Walk = { layers: [], open: [], stack: [], dimension: "" };
    for (const [, slash, name = "", attributes = "", after = ""] of text.matchAll(TAG)) {
        const tag = name.slice(name.indexOf(":") + 1);
        if (slash === "/") closeElement(walk, tag);
        else if (!attributes.endsWith("/")) {
            openElement(walk, { tag, attributes, text: after.trim() });
        }
        if (walk.stack.length > MAX_DEPTH) break;
    }
    const dated = walk.layers.flatMap((layer) => {
        const dates = datesOf(layer.time);
        return dates === null
            ? []
            : [{ name: safeText(layer.name), title: safeText(layer.title), dates }];
    });
    return {
        layerCount: walk.layers.length,
        datedCount: dated.length,
        layers: dated.slice(0, MAX_ITEMS),
        ...(dated.length > MAX_ITEMS ? { truncated: true } : {}),
    };
}
