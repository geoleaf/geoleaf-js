/*!
 * @geoleaf-plugins/editor — The menu's tools, run from the keyboard
 * © 2026 Mattieu Pottier — MIT License
 *
 * A tool button activated from the keyboard has no pointer behind it to trace, tap or drag.
 * The tool then runs through the core's pointer (`map-access`) instead:
 *
 * - a creation tool draws one shape (`drawing/keyboard-draw.ts`);
 * - the select tool opens the entity whose information is shown — a keyboard user reaches an
 *   entity through its information panel, never by clicking it on the map — and lists its
 *   vertices to move (`selection/keyboard-move.ts`).
 *
 * Without the capability, or with no entity shown, the tool is armed as for a pointer.
 * https://geoleaf.dev
 */
import {
    getGeoLeaf,
    getMapAccess,
    MAP_ACCESS_CAPABILITY,
    warnCapabilityMissing,
} from "@geoleaf/host-runtime";
import { adapterCallbacks } from "./events.js";
import { drawWithKeyboard, drawsWithKeyboard, stopKeyboardDraw } from "./drawing/keyboard-draw.js";
import type { TerraDrawAdapterInstance } from "./drawing/terra-draw-adapter.js";
import { closeGeometryPanel, openGeometryPanel } from "./selection/keyboard-move.js";
import { _getLabel, _notify } from "./internal.js";
import type { EditorTool } from "./types.js";

/** What a keyboard run needs from the entry point. */
interface KeyboardToolDeps {
    /** Opens a host entity for editing, the select tool armed. */
    editExisting(layerId: string, featureId: string): Promise<boolean>;
    /** Gives a creation tool back once its shape is drawn or dropped. */
    giveBack(): void;
    /** Ends the selection: the select tool disarmed, the edit committed. */
    leaveSelect(): void;
}

/**
 * The entity the core's information panel shows, if any.
 *
 * `null` as well for an entity shown without an identity: the panel can open on a feature that
 * carries no id, and `String(undefined)` would ask the editor for the entity "undefined".
 */
function _shownFeature(): { layerId: string; featureId: string } | null {
    const info = getGeoLeaf()?.FeatureInfo as
        | { getOpenFeature?: () => { layerId: string; featureId: string | number } | null }
        | undefined;
    const shown = info?.getOpenFeature?.();
    const id: unknown = shown?.featureId;
    if (!shown || id === undefined || id === null || id === "") return null;
    return { layerId: shown.layerId, featureId: String(id) };
}

/** Ends whatever keyboard run is under way. Idempotent. */
export function stopKeyboardTools(): void {
    stopKeyboardDraw();
    closeGeometryPanel();
}

/**
 * Runs `tool` from the keyboard.
 *
 * @param adapter - The drawing engine, started.
 * @param tool - The tool just armed.
 * @param opener - Its button, for the focus to come back to.
 * @param deps - What the run asks of the entry point.
 * @returns `false` when the tool is to be armed as for a pointer instead.
 */
export function runKeyboardTool(
    adapter: TerraDrawAdapterInstance,
    tool: EditorTool,
    opener: HTMLElement,
    deps: KeyboardToolDeps
): boolean {
    const isSelect = tool === "select";
    if (!isSelect && !drawsWithKeyboard(tool)) return false;
    const access = getMapAccess();
    if (!access) {
        warnCapabilityMissing("editor", MAP_ACCESS_CAPABILITY);
        return false;
    }
    if (!isSelect) {
        // No pointer mode armed underneath: a click would trace a second shape.
        adapter.setMode(null);
        drawWithKeyboard(access, adapter, adapterCallbacks, tool, deps.giveBack, opener);
        return true;
    }
    const shown = _shownFeature();
    if (!shown) {
        _notify("info", _getLabel("editor.keyboard.noOpenFeature"));
        return false;
    }
    void deps.editExisting(shown.layerId, shown.featureId).then((opened) => {
        if (!opened) {
            _notify("error", _getLabel("editor.placement.editUnavailable"));
            return;
        }
        openGeometryPanel({
            access,
            adapter,
            callbacks: adapterCallbacks,
            onDone: deps.leaveSelect,
            returnFocusTo: opener,
        });
    });
    return true;
}
