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
import { framePreview, hidePreview, restylePreview, showPreview } from "../adapters/preview.js";
import type { DataAsset } from "../domain/assets.js";
import { layerAssets } from "../domain/commands/source.js";
import type { ProfileDraft } from "../domain/draft.js";
import { readSummary } from "../domain/inspect.js";
import { type JsonObject, type JsonValue, isJsonObject } from "../domain/json.js";
import { materialize } from "../domain/materialize.js";
import { LAYERS_DIR, STYLES_DIR } from "../domain/paths.js";
import { flatStyle, frozenRules, numericValues } from "../domain/style-rules.js";
import type { Notice } from "../services/import.js";
import type { AssetStore } from "../services/persistence.js";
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

/** The layer of a style file, or `null` for any other file. */
function layerOfStyle(path: string): string | null {
    const parts = path.split("/");
    return parts.length === 4 && parts[0] === LAYERS_DIR && parts[2] === STYLES_DIR
        ? (parts[1] ?? null)
        : null;
}

/** The layer's imported GeoJSON, the file a preview draws. */
function previewAsset(draft: ProfileDraft, layerId: string): DataAsset | undefined {
    return layerAssets(draft, layerId).find((a) => a.mediaType === "application/geo+json");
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
        const layerId = layerOfStyle(path);
        const asset = layerId ? previewAsset(host.draft(), layerId) : undefined;
        if (!layerId || !asset) return [{ key: "studio.preview.noData" }];
        const data = await collection(asset);
        const style = data === undefined ? null : await styleOf(path, data);
        if (data === undefined || !style) return [{ key: "studio.preview.noData" }];
        if (shown && shown.layerId !== layerId) hidePreview(shown.layerId);
        const outcome = await showPreview(layerId, `Studio — ${layerId}`, data, style);
        if (outcome !== "shown") return [{ key: `studio.preview.${outcome}` }];
        const bbox = readSummary(asset.summary)?.bbox;
        if (bbox) framePreview(bbox);
        shown = { path, layerId, key: asset.key };
        return [];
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
            host.report(previewRoute(path), notices, notices.length > 0);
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
                .then((data) => (data === undefined ? null : styleOf(current.path, data)))
                .then((style) => {
                    if (style && mine === ticket && shown === current) {
                        restylePreview(current.layerId, style);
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
