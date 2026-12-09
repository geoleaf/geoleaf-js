/*!
 * @geoleaf-plugins/studio — reading what a WMS, WMTS or WFS service offers
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A GetCapabilities document is the list the user picks from: layers, formats, tile grids. It
 * comes from a server the studio does not trust, so it is read defensively:
 * - over a size cap, it is refused before parsing;
 * - a document type or an entity declaration is refused outright — a capabilities document
 *   needs neither, and they are how an XML file expands into gigabytes;
 * - only the expected nodes are read, by local name, and at most a bounded number of layers;
 *   every string kept is plain text, shown as text.
 */

/** Characters read at most — a national WMTS catalogue weighs a few megabytes. */
export const MAX_CAPABILITIES_CHARS = 8 * 1024 * 1024;
/** Layers listed at most; beyond, the list says it was cut. */
const MAX_LAYERS = 1000;

/** A layer a service offers. */
interface ServiceLayer {
    /** The identifier the map asks for (`Name`, or `ows:Identifier` in WMTS). */
    readonly name: string;
    readonly title: string;
    /** Image formats, for a WMTS layer; a WMS lists them once for the service. */
    readonly formats: readonly string[];
    /** Tile grids, for a WMTS layer. */
    readonly matrixSets: readonly string[];
}

/** What a capabilities document says, or why it was not read. */
export type CapabilitiesRead =
    | {
          readonly ok: true;
          readonly service: "WMS" | "WMTS" | "WFS";
          readonly layers: readonly ServiceLayer[];
          /** Image formats of a WMS `GetMap`. */
          readonly formats: readonly string[];
          /** Whether the layer list was cut at its bound. */
          readonly truncated: boolean;
      }
    | { readonly ok: false; readonly reason: string };

/**
 * Reads a GetCapabilities document.
 *
 * @param text - The document, as received.
 * @returns The service, its layers and formats; or the translation key of the refusal.
 */
export function readCapabilities(text: string): CapabilitiesRead {
    if (text.length > MAX_CAPABILITIES_CHARS) return { ok: false, reason: "studio.caps.tooLarge" };
    if (/<!(?:DOCTYPE|ENTITY)/i.test(text)) return { ok: false, reason: "studio.caps.doctype" };
    const doc = new DOMParser().parseFromString(text, "application/xml");
    const root = doc.documentElement;
    if (!root || doc.getElementsByTagName("parsererror").length) {
        return { ok: false, reason: "studio.caps.badXml" };
    }
    switch (root.localName) {
        case "WMS_Capabilities":
        case "WMT_MS_Capabilities":
            return readWms(root);
        case "Capabilities":
            return readWmts(root);
        case "WFS_Capabilities":
            return readWfs(root);
        case "ServiceExceptionReport":
        case "ExceptionReport":
            return { ok: false, reason: "studio.caps.exception" };
        default:
            return { ok: false, reason: "studio.caps.unknown" };
    }
}

function readWms(root: Element): CapabilitiesRead {
    const layers: ServiceLayer[] = [];
    let truncated = false;
    for (const el of descendants(root, "Layer")) {
        const name = childText(el, "Name");
        if (!name) continue; // a grouping layer, without a name, cannot be asked for
        if (layers.length >= MAX_LAYERS) {
            truncated = true;
            break;
        }
        layers.push({ name, title: childText(el, "Title") || name, formats: [], matrixSets: [] });
    }
    const getMap = descendants(root, "GetMap")[0];
    const formats = getMap ? children(getMap, "Format").map(textOf).filter(Boolean) : [];
    return { ok: true, service: "WMS", layers, formats, truncated };
}

function readWmts(root: Element): CapabilitiesRead {
    const contents = children(root, "Contents")[0];
    if (!contents) return { ok: false, reason: "studio.caps.unknown" };
    const all = children(contents, "Layer");
    const layers = all.slice(0, MAX_LAYERS).map((el) => {
        const name = childText(el, "Identifier");
        return {
            name,
            title: childText(el, "Title") || name,
            formats: children(el, "Format").map(textOf).filter(Boolean),
            matrixSets: children(el, "TileMatrixSetLink")
                .map((link) => childText(link, "TileMatrixSet"))
                .filter(Boolean),
        };
    });
    return {
        ok: true,
        service: "WMTS",
        layers: layers.filter((l) => l.name),
        formats: [],
        truncated: all.length > MAX_LAYERS,
    };
}

function readWfs(root: Element): CapabilitiesRead {
    const all = descendants(root, "FeatureType");
    const layers = all.slice(0, MAX_LAYERS).map((el) => {
        const name = childText(el, "Name");
        return { name, title: childText(el, "Title") || name, formats: [], matrixSets: [] };
    });
    return {
        ok: true,
        service: "WFS",
        layers: layers.filter((l) => l.name),
        formats: [],
        truncated: all.length > MAX_LAYERS,
    };
}

/** Direct children by local name — namespaces differ between versions, names do not. */
function children(el: Element, localName: string): Element[] {
    return Array.from(el.children).filter((c) => c.localName === localName);
}

/** Descendants by local name — walked by hand: the `"*"` namespace wildcard is not portable. */
function descendants(el: Element, localName: string): Element[] {
    return Array.from(el.getElementsByTagName("*")).filter((c) => c.localName === localName);
}

function childText(el: Element, localName: string): string {
    const child = children(el, localName)[0];
    return child ? textOf(child) : "";
}

function textOf(el: Element): string {
    return (el.textContent ?? "").trim().slice(0, 300);
}
