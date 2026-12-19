/*!
 * @geoleaf-plugins/studio — the preview of a style on the host map
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * One style at a time is previewed on the host map: the layer's imported data, drawn by a
 * temporary layer in the style being edited, and restyled after every change of the draft. A
 * `classes` block is resolved here as the map would resolve it — classified by the core's own
 * computation — since the core's restyling takes rules, not the block. Kept apart from the
 * controller, which stays the one place that redraws.
 */

import { classify } from "../adapters/join.js";
import { framePreview, hidePreview, previewShown, showPreview } from "../adapters/preview.js";
import {
    type AssetStore,
    type DataAsset,
    effectiveClustering,
    flatStyle,
    frozenRules,
    isJsonObject,
    type JsonObject,
    type JsonValue,
    layerAssets,
    layerConfigPath,
    layerOfStylePath,
    materialize,
    moduleFilePath,
    numericValues,
    type ProfileDraft,
    readSummary,
} from "@geoleaf/profile-kit";
import type { Notice } from "../services/import.js";
import { freezeLabels } from "./style-actions.js";

/** What the preview needs from the controller. */
interface PreviewHost {
    draft(): ProfileDraft;
    readonly bytes: AssetStore;
    report(route: readonly string[], notices: readonly Notice[], failed: boolean): void;
}

/** The preview actions. */
export interface PreviewActions {
    /** Shows the style at a path on the map, or takes its preview away when it is shown. */
    toggle(path: string): Promise<void>;
    /** Follows a change of the draft: restyles the preview, or removes it when its style went. */
    sync(): void;
    /** The style file previewed, if any. */
    active(): string | null;
    /** Takes the preview away. */
    reset(): void;
}

/**
 * The route where the outcome of a style's preview is kept.
 *
 * @param path - The style file.
 * @returns The route key's parts.
 */
export function previewRoute(path: string): string[] {
    return ["preview", path];
}

/** The layer's imported GeoJSON, the file a preview draws. */
function previewAsset(draft: ProfileDraft, layerId: string): DataAsset | undefined {
    return layerAssets(draft, layerId).find((a) => a.mediaType === "application/geo+json");
}

/** A file of the draft as it will be written; an empty object when the draft has none. */
function written(draft: ProfileDraft, path: string): JsonObject {
    const file = draft.files.get(path);
    return file ? materialize(file, () => undefined) : {};
}

/** How the draft clusters a layer — its own block, over the profile's. */
function clusteringOf(draft: ProfileDraft, layerId: string): JsonObject {
    return effectiveClustering(
        written(draft, layerConfigPath(layerId)),
        written(draft, moduleFilePath("cluster"))
    );
}

/**
 * Creates the preview actions of a controller.
 *
 * @param host - The controller's side.
 * @returns The actions.
 */
export function createPreviewActions(host: PreviewHost): PreviewActions {
    let shown: { path: string; layerId: string; key: string } | null = null;
    /** The parsed data, by byte key: restyling after each keystroke must not parse it again. */
    const parsed = new Map<string, JsonValue>();
    /** Changes are restyled in order: a slow classification never lands after a later one. */
    let ticket = 0;

    const collection = async (asset: DataAsset): Promise<JsonValue | undefined> => {
        const held = parsed.get(asset.key);
        if (held !== undefined) return held;
        const blob = await host.bytes.get(asset.key);
        if (!blob) return undefined;
        const value = JSON.parse(await blob.text()) as JsonValue;
        parsed.clear();
        parsed.set(asset.key, value);
        return value;
    };

    /** Drawings happen one at a time: recreating a layer takes two steps on the map. */
    let drawing: Promise<unknown> = Promise.resolve();

    const draw = (layerId: string, data: JsonValue, style: JsonObject) => {
        const label = `Studio — ${layerId}`;
        const run = drawing.then(() =>
            showPreview(layerId, label, data, style, clusteringOf(host.draft(), layerId))
        );
        drawing = run.catch(() => undefined);
        return run;
    };

    const styleOf = async (path: string, data: JsonValue): Promise<JsonObject | null> => {
        const file = host.draft().files.get(path);
        if (!file) return null;
        const json = materialize(file, () => undefined);
        const block = json["classes"];
        if (!isJsonObject(block) || typeof block["field"] !== "string") return flatStyle(json);
        const values = numericValues(data, block["field"]);
        const result = await classify(values, String(block["method"]), Number(block["count"]));
        const rules = result ? frozenRules(block, result.breaks, freezeLabels()) : null;
        // Without the capability no class is computed, and no class rule is drawn.
        return flatStyle({ ...json, styleRules: [] }, rules ?? []);
    };

    const show = async (path: string): Promise<Notice[]> => {
        const layerId = layerOfStylePath(path);
        const asset = layerId ? previewAsset(host.draft(), layerId) : undefined;
        if (!layerId || !asset) return [{ key: "studio.preview.noData" }];
        const data = await collection(asset);
        const style = data === undefined ? null : await styleOf(path, data);
        if (data === undefined || !style) return [{ key: "studio.preview.noData" }];
        if (shown && shown.layerId !== layerId) hidePreview(shown.layerId);
        const outcome = await draw(layerId, data, style);
        if (outcome !== "shown") return [{ key: `studio.preview.${outcome}` }];
        const bbox = readSummary(asset.summary)?.bbox;
        const lifted = bbox ? framePreview(bbox) : false;
        shown = { path, layerId, key: asset.key };
        return lifted ? [{ key: "studio.preview.boundsLifted" }] : [];
    };

    return {
        async toggle(path) {
            if (shown?.path === path) {
                hidePreview(shown.layerId);
                shown = null;
                host.report(previewRoute(path), [], false);
                return;
            }
            let notices: Notice[];
            try {
                notices = await show(path);
            } catch {
                notices = [{ key: "studio.preview.failed" }];
            }
            // A notice on a preview that is shown informs; one without a preview says why.
            host.report(previewRoute(path), notices, shown?.path !== path);
        },
        sync() {
            const current = shown;
            if (!current) return;
            const asset = previewAsset(host.draft(), current.layerId);
            if (!host.draft().files.has(current.path) || asset?.key !== current.key) {
                hidePreview(current.layerId);
                shown = null;
                return;
            }
            const mine = ++ticket;
            void collection(asset)
                .then(async (data) => {
                    const style = data === undefined ? null : await styleOf(current.path, data);
                    await drawing;
                    if (data === undefined || !style || mine !== ticket) return;
                    if (shown === current && previewShown(current.layerId)) {
                        await draw(current.layerId, data, style);
                    }
                })
                .catch(() => undefined);
        },
        active: () => shown?.path ?? null,
        reset() {
            if (shown) hidePreview(shown.layerId);
            shown = null;
            parsed.clear();
        },
    };
}
