/*!
 * @geoleaf-plugins/studio — importing data files and declaring sources
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the data tab and the icons tab ask for, turned into commands: an import keeps the bytes
 * first and runs the command after, so that a draft never names bytes the store does not hold.
 * Kept apart from the controller, which stays the one place that redraws.
 */

import { readProfilesBasePath, tLabel } from "@geoleaf/host-runtime";
import {
    type DataAsset,
    ICONS_DIR,
    MAX_PROFILE_BYTES,
    layerDataDir,
    totalAssetBytes,
} from "../domain/assets.js";
import type { Command } from "../domain/commands/command.js";
import { declareSource, rasterDrops, setRealtime, useSprite } from "../domain/commands/source.js";
import type { ProfileDraft } from "../domain/draft.js";
import type { SourceDecl } from "../domain/source.js";
import { fetchCapabilities, probeSource, type ProbeEnv } from "../adapters/http-probe.js";
import {
    type BasemapChoice,
    type BasemapLabels,
    basemapEntry,
    basemapId,
} from "../domain/basemap.js";
import { setValue } from "../domain/commands/override.js";
import { formatPointer } from "../domain/json-pointer.js";
import { isJsonObject } from "../domain/json.js";
import { materialize } from "../domain/materialize.js";
import { CORE_DIR } from "../domain/paths.js";
import { PRESETS } from "../providers/providers.js";
import { MAX_CAPABILITIES_CHARS, readCapabilities } from "../services/capabilities.js";
import type { BasemapAction } from "../ui/basemap-wizard.js";
import type { ReadService } from "../ui/service-picks.js";
import type { SourceAction } from "../ui/source-form.js";
import { digestHex, fileImportConverter, sanitizeSvg, toDroppedFile } from "../adapters/files.js";
import {
    importFile,
    type ImportDeps,
    type ImportResult,
    type ImportTarget,
    type Notice,
} from "../services/import.js";
import type { AssetStore } from "../services/persistence.js";
import { summarize } from "../domain/inspect.js";

/** What the data actions need from the controller. */
interface DataHost {
    /** The current draft. */
    draft(): ProfileDraft;
    /** Runs a command, saves and redraws; whether the draft changed. */
    run(command: Command): boolean | void;
    /** Where the bytes go. */
    readonly bytes: AssetStore;
    /** Shows the outcome of an import in the tab that asked for it, and announces it. */
    report(route: readonly string[], notices: readonly Notice[], failed: boolean): void;
}

/** The data actions. */
export interface DataActions {
    /** Imports a file as a layer's data — its source becomes that file. */
    importLayerFile(layerId: string, file: File): Promise<void>;
    /** Imports the icon sprite. */
    importSprite(file: File): Promise<void>;
    /** Runs what a layer's source form asks for: a test, a declaration, a realtime feed. */
    source(layerId: string, action: SourceAction): Promise<void>;
    /** Runs what the basemap wizard asks for: a preset, an entry, a service to read. */
    basemap(action: BasemapAction): Promise<void>;
    /** The service the wizard read last, if any. */
    basemapService(): ReadService | null;
    /** The service read last for a layer's raster source, until a source is declared. */
    rasterService(layerId: string): ReadService | null;
}

/** Where the wizard's outcome is kept. */
export const BASEMAP_ROUTE: readonly string[] = ["core", "basemaps", "wizard"];
const BASEMAPS_FILE = `${CORE_DIR}/basemaps.json`;

/**
 * Creates the data actions of a controller.
 *
 * @param host - The controller's side.
 * @returns The actions.
 */
export function createDataActions(host: DataHost): DataActions {
    /** Imports a file into `dir`, whose current data files the import replaces. */
    const load = async (
        route: readonly string[],
        target: ImportTarget,
        file: File,
        dir: string
    ): Promise<{ result: ImportResult; asset?: DataAsset }> => {
        const used = totalAssetBytes(host.draft().assets, (p) => p.startsWith(`${dir}/`));
        const result = await importFile(
            toDroppedFile(file),
            target,
            { remainingBytes: Math.max(0, MAX_PROFILE_BYTES - used) },
            importDeps()
        );
        if (!result.ok) {
            host.report(route, [result.reason], true);
            return { result };
        }
        const key = await digestHex(result.bytes);
        await host.bytes.put(key, new Blob([result.bytes], { type: result.mediaType }));
        const asset: DataAsset = {
            path: `${dir}/${result.fileName}`,
            key,
            size: result.bytes.byteLength,
            mediaType: result.mediaType,
            ...(result.convertedFrom ? { convertedFrom: result.convertedFrom } : {}),
            ...(result.collection ? { summary: summarize(result.collection) } : {}),
        };
        return { result, asset };
    };

    /** The services read for layers' raster sources, by layer. */
    const rasterServices = new Map<string, ReadService>();

    return {
        async importLayerFile(layerId, file) {
            const route = ["layers", layerId, "data"];
            try {
                const { result, asset } = await load(route, "layer", file, layerDataDir(layerId));
                if (!result.ok || !asset) return;
                const decl: SourceDecl =
                    result.kind === "flatgeobuf"
                        ? { kind: "flatgeobuf", file: result.fileName }
                        : { kind: "file", file: result.fileName };
                host.run(declareSource(layerId, decl, asset));
                host.report(route, [{ key: "studio.import.done" }, ...result.notices], false);
            } catch {
                host.report(route, [{ key: "studio.import.failed" }], true);
            }
        },
        async importSprite(file) {
            const route = ["icons"];
            try {
                const { result, asset } = await load(route, "icons", file, ICONS_DIR);
                if (!result.ok || !asset) return;
                // One sprite per profile: the new one replaces the old, and the map reads it.
                host.run(useSprite(asset, readProfilesBasePath()));
                host.report(route, [{ key: "studio.import.done" }, ...result.notices], false);
            } catch {
                host.report(route, [{ key: "studio.import.failed" }], true);
            }
        },
        async source(layerId, action) {
            const route = ["layers", layerId, "data", "source"];
            const realtimeRoute = ["layers", layerId, "data", "realtime"];
            switch (action.type) {
                case "refuse":
                    return host.report(
                        action.in === "realtime" ? realtimeRoute : route,
                        [action.reason],
                        true
                    );
                case "test": {
                    const outcome = await probeSource(action.decl, probeEnv());
                    return host.report(route, [outcome.notice], outcome.failed);
                }
                case "declare":
                    rasterServices.delete(layerId);
                    return declare(host, route, layerId, action.decl, action.warnings);
                case "read": {
                    const read = await readService(host, route, action.url, action.kind);
                    if (read) rasterServices.set(layerId, read);
                    return;
                }
                case "realtime": {
                    const changed = host.run(setRealtime(layerId, action.realtime)) !== false;
                    const key = !changed
                        ? "studio.realtime.unchanged"
                        : action.realtime
                          ? "studio.realtime.set"
                          : "studio.realtime.removed";
                    // Said in the realtime section, under the form that asked for it.
                    return host.report(realtimeRoute, [{ key }], false);
                }
            }
        },
        rasterService: (layerId) => rasterServices.get(layerId) ?? null,
        ...createBasemapActions(host),
    };
}

/** The basemap wizard's actions, and the service it read last. */
function createBasemapActions(host: DataHost): Pick<DataActions, "basemap" | "basemapService"> {
    let service: ReadService | null = null;
    return {
        async basemap(action) {
            const route = BASEMAP_ROUTE;
            switch (action.type) {
                case "refuse":
                    return host.report(route, [action.reason], true);
                case "preset": {
                    const preset = PRESETS.find((p) => p.id === action.id);
                    if (!preset) return;
                    const labels = { label: preset.label, attribution: preset.attribution };
                    return addBasemap(host, preset.choice, labels, [
                        {
                            key: "studio.basemap.licence",
                            params: {
                                // Translated by the dictionary when it has the preset's terms.
                                licence: tLabel(
                                    `studio.basemap.licence.${preset.id}`,
                                    preset.licence
                                ),
                            },
                        },
                    ]);
                }
                case "add":
                    return addBasemap(host, action.choice, action, action.warnings);
                case "read":
                    service = (await readService(host, route, action.url, action.kind)) ?? service;
                    return;
            }
        },
        basemapService: () => service,
    };
}

/** Adds an entry to `basemaps.json`, under a free identifier derived from its label. */
function addBasemap(
    host: DataHost,
    choice: BasemapChoice,
    labels: BasemapLabels,
    notices: readonly Notice[]
): void {
    const file = host.draft().files.get(BASEMAPS_FILE);
    const current = file ? materialize(file, () => undefined).basemaps : undefined;
    const taken = new Set(isJsonObject(current) ? Object.keys(current) : []);
    const id = basemapId(labels.label || choice.kind, taken);
    const entry = basemapEntry(id, choice, labels);
    host.run(setValue(BASEMAPS_FILE, formatPointer(["basemaps", id]), entry));
    const added: Notice = { key: "studio.basemap.added", params: { id } };
    host.report(BASEMAP_ROUTE, [added, ...notices], false);
}

/** The page the connection test runs from. */
/**
 * Reads a WMS or WMTS service's capabilities and says how it went where the form is.
 *
 * @returns The service read, or `null` when it could not be — the reason already reported.
 */
async function readService(
    host: DataHost,
    route: readonly string[],
    url: string,
    kind: "wms" | "wmts"
): Promise<ReadService | null> {
    const label = kind === "wms" ? "WMS" : "WMTS";
    const got = await fetchCapabilities(url, label, MAX_CAPABILITIES_CHARS, probeEnv());
    if (!got.ok) {
        host.report(route, [got.notice], true);
        return null;
    }
    const read = readCapabilities(got.text);
    if (!read.ok) {
        host.report(route, [{ key: read.reason }], true);
        return null;
    }
    if (read.service !== label) {
        host.report(
            route,
            [{ key: "studio.caps.otherService", params: { service: read.service } }],
            true
        );
        return null;
    }
    const n = String(read.layers.length);
    host.report(route, [{ key: "studio.caps.read", params: { n } }], false);
    return { url, capabilitiesUrl: got.requested, kind, read };
}

/**
 * Declares a layer's source and says so where the form is — with, for a raster source, what
 * turning the layer into an image took away, read before the step.
 */
function declare(
    host: DataHost,
    route: readonly string[],
    layerId: string,
    decl: SourceDecl,
    warnings: readonly Notice[]
): void {
    const drops = decl.kind === "raster" ? rasterDrops(host.draft(), layerId) : [];
    const changed = host.run(declareSource(layerId, decl)) !== false;
    const key = changed ? "studio.source.declared" : "studio.source.unchanged";
    const dropped =
        changed && drops.length
            ? [{ key: "studio.source.rasterDrops", params: { list: drops.join(", ") } }]
            : [];
    host.report(route, [{ key }, ...dropped, ...warnings], false);
}

function probeEnv(): ProbeEnv {
    return {
        fetch: (input, init) => globalThis.fetch(input, init),
        events: typeof document === "undefined" ? null : document,
    };
}

/** What the import borrows: the core's SVG sanitizer, and `file-import` when the host has it. */
function importDeps(): ImportDeps {
    const convert = fileImportConverter();
    return convert ? { convert, sanitizeSvg } : { sanitizeSvg };
}
