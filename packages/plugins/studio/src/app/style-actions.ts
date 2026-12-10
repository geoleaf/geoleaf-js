/*!
 * @geoleaf-plugins/studio — the style assistants, turned into commands
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the assistants of a style tab ask for. A categorized style and a `classes` block are
 * written from what the draft already holds — the inspector's summary of the layer's imported
 * data. Freezing a `classes` block into rules reads the imported bytes again, classifies the
 * values with the core's own computation, and writes the rules the map would have drawn.
 * Kept apart from the controller, which stays the one place that redraws.
 */

import { tLabel } from "@geoleaf/host-runtime";

import { classify, hasClassification } from "../adapters/join.js";
import type { DataAsset } from "../domain/assets.js";
import type { Command } from "../domain/commands/command.js";
import { layerAssets } from "../domain/commands/source.js";
import { writeClasses, writeStyleRules } from "../domain/commands/style-mode.js";
import type { ProfileDraft } from "../domain/draft.js";
import { type FieldSummary, readSummary } from "../domain/inspect.js";
import type { JsonValue } from "../domain/json.js";
import { keyState } from "../domain/materialize.js";
import { layerOfStylePath } from "../domain/paths.js";
import {
    type ClassesRequest,
    categorizedRules,
    classesBlock,
    frozenRules,
    numericValues,
} from "../domain/style-rules.js";
import type { AssetStore } from "../services/persistence.js";
import type { Notice } from "../services/import.js";
import type { StyleAssistView } from "../ui/style-assist.js";

/** What the style actions need from the controller. */
interface StyleHost {
    draft(): ProfileDraft;
    run(command: Command): void;
    readonly bytes: AssetStore;
    report(route: readonly string[], notices: readonly Notice[], failed: boolean): void;
}

/** The style actions. */
export interface StyleActions {
    /** Writes one rule per value of an attribute. */
    categorize(path: string, field: string): void;
    /** Writes a `classes` block. */
    graduate(path: string, request: ClassesRequest): void;
    /** Freezes the `classes` block into rules. */
    freeze(path: string): Promise<void>;
}

/**
 * The route where the outcome of a style's assistants is kept.
 *
 * @param path - The style file.
 * @returns The route key's parts.
 */
export function assistRoute(path: string): string[] {
    return ["style-assist", path];
}

/** The layer's imported data file that has a summary — what the assistants read. */
function inspected(draft: ProfileDraft, layerId: string): DataAsset | undefined {
    return layerAssets(draft, layerId).find((a) => readSummary(a.summary) !== null);
}

/**
 * What the assistants of a style show.
 *
 * @param draft - The current draft.
 * @param path - The file of the tab.
 * @param outcome - The last outcome of the tab's assistants, and whether one runs.
 * @returns The view, or `undefined` when the file is not a style.
 */
export function styleAssistView(
    draft: ProfileDraft,
    path: string,
    outcome: Pick<StyleAssistView, "report" | "busy">
): StyleAssistView | undefined {
    const layerId = layerOfStylePath(path);
    const file = draft.files.get(path);
    if (!layerId || !file) return undefined;
    const asset = inspected(draft, layerId);
    const summary = readSummary(asset?.summary);
    const graduated = keyState(file, "/classes").on;
    return {
        path,
        fields: summary ? summary.fields : null,
        graduated,
        classification: hasClassification(),
        ...outcome,
    };
}

/**
 * Creates the style actions of a controller.
 *
 * @param host - The controller's side.
 * @returns The actions.
 */
export function createStyleActions(host: StyleHost): StyleActions {
    const field = (path: string, name: string): FieldSummary | undefined => {
        const layerId = layerOfStylePath(path);
        const asset = layerId ? inspected(host.draft(), layerId) : undefined;
        return readSummary(asset?.summary)?.fields.find((f) => f.name === name);
    };
    return {
        categorize(path, name) {
            const summary = field(path, name);
            if (!summary) return;
            const { rules, truncated } = categorizedRules(summary);
            // The outcome first: running the command redraws, and the redraw shows it.
            const notices = truncated ? [{ key: "studio.assist.truncated", params: {} }] : [];
            host.report(assistRoute(path), notices, false);
            host.run(writeStyleRules(path, rules));
        },
        graduate(path, request) {
            // Said under the assistant, never thrown: the block needs a field and a count.
            const missing = !request.field.trim()
                ? "studio.assist.fieldMissing"
                : !Number.isFinite(request.count)
                  ? "studio.assist.countMissing"
                  : null;
            if (missing)
                return host.report(assistRoute(path), [{ key: missing, params: {} }], true);
            host.report(assistRoute(path), [], false);
            host.run(writeClasses(path, classesBlock(request)));
        },
        async freeze(path) {
            const notices = await freezeNotices(host, path);
            host.report(assistRoute(path), notices, notices.length > 0);
        },
    };
}

/** Freezes the block; the notices say why nothing was written, and are empty on success. */
async function freezeNotices(host: StyleHost, path: string): Promise<Notice[]> {
    const draft = host.draft();
    const layerId = layerOfStylePath(path);
    const file = draft.files.get(path);
    const asset = layerId ? inspected(draft, layerId) : undefined;
    if (!file || !asset) return [{ key: "studio.assist.freeze.noData", params: {} }];
    if (!hasClassification()) return [{ key: "studio.assist.freeze.noJoin", params: {} }];
    const block = keyState(file, "/classes").value;
    const request = block && typeof block === "object" && !Array.isArray(block) ? block : null;
    if (!request || typeof request.field !== "string") {
        return [{ key: "studio.assist.freeze.noBlock", params: {} }];
    }
    try {
        const blob = await host.bytes.get(asset.key);
        if (!blob) return [{ key: "studio.assist.freeze.noData", params: {} }];
        const values = numericValues(JSON.parse(await blob.text()) as JsonValue, request.field);
        const result = await classify(values, String(request.method), Number(request.count));
        const rules = result ? frozenRules(request, result.breaks, freezeLabels()) : null;
        if (!rules) return [{ key: "studio.assist.freeze.noValue", params: {} }];
        host.run(writeStyleRules(path, rules));
        return [];
    } catch {
        return [{ key: "studio.assist.freeze.failed", params: {} }];
    }
}

/**
 * The legend labels of frozen rules, in the studio's language.
 *
 * @returns The "no data" label and the bound format.
 */
export function freezeLabels(): {
    noData: string;
    format: (value: number, decimals: number) => string;
} {
    const locale = document.documentElement.lang || undefined;
    return {
        noData: tLabel("studio.assist.noData"),
        format: (value, decimals) =>
            new Intl.NumberFormat(locale, {
                minimumFractionDigits: decimals,
                maximumFractionDigits: decimals,
            }).format(value),
    };
}
