/*!
 * @geoleaf-plugins/elevation-profile — Profiles kept by an offline preparation
 *
 * Once the core has prepared a profile for offline use, the circuits of the layers it stored get
 * their altitudes kept too — those whose card carries the button that shows them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import {
    fetchWithTimeout,
    getGeoLeaf,
    getUINotifications,
    isUnknownArray,
    isUnknownRecord,
    linePartsOf,
    Log,
    readProfilesBasePath,
    resolveProfileDataPath,
    sewLine,
    type LineFeature,
    type LinePosition,
} from "@geoleaf/host-runtime";
import { getPluginConfig } from "./config.js";
import { createTileReader } from "./dem-tiles.js";
import { phrase } from "./figure-text.js";
import { forgetKept, MAX_KEPT } from "./kept-elevations.js";
import { PANEL_DICTIONARIES } from "./lang/dictionaries.js";
import { keepProfile } from "./line-profile.js";
import { OPEN_ACTION } from "./open-action.js";

/** Most elevation tiles one preparation reads. At some 100 KB each, 40 MB at worst. */
const MAX_TILES = 400;
/** Lines the host may fail to answer for, one after the other, before it is left alone. */
const MAX_FAILURES = 3;
/** Time a layer's file is given, in milliseconds: it has just been downloaded. */
const FILE_TIMEOUT_MS = 30_000;

/** The slice of `geoleaf:cache:completed` read here. */
export interface PreparationDetail {
    readonly profileId?: string;
    /** Addresses stored, as the core asked for them. */
    readonly cached?: readonly string[];
    /** Layers whose features came from a server, with how many. */
    readonly pulledLayers?: readonly { readonly layerId: string; readonly written?: number }[];
}

/** The slice of a layer read here, once the core has loaded its declaration. */
interface LayerSlice {
    readonly id?: string;
    readonly url?: string;
    readonly dataFile?: string;
    readonly _layerDirectory?: string;
    readonly attributes?: {
        readonly fields?: readonly { readonly options?: { readonly actionId?: unknown } }[];
    };
}

/** What a preparation found to keep: the lines, and how many it could not even read. */
interface Found {
    readonly lines: LinePosition[][];
    unread: number;
}

/** The address of a layer's file, whole, or `null` when it has none. */
function addressOf(layer: LayerSlice, profileId: string): string | null {
    const { dataFile, url, _layerDirectory } = layer;
    const address = dataFile
        ? resolveProfileDataPath(dataFile, readProfilesBasePath(), profileId, _layerDirectory)
        : url;
    return address ? absolute(address) : null;
}

/** An address as the page resolves it: what the core stored may be relative. */
function absolute(address: string): string | null {
    try {
        return new URL(address, document.baseURI).href;
    } catch {
        return null;
    }
}

/**
 * Whether an entry of a list of features can be read as one. A file may hold `null` where a
 * feature goes; its geometry is read further on, and may itself be absent.
 */
function isFeature(entry: unknown): entry is LineFeature {
    return isUnknownRecord(entry);
}

/**
 * The features of a layer: those the map holds, else those of its file — a layer is prepared
 * whether or not a theme has shown it.
 */
async function featuresOf(layerId: string, address: string | null): Promise<LineFeature[] | null> {
    const held: unknown = getGeoLeaf()?.Layers?.getFeatures?.(layerId);
    if (isUnknownArray(held) && held.length > 0) return held.filter(isFeature);
    if (!address) return null;
    try {
        const response = await fetchWithTimeout(globalThis.fetch, address, {}, FILE_TIMEOUT_MS);
        const data: unknown = await response.json();
        const features: unknown = isUnknownRecord(data) ? data["features"] : undefined;
        return response.ok && isUnknownArray(features) ? features.filter(isFeature) : null;
    } catch {
        return null;
    }
}

/** Whether the card of a layer carries the button. */
function hasButton(layer: LayerSlice): boolean {
    return layer.attributes?.fields?.some((f) => f.options?.actionId === OPEN_ACTION) ?? false;
}

/** The layers of the active profile whose card carries the button. */
function circuitLayers(): LayerSlice[] {
    const config = getGeoLeaf()?.["Config"] as
        { getActiveProfile?(): { layers?: LayerSlice[] } | null } | undefined;
    return (config?.getActiveProfile?.()?.layers ?? []).filter(hasButton);
}

/** The lines of the layers just prepared whose card carries the button. */
async function linesToKeep(detail: PreparationDetail, profileId: string): Promise<Found> {
    const found: Found = { lines: [], unread: 0 };
    const stored = new Set((detail.cached ?? []).map(absolute));
    const pulled = new Map(detail.pulledLayers?.map((p) => [p.layerId, p.written ?? 0]));

    for (const layer of circuitLayers()) {
        const id = layer.id ?? "";
        const address = addressOf(layer, profileId);
        const inFile = address !== null && stored.has(address);
        if (!inFile && !pulled.has(id)) continue;

        const features = await featuresOf(id, inFile ? address : null);
        if (!features) {
            // Pulled from a server but not on the map, or a file that cannot be read: said, since
            // these circuits will have no profile without a network.
            found.unread += pulled.get(id) ?? 1;
            Log.warn(`[elevation-profile] the features of "${id}" cannot be read: none kept.`);
            continue;
        }
        for (const feature of features) {
            const line = sewLine(linePartsOf(feature) ?? []);
            if (line?.length) found.lines.push(line);
        }
    }
    return found;
}

/** Says how many profiles are on the device. */
function report(kept: number, wanted: number): void {
    const complete = kept === wanted;
    const text = complete
        ? phrase("elevation-profile.kept.all", String(kept))
        : phrase("elevation-profile.kept.some", String(kept), String(wanted));
    const notifications = getUINotifications();
    if (complete) notifications?.success(text);
    else notifications?.warning(text);
    Log.info(`[elevation-profile] ${text}`);
}

let current = new AbortController();

/**
 * Keeps the profiles of the circuits just prepared, one line at a time, and says how many.
 *
 * A line whose data carries every altitude needs nothing kept, and is not counted.
 *
 * @param detail What the core announced at the end of its preparation.
 */
export async function keepPreparedProfiles(detail: PreparationDetail): Promise<void> {
    current.abort();
    current = new AbortController();
    const { signal } = current;
    const { profileId } = detail;
    if (!profileId || !getPluginConfig().enabled) return;

    const { lines, unread } = await linesToKeep(detail, profileId);
    const reader = createTileReader({ tileBudget: MAX_TILES });
    let kept = 0;
    let wanted = unread;
    let failures = 0;
    for (const line of lines) {
        if (signal.aborted) return;
        if (failures === MAX_FAILURES || kept === MAX_KEPT) {
            wanted++;
            continue;
        }
        const outcome = await keepProfile(line, profileId, signal, reader);
        if (outcome === "needless") continue;
        wanted++;
        if (outcome === "kept") kept++;
        failures = outcome === "network" || outcome === "timeout" ? failures + 1 : 0;
    }
    if (signal.aborted || wanted === 0) return;
    getGeoLeaf()?.I18n?.registerDict?.("elevation-profile.panel", PANEL_DICTIONARIES);
    report(kept, wanted);
}

/**
 * Forgets the profiles kept for one profile, along with a preparation under way.
 *
 * @param profileId The profile whose offline cache was cleared.
 */
export function forgetPreparedProfiles(profileId: string): Promise<void> {
    current.abort();
    return forgetKept(profileId);
}

/** Gives up a preparation under way. What it has kept so far stays. */
export function stopPreparation(): void {
    current.abort();
}
