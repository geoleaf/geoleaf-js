/*!
 * @geoleaf-plugins/studio — importing a QGIS style, turned into a command
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the « all styles » tab asks for when it imports a QGIS style: a dropped `.qml`, or one
 * the profile keeps with the layer. The style is converted and checked (`services/qml-import.ts`),
 * then written as a NEW style of the layer, in one step the undo takes back — an import never
 * overwrites a style the layer has, whose name it would share: it takes the next free one. The
 * tab keeps the outcome, with every loss.
 */

import type { Command } from "../domain/commands/command.js";
import { checkNewStyleId, importStyle } from "../domain/commands/style-set.js";
import type { ProfileDraft } from "../domain/draft.js";
import { LAYERS_DIR } from "../domain/paths.js";
import { OVERVIEW_TAB } from "../domain/tree.js";
import { toDroppedFile } from "../adapters/files.js";
import type { DroppedFile, Notice } from "../services/import.js";
import type { AssetStore } from "../services/persistence.js";
import { importQml, styleIdFor } from "../services/qml-import.js";
import { loadValidators } from "../services/validate.js";
import { parseXmlDocument } from "@geoleaf/host-runtime";

/** What the QGIS import needs from the controller. */
interface QmlHost {
    draft(): ProfileDraft;
    run(command: Command): boolean | void;
    readonly bytes: AssetStore;
    report(route: readonly string[], notices: readonly Notice[], failed: boolean): void;
}

/** The QGIS import of a layer's styles. */
export interface QmlActions {
    /** Imports a dropped `.qml` as a new style of the layer. */
    importFile(layerId: string, file: File): Promise<void>;
    /** Imports a `.qml` the profile keeps, by its path. */
    importCompanion(layerId: string, path: string): Promise<void>;
}

/**
 * Where the outcome of a layer's QGIS import is kept: under its « all styles » tab.
 *
 * @param layerId - The layer.
 * @returns The route.
 */
export function qmlRoute(layerId: string): string[] {
    return [LAYERS_DIR, layerId, "styles", OVERVIEW_TAB, "qml"];
}

/**
 * The `.qml` files the profile keeps under a layer's folder.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @returns Their profile-relative paths, sorted.
 */
export function layerQmlFiles(draft: ProfileDraft, layerId: string): string[] {
    const dir = `${LAYERS_DIR}/${layerId}/`;
    return [...draft.assets.keys()]
        .filter((p) => p.startsWith(dir) && p.toLowerCase().endsWith(".qml"))
        .sort();
}

/**
 * Creates the QGIS import of a controller.
 *
 * @param host - The controller's side.
 * @returns The actions.
 */
export function createQmlActions(host: QmlHost): QmlActions {
    const run = async (layerId: string, file: DroppedFile): Promise<void> => {
        const route = qmlRoute(layerId);
        try {
            const parse = (text: string): Document => parseXmlDocument(text);
            const result = await importQml(file, parse, await loadValidators());
            if (!result.ok) return host.report(route, [result.reason], true);
            const draft = host.draft();
            const id = styleIdFor(file.name, (c) => checkNewStyleId(draft, layerId, c) === null);
            if (!id) return host.report(route, [{ key: "studio.qml.noId" }], true);
            const label = file.name.replace(/\.qml$/i, "");
            host.run(importStyle(layerId, id, label, result.content));
            const lost = result.notices.length
                ? [{ key: "studio.qml.lostIntro" }, ...result.notices]
                : [{ key: "studio.qml.nothingLost" }];
            host.report(route, [{ key: "studio.qml.done", params: { id } }, ...lost], false);
        } catch {
            host.report(route, [{ key: "studio.import.failed" }], true);
        }
    };
    return {
        importFile: (layerId, file) => run(layerId, toDroppedFile(file)),
        async importCompanion(layerId, path) {
            const asset = host.draft().assets.get(path);
            if (!asset)
                return host.report(qmlRoute(layerId), [{ key: "studio.import.failed" }], true);
            await run(layerId, {
                name: path.split("/").pop() ?? path,
                size: asset.size,
                read: async () => {
                    const blob = await host.bytes.get(asset.key);
                    if (!blob) throw new Error("bytes missing");
                    return blob.arrayBuffer();
                },
            });
        },
    };
}
