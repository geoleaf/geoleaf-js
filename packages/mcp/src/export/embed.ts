/*!
 * @geoleaf/mcp — linking or embedding a layer, at export
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * At export, a linked GeoJSON layer may be copied into the profile: the map then reads it from the
 * profile's folder, offline included. Only a layer whose licence allows it, and whose file is at
 * most {@link EMBED_BYTES}, is copied; any other stays linked, and the README says why.
 *
 * A layer read from a GeoJSON service (a WFS, an API) stays linked: the service answers with the
 * data of the day. Only when the export is prepared for offline reading is its answer copied in, as
 * a snapshot — the field has no network to ask the service.
 */

import { nestedTooDeep } from "../data/data-table.js";
import {
    type DataAsset,
    type JsonObject,
    type ProfileDraft,
    declareSource,
    layerDataDir,
    readCollection,
    sourceKindOf,
} from "@geoleaf/profile-kit";

import { readSourceText } from "../data/source-text.js";
import { assetOf, layerConfig } from "../profile/open-profile.js";
import { FetchRefused, type FetchReply, addressOf } from "../net/guarded-fetch.js";
import type { Fetcher } from "../tool.js";

/** A layer file larger than this stays linked. */
const EMBED_BYTES = 5 * 1024 * 1024;

/** Why an embedded copy may differ from its source's bytes. */
const EMBEDDED_LEGACY_NOTE =
    "its source is not UTF-8: read as Windows-1252 and copied in UTF-8, check that accented names read right";

/** The outcome of trying to embed one layer. */
type EmbedOutcome =
    | {
          readonly kind: "embedded";
          readonly draft: ProfileDraft;
          readonly asset: DataAsset;
          readonly bytes: Uint8Array;
          /** Set when the source was not UTF-8: the copy is its text re-encoded in UTF-8. */
          readonly note?: string;
      }
    | { readonly kind: "linked"; readonly note: string };

const configOf = layerConfig;

/**
 * Whether a layer already reads a file of the profile.
 *
 * @param draft - The draft.
 * @param layer - The layer.
 * @returns `true` for a layer whose source is one of its data files.
 */
export function isEmbedded(draft: ProfileDraft, layer: string): boolean {
    const config = configOf(draft, layer);
    const file = (config["data"] as JsonObject | undefined)?.["file"];
    const isLocal = typeof file === "string" && !/^https:/i.test(file);
    const kind = sourceKindOf(config);
    return kind === "file" || (kind === "flatgeobuf" && isLocal);
}

/**
 * Copies a linked GeoJSON layer into the profile, when its licence and its size allow it.
 *
 * @param draft - The draft being exported.
 * @param layer - The layer.
 * @param canCopy - Whether its licence lets the data be copied: an open licence of the list, or
 *   one the user confirmed for this layer.
 * @param fetch - The guarded fetcher.
 * @param isOffline - Whether the export is prepared for offline reading: a service's answer is then
 *   copied in too.
 * @returns The draft with the layer embedded and the bytes to write, or why it stays linked —
 *   a source that cannot be read now included: the export goes on without its copy.
 */
export async function tryEmbed(
    draft: ProfileDraft,
    layer: string,
    canCopy: boolean,
    fetch: Fetcher,
    isOffline = false
): Promise<EmbedOutcome> {
    const config = configOf(draft, layer);
    const kind = sourceKindOf(config);
    if (kind === "dataUrl" && !isOffline)
        return { kind: "linked", note: "a GeoJSON service, read when the map opens" };
    if (kind !== "httpsFile" && kind !== "dataUrl")
        return { kind: "linked", note: "not a GeoJSON file or service" };
    if (!canCopy)
        return {
            kind: "linked",
            note: "its licence is not on the list of open licences: not copied without the user's confirmation",
        };
    // The kit names a linked GeoJSON file in `data.file`, a service in `data.dataUrl`.
    const url = (config["data"] as JsonObject | undefined)?.[
        kind === "dataUrl" ? "dataUrl" : "file"
    ];
    if (typeof url !== "string") return { kind: "linked", note: "no address" };
    let reply: FetchReply;
    try {
        reply = await fetch({ url, maxBytes: EMBED_BYTES });
    } catch (err) {
        // A source that does not answer now keeps the layer linked; the export goes on.
        if (err instanceof FetchRefused)
            return { kind: "linked", note: `not read: ${err.message}`, ...addressOf(err) };
        throw err;
    }
    if (reply.truncated) return { kind: "linked", note: "larger than 5 MB" };
    if (reply.status !== 200)
        return { kind: "linked", note: `its source answered ${reply.status}` };
    // The map reads its data as UTF-8: a source written otherwise is copied re-encoded.
    const read = readSourceText(reply.body);
    if (nestedTooDeep(new TextDecoder().decode(read.bytes)))
        return { kind: "linked", note: "nested deeper than a map's data" };
    if (readCollection(read.bytes) === null)
        return { kind: "linked", note: "not a feature collection" };
    const file = `${layer}.geojson`;
    const asset = assetOf(`${layerDataDir(layer)}/${file}`, read.bytes);
    const next = declareSource(layer, { kind: "file", file }, asset).apply(draft);
    return {
        kind: "embedded",
        draft: next,
        asset,
        bytes: read.bytes,
        ...(read.encoding === "utf-8" ? {} : { note: EMBEDDED_LEGACY_NOTE }),
    };
}
