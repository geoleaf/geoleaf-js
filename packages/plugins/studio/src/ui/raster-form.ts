/*!
 * @geoleaf-plugins/studio — the fields of a raster source
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the source form asks when a layer becomes an image: the kind of source, its address, and
 * what that kind cannot do without — the layer and format of a WMS service, the layer, format and
 * grid of a WMTS one, both picked from what the service says it serves once read, never typed;
 * and the four sides of a georeferenced image. The other settings of the image — opacity,
 * attribution, legend, zoom range, offline — are the layer's Config tab, drawn from the settings
 * descriptor once the source is declared.
 */

import { createEl } from "@geoleaf/host-runtime";

import type { JsonObject } from "../domain/json.js";
import { type RasterKind, RASTER_KINDS, type SourceDecl } from "../domain/source.js";
import { checkUrl } from "../domain/url-policy.js";
import type { Notice } from "../services/import.js";

import { labelWith, textEl as text } from "./dom.js";
import { button, type Field, field, select, translated } from "./form-parts.js";
import { type Picks, type ReadService, servicePicks } from "./service-picks.js";

/** What the raster fields show. */
interface RasterFieldsView {
    /** The id prefix of the source form. */
    readonly id: string;
    /** The service last read for this layer, offered to pick from. */
    readonly service: ReadService | null;
    /** The layer's current `data.raster`, when it has one: its kind and address start the fields. */
    readonly current: JsonObject | null;
    readonly busy: boolean;
}

/** The raster fields, ready to place in the source form. */
interface RasterFields {
    /** The box holding every field, shown only while the raster family is chosen. */
    readonly box: HTMLElement;
    /** Reads the fields: the source to declare, or why it cannot be. */
    readonly read: () => SourceDecl | Notice;
}

/** The sides of an image's extent, in the order its fields are drawn. */
const SIDES = ["north", "south", "west", "east"] as const;

/**
 * Builds the raster fields.
 *
 * @param view - What to show.
 * @param onRead - Asks for a WMS or WMTS service's capabilities to be read.
 * @param onRefuse - Says why an address cannot be read.
 * @returns The fields.
 */
export function rasterFields(
    view: RasterFieldsView,
    onRead: (url: string, kind: "wms" | "wmts") => void,
    onRefuse: (reason: Notice) => void
): RasterFields {
    const id = `${view.id}-raster`;
    const box = createEl("div", "gl-studio-raster");
    const kind = select(
        `${id}-kind`,
        "studio.raster.kind",
        translated(RASTER_KINDS, "studio.raster.kind.")
    );
    const url = field(`${id}-url`, "studio.raster.url", "url");
    const help = createEl("p", "gl-studio-help", { id: `${id}-help` });
    url.input.setAttribute("aria-describedby", help.id);
    startFrom(view, kind.input, url.input);
    const read = button("studio.basemap.read", view.busy, () => {
        const checked = checkUrl(url.input.value, "https");
        if (!checked.ok) return onRefuse({ key: checked.reason });
        const k = kind.input.value;
        if (k === "wms" || k === "wmts") onRead(checked.url, k);
    });
    const service = view.service;
    const picks = service ? servicePicks(id, service) : null;
    const sides = SIDES.map((side) => field(`${id}-${side}`, `studio.raster.${side}`, "number"));
    const extent = createEl("fieldset", "gl-studio-fieldset");
    extent.append(text("legend", undefined, labelWith("studio.raster.extent")));
    for (const side of sides) {
        side.input.setAttribute("step", "any");
        extent.append(side.row);
    }
    const sync = (): void => {
        const k = kind.input.value;
        help.textContent = labelWith(`studio.raster.help.${k}`);
        read.hidden = k !== "wms" && k !== "wmts";
        if (picks) picks.box.hidden = service?.kind !== k;
        extent.hidden = k !== "image";
    };
    kind.input.addEventListener("change", sync);
    sync();
    box.append(kind.row, url.row, help, read, ...(picks ? [picks.box] : []), extent);
    return {
        box,
        read: () => readRaster(kind.input.value as RasterKind, url, service, picks, sides),
    };
}

/** Starts the fields from the service read, or else from the layer's current raster source. */
function startFrom(view: RasterFieldsView, kind: HTMLSelectElement, url: HTMLInputElement): void {
    if (view.service) {
        kind.value = view.service.kind;
        url.value = view.service.url;
        return;
    }
    const current = view.current;
    if (!current) return;
    if (
        typeof current["kind"] === "string" &&
        (RASTER_KINDS as readonly string[]).includes(current["kind"])
    ) {
        kind.value = current["kind"];
    }
}

function readRaster(
    kind: RasterKind,
    url: Field,
    service: ReadService | null,
    picks: Picks | null,
    sides: readonly Field[]
): SourceDecl | Notice {
    const checked = checkUrl(url.input.value, "https");
    if (!checked.ok) return { key: checked.reason };
    const raster = (block: JsonObject): SourceDecl => ({
        kind: "raster",
        raster: { kind, ...block },
    });
    // Layers read from one address are never written under another.
    const read = service?.kind === kind && service.url === checked.url ? service : null;
    switch (kind) {
        case "xyz":
            return raster({ url: checked.url });
        case "image": {
            const coordinates = cornersOf(sides);
            return coordinates
                ? raster({ url: checked.url, coordinates })
                : { key: "studio.raster.badExtent" };
        }
        case "wms":
            return read && picks?.layer.value && picks.format.value
                ? raster({
                      url: checked.url,
                      layers: picks.layer.value,
                      format: picks.format.value,
                  })
                : { key: "studio.basemap.readFirst" };
        case "wmts":
            return read && picks?.layer.value && picks.format.value && picks.matrixSet?.value
                ? raster({
                      getCapabilitiesUrl: read.capabilitiesUrl,
                      layer: picks.layer.value,
                      format: picks.format.value,
                      tileMatrixSet: picks.matrixSet.value,
                  })
                : { key: "studio.basemap.readFirst" };
    }
}

/**
 * The four corners of an image, clockwise from the top left as the map places it, from its sides
 * in degrees; `null` when a side is missing, out of range, or the sides cross.
 */
function cornersOf(sides: readonly Field[]): JsonObject[keyof JsonObject] | null {
    const [north, south, west, east] = sides.map((s) => {
        const raw = s.input.value.trim();
        return raw === "" ? Number.NaN : Number(raw);
    });
    if ([north, south, west, east].some((v) => v === undefined || !Number.isFinite(v))) return null;
    const n = north as number;
    const s = south as number;
    const w = west as number;
    const e = east as number;
    if (n > 90 || s < -90 || w < -180 || e > 180 || s >= n || w >= e) return null;
    return [
        [w, n],
        [e, n],
        [e, s],
        [w, s],
    ];
}
