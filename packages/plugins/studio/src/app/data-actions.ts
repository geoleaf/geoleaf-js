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
import { declareSource, setRealtime, useSprite } from "../domain/commands/source.js";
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
import type { BasemapAction, ReadService } from "../ui/basemap-wizard.js";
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
                case "declare": {
                    const changed = host.run(declareSource(layerId, action.decl)) !== false;
                    const key = changed ? "studio.source.declared" : "studio.source.unchanged";
                    return host.report(route, [{ key }, ...action.warnings], false);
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
                case "read": {
                    const got = await fetchCapabilities(
                        action.url,
                        action.kind === "wms" ? "WMS" : "WMTS",
                        MAX_CAPABILITIES_CHARS,
                        probeEnv()
                    );
                    if (!got.ok) return host.report(route, [got.notice], true);
                    const read = readCapabilities(got.text);
                    if (!read.ok) return host.report(route, [{ key: read.reason }], true);
                    if (read.service !== action.kind.toUpperCase()) {
                        const key = "studio.caps.otherService";
                        return host.report(
                            route,
                            [{ key, params: { service: read.service } }],
                            true
                        );
                    }
                    service = {
                        url: action.url,
                        capabilitiesUrl: got.requested,
                        kind: action.kind,
                        read,
                    };
                    const n = String(read.layers.length);
                    return host.report(route, [{ key: "studio.caps.read", params: { n } }], false);
                }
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
