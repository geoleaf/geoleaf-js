/*!
 * @geoleaf-plugins/studio — choosing from what a WMS or WMTS service says it serves
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Once a service's capabilities are read, the author picks rather than types: a layer, then the
 * image formats and, for WMTS, the tile grids of the layer picked. Shared by the basemap wizard
 * and the raster source of a layer, so that one reading of a service is offered one way. A title
 * read from a service is shown as text, never as markup.
 */

import { createEl } from "@geoleaf/host-runtime";

import type { CapabilitiesRead } from "../services/capabilities.js";

import { labelWith, textEl as text } from "./dom.js";
import { select } from "./form-parts.js";

/** A service read, kept until another is. */
export interface ReadService {
    /** The address as typed — what a WMS entry names. */
    readonly url: string;
    /** The GetCapabilities request as sent — what a WMTS entry names. */
    readonly capabilitiesUrl: string;
    readonly kind: "wms" | "wmts";
    readonly read: Extract<CapabilitiesRead, { ok: true }>;
}

/** The lists a read service offers. */
export interface Picks {
    readonly box: HTMLElement;
    readonly layer: HTMLSelectElement;
    readonly format: HTMLSelectElement;
    /** The tile grid, for WMTS only. */
    readonly matrixSet: HTMLSelectElement | null;
}

/**
 * The lists a read service offers: its layers, then the formats and grids of the one picked.
 *
 * @param prefix - The id prefix of the lists, unique in the page.
 * @param service - The service read.
 * @returns The box holding the lists, and the lists.
 */
export function servicePicks(prefix: string, service: ReadService): Picks {
    const box = createEl("div", "gl-studio-field");
    const { layers, formats, truncated } = service.read;
    const layer = select(
        `${prefix}-layer`,
        "studio.basemap.layer",
        layers.map((l) => [l.name, l.title === l.name ? l.name : `${l.title} (${l.name})`] as const)
    );
    const format = select(`${prefix}-format`, "studio.basemap.format", []);
    const matrixSet =
        service.kind === "wmts" ? select(`${prefix}-matrix`, "studio.basemap.matrixSet", []) : null;
    const fill = (): void => {
        const picked = layers.find((l) => l.name === layer.input.value);
        const own = service.kind === "wms" ? formats : (picked?.formats ?? []);
        refill(
            format.input,
            own.filter((f) => f.startsWith("image/"))
        );
        if (matrixSet) refill(matrixSet.input, picked?.matrixSets ?? [], "PM");
    };
    layer.input.addEventListener("change", fill);
    fill();
    box.append(layer.row, format.row, ...(matrixSet ? [matrixSet.row] : []));
    if (truncated) box.append(text("p", "gl-studio-help", labelWith("studio.caps.truncated")));
    return { box, layer: layer.input, format: format.input, matrixSet: matrixSet?.input ?? null };
}

function refill(input: HTMLSelectElement, values: readonly string[], prefer?: string): void {
    input.replaceChildren(
        ...values.map((value) => {
            const option = text("option", undefined, value);
            option.setAttribute("value", value);
            return option;
        })
    );
    if (prefer && values.includes(prefer)) input.value = prefer;
}
