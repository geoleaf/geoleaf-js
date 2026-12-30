/*!
 * @geoleaf-plugins/editor — The drawing tool
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The options of the editor: the shapes, the selection, the history and the queue.
 *
 * The state lives here whether the tool runs or not — the public API arms a shape, the history and
 * the queue move —, and the options are drawn from it each time it changes. Leaving the tool
 * disarms the shape, and gives the map its information panels back.
 */
import {
    getMapAccess,
    isToolRunning,
    registerTool,
    startTool,
    stopTool,
    type PluginToolOption,
    type PluginToolZone,
} from "@geoleaf/host-runtime";
import { getEditableLayers, getEditorConfig } from "../config.js";
import { _getLabel } from "../internal.js";
import type { EditorTool } from "../types.js";

/** The menu function of the editor, and the tool it starts. */
const TOOL = "editor.draw";

/** What the options run, given by the entry point once the map is there. */
interface DrawToolCallbacks {
    /** The tool has started. */
    onStart?: () => void;
    /**
     * A shape armed or disarmed. `keyboardOpener` is its button when no pointer pressed it, so
     * that the shape can be traced without one.
     */
    onToolSelect?: (tool: EditorTool | null, keyboardOpener?: HTMLElement) => void;
    onUndo?: () => void;
    onRedo?: () => void;
    onDelete?: () => void;
    /** Opens the detail of the writes that wait. */
    onPendingBadgeClick?: () => void;
    /** Whether a shape is being traced: leaving the tool would lose it. */
    isSketching?: () => boolean;
    /** Drops the shape the pointer is tracing, its tool still armed. `false` when there is none. */
    dropSketch?: () => boolean;
}

interface ShapeOption {
    readonly id: EditorTool;
    readonly icon: string;
    /** The gesture, shown while the shape is armed. */
    readonly hint: string;
    /** What a layer must accept for the shape to be of use. */
    readonly geometry?: string;
}

const SHAPES: readonly ShapeOption[] = [
    {
        id: "point",
        icon: "M8 9a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 13v8",
        hint: "editor.tool.point.hint",
        geometry: "Point",
    },
    {
        id: "line",
        icon: "M6 18 18 6M3 18h3v3H3zM18 3h3v3h-3z",
        hint: "editor.tool.line.hint",
        geometry: "LineString",
    },
    {
        id: "polyline",
        icon: "M4 20 8 10l6 6 6-12",
        hint: "editor.tool.shape.hint",
        geometry: "LineString",
    },
    {
        id: "polygon",
        icon: "M12 3l9 6-4 12H7L3 9z",
        hint: "editor.tool.shape.hint",
        geometry: "Polygon",
    },
    { id: "select", icon: "M5 3l14 9-8 1.5L8 21z", hint: "editor.tool.select.hint" },
];

const ICON_UNDO = "M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13";
const ICON_REDO = "M21 7v6h-6M3 17a9 9 0 0 1 15-6.7l3 2.7";

let zone: PluginToolZone | null = null;
let callbacks: DrawToolCallbacks = {};
let activeTool: EditorTool | null = null;
let history: {
    canUndo: boolean;
    canRedo: boolean;
    undoType: string | null;
    redoType: string | null;
} = { canUndo: false, canRedo: false, undoType: null, redoType: null };
let pending = 0;

const isEnabled = (id: string): boolean =>
    getEditorConfig().enabledTools?.some((tool) => tool === id) ?? true;

/**
 * Whether no layer can receive the shape. Judged only when the profile has editable layers at all:
 * with none to read — no profile yet —, every shape stays offered.
 */
function hasNoTarget({ geometry }: ShapeOption): boolean {
    return (
        geometry !== undefined &&
        getEditableLayers().length > 0 &&
        getEditableLayers(geometry).length === 0
    );
}

function selectShape(id: EditorTool, isFromKeyboard: boolean): void {
    activeTool = activeTool === id ? null : id;
    draw();
    const opener = document.activeElement;
    if (activeTool && isFromKeyboard && opener instanceof HTMLElement) {
        callbacks.onToolSelect?.(activeTool, opener);
    } else callbacks.onToolSelect?.(activeTool);
}

function shapeOption(shape: ShapeOption): PluginToolOption {
    const label = _getLabel(`editor.tool.${shape.id}.label`);
    // 🛑 A shape no layer can receive is offered, of no use, and says why: drawn anyway, it opened
    // a form without a layer, whose save was refused.
    const isDisabled = hasNoTarget(shape);
    return {
        label,
        iconPath: shape.icon,
        isPressed: activeTool === shape.id,
        isDisabled,
        ...(isDisabled && {
            description: _getLabel("editor.tool.noTarget").replace("{tool}", label),
        }),
        run: (isFromKeyboard) => selectShape(shape.id, isFromKeyboard),
    };
}

/**
 * Traces the shape armed through the core's pointer. Its own button does it when the keyboard
 * presses it; a screen reader reading the page presses it with a real mouse click, which nothing
 * tells apart from a hand on the mouse. Kept in its place, of no use, while no shape is armed.
 */
function typeOption(armed: ShapeOption | undefined): PluginToolOption {
    return {
        label: _getLabel("editor.tool.type"),
        icon: "keyboard",
        isDisabled: armed?.geometry === undefined,
        run: () => {
            // The run may end with no shape armed, and this button of no use: the focus comes back
            // to the one of the shape.
            const button = document.activeElement;
            const opener = button?.parentElement?.querySelector('[aria-pressed="true"]') ?? button;
            if (activeTool && opener instanceof HTMLElement) {
                callbacks.onToolSelect?.(activeTool, opener);
            }
        },
    };
}

/** « Undo », and what it undoes. */
function historyOption(id: "undo" | "redo"): PluginToolOption {
    const [can, type, icon] =
        id === "undo"
            ? [history.canUndo, history.undoType, ICON_UNDO]
            : [history.canRedo, history.redoType, ICON_REDO];
    return {
        label: _getLabel(`editor.tool.${id}.label`),
        iconPath: icon,
        isDisabled: !can,
        ...(can &&
            type && {
                description: _getLabel(`editor.history.${id}Of`).replace(
                    "{op}",
                    _getLabel(`editor.history.op.${type}`)
                ),
            }),
        run: () => (id === "undo" ? callbacks.onUndo?.() : callbacks.onRedo?.()),
    };
}

/** The writes that wait for the network, and what lists them. */
function queueOption(): PluginToolOption {
    return {
        label: String(pending),
        icon: "offline",
        description: _getLabel(
            pending === 1 ? "editor.sync.pending_one" : "editor.sync.pending"
        ).replace("{n}", String(pending)),
        run: () => callbacks.onPendingBadgeClick?.(),
    };
}

function draw(): void {
    if (!zone) return;
    const armed = SHAPES.find((shape) => shape.id === activeTool);
    zone.show([
        ...SHAPES.filter((shape) => isEnabled(shape.id)).map(shapeOption),
        ...(getMapAccess() ? [typeOption(armed)] : []),
        ...(["undo", "redo"] as const).filter(isEnabled).map(historyOption),
        ...(isEnabled("delete")
            ? [
                  {
                      label: _getLabel("editor.tool.delete.label"),
                      icon: "trash",
                      run: () => callbacks.onDelete?.(),
                  },
              ]
            : []),
        ...(armed ? [{ text: _getLabel(armed.hint) }] : []),
        ...(pending > 0 ? [queueOption()] : []),
    ]);
}

/** Escape drops the shape being traced first; pressed again, it leaves the tool. */
function onKeyDown(e: KeyboardEvent): void {
    if (e.key === "Escape" && !e.defaultPrevented && callbacks.dropSketch?.()) e.preventDefault();
}

/** Declares the tool to the interface. */
export function registerDrawTool(): void {
    registerTool({
        id: TOOL,
        start(shown) {
            zone = shown;
            document.addEventListener("keydown", onKeyDown, true);
            draw();
            callbacks.onStart?.();
        },
        stop() {
            zone = null;
            document.removeEventListener("keydown", onKeyDown, true);
            deactivateActiveTool();
        },
        hasUnsavedInput: () => callbacks.isSketching?.() === true,
    });
}

/** Says what the options run. */
export function bindDrawTool(next: DrawToolCallbacks): void {
    callbacks = next;
    draw();
}

/** Starts the tool, when it does not run already. */
export function startDrawTool(): void {
    startTool(TOOL);
}

/** Starts the tool, or leaves it: what its button does. */
export function toggleDrawTool(): void {
    if (isToolRunning(TOOL)) stopTool(TOOL);
    else startDrawTool();
}

/**
 * Shows the given shape as armed, or none with `null`. The STATE only: unlike
 * {@link deactivateActiveTool}, the drawing engine is neither armed nor disarmed.
 */
export function setEditorActiveTool(tool: EditorTool | null): void {
    activeTool = tool;
    draw();
}

/**
 * Disarms the shape armed, if any, and notifies `onToolSelect(null)` — which stops the drawing
 * engine's mode, so a shape still being traced goes with its vertices. Published as
 * `GeoLeaf.Editor.cancelDrawing()`.
 *
 * @returns `true` when a shape was armed and has been disarmed, `false` when none was.
 */
export function deactivateActiveTool(): boolean {
    if (activeTool === null) return false;
    activeTool = null;
    draw();
    callbacks.onToolSelect?.(null);
    return true;
}

/** Returns the shape armed, or null. */
export function getEditorActiveTool(): EditorTool | null {
    return activeTool;
}

/**
 * Says what can be undone and redone, and which operation each would act on.
 */
export function updateUndoRedoState(
    canUndo: boolean,
    canRedo: boolean,
    undoType: string | null = null,
    redoType: string | null = null
): void {
    history = { canUndo, canRedo, undoType, redoType };
    draw();
}

/** Says how many writes wait for the network. At 0, nothing is shown of them. */
export function updatePendingQueueCount(count: number): void {
    pending = count;
    draw();
}

/** Leaves the tool and forgets the state. The tool stays declared, for the next map. */
export function resetDrawTool(): void {
    stopTool(TOOL);
    callbacks = {};
    activeTool = null;
    history = { canUndo: false, canRedo: false, undoType: null, redoType: null };
    pending = 0;
}
