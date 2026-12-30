/*!
 * @geoleaf-plugins/timeline — The dated layers of a profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * From the profile to the dated layers: every layer and every basemap that carries a `time` block,
 * each with what follows it. A block that does not hold is refused by name, and its layer is drawn
 * without a date.
 */

import { isUnknownRecord } from "@geoleaf/host-runtime";
import { BasemapSeries, type DatedBasemap } from "./basemap-series.js";
import { ColumnTrack } from "./column-track.js";
import { readDeclaration, type TimeDeclaration } from "./declaration.js";
import { FeatureTrack } from "./feature-track.js";
import { BasemapTrack, ImageLayerTrack } from "./image-track.js";
import { PeriodTrack } from "./period-track.js";
import type { Complain, Track } from "./track.js";

type Block = Readonly<Record<string, unknown>>;

function declared(id: string, block: unknown, complain: Complain): TimeDeclaration | null {
    const outcome = readDeclaration(block);
    if (outcome.ok) return outcome.declaration;
    complain(id, `time.${outcome.key} ${outcome.reason}`);
    return null;
}

function layerTrack(layer: Block, complain: Complain): Track | null {
    const id = String(layer["id"]);
    const declaration = declared(id, layer["time"], complain);
    if (!declaration) return null;
    const data = layer["data"];
    const isImage = isUnknownRecord(data) && isUnknownRecord(data["raster"]);
    if (declaration.kind === "layer") return new PeriodTrack(id, declaration, isImage);
    if (declaration.kind === "address") {
        if (isImage) return new ImageLayerTrack(id, declaration, complain);
        complain(id, "time.dates goes with an image layer (data.raster), not with features");
        return null;
    }
    if (isImage) {
        complain(id, `time.${declaration.kind} goes with features, not with an image layer`);
        return null;
    }
    if (declaration.kind === "features") return new FeatureTrack(id, declaration, complain);
    return new ColumnTrack(id, declaration, complain);
}

/** The key of a basemap: its own identifier, or the name it is declared under. */
function keyOf(name: string, definition: Block): string {
    return typeof definition["id"] === "string" ? definition["id"] : name;
}

function basemapTracks(all: Block, complain: Complain, onKnown: () => void): Track[] {
    const tracks: Track[] = [];
    const series: DatedBasemap[] = [];
    for (const [name, definition] of Object.entries(all)) {
        if (!isUnknownRecord(definition) || definition["time"] === undefined) continue;
        const key = keyOf(name, definition);
        const time = declared(key, definition["time"], complain);
        if (!time) continue;
        if (definition["style"] !== undefined || definition["type"] === "maplibre") {
            complain(key, "time goes with a basemap made of images, not with a vector style");
        } else if (time.kind === "layer") {
            series.push({ key, time });
        } else if (time.kind === "address") {
            const track = new BasemapTrack(key, time, complain);
            track.onKnown = onKnown;
            tracks.push(track);
        } else {
            complain(key, `time.${time.kind} goes with features, not with a basemap`);
        }
    }
    if (series.length > 0) tracks.push(new BasemapSeries(series, onKnown));
    return tracks;
}

/**
 * Builds the dated layers of a profile.
 *
 * @param profile - The active profile.
 * @param complain - Says what a block gets wrong.
 * @param onKnown - Called when a basemap's source, asked for, is known.
 * @returns The dated layers, basemaps first.
 */
export function tracksOf(profile: Block, complain: Complain, onKnown: () => void): Track[] {
    const declared: unknown = profile["layers"];
    const layers: unknown[] = Array.isArray(declared) ? declared : [];
    const all = isUnknownRecord(profile["basemaps"]) ? profile["basemaps"] : {};
    return [
        ...basemapTracks(all, complain, onKnown),
        ...layers.flatMap((layer) => {
            if (!isUnknownRecord(layer) || layer["time"] === undefined) return [];
            const track = layerTrack(layer, complain);
            return track ? [track] : [];
        }),
    ];
}
