/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The tools of the map — measure, draw, reach — and the rule that only one runs at a time.
 *
 * A tool says what its options are; the interface draws them, in the left pane or in the sheet of
 * a phone, and the tool never learns which. The pane shows one thing: a panel opened there stops
 * the tool, and the tool takes the place of the panel.
 */
import { Log } from "../../utils/log/index.js";

/** One option of a running tool, drawn in its pane from top to bottom. */
export type ToolOption =
    | {
          /** Name of the button. */
          readonly label: string;
          /** An icon of the menu's list. Without one, the name alone. */
          readonly icon?: string;
          /** A drawing of the tool's own, instead of `icon`: path data on 24 × 24, stroked. */
          readonly iconPath?: string;
          /** The full name, when `label` is an abbreviation: read out, and shown on hover. */
          readonly description?: string;
          /** Whether this choice is the current one. Absent: a plain gesture. */
          readonly isPressed?: boolean;
          /** Offered, but of no use now: nothing to undo, no layer to draw on. */
          readonly isDisabled?: boolean;
          /**
           * Runs the choice. `isFromKeyboard` is `true` when no pointer pressed it: the tool may
           * then offer the pointer of the keyboard instead of waiting for clicks on the map.
           */
          run(isFromKeyboard: boolean): void;
      }
    | {
          /** The title of the options that follow it. */
          readonly heading: string;
      }
    | {
          /** A result or an instruction, never a button. */
          readonly text: string;
      }
    | {
          /** A content of the tool's own: a slider, a list, a table. */
          readonly element: HTMLElement;
      };

/** Where a running tool shows its options. */
export interface ToolOptionsZone {
    /** Replaces what is shown. Call it again whenever a value or a choice changes. */
    show(options: readonly ToolOption[]): void;
}

/**
 * A tool of the map.
 *
 * @example
 * ```ts
 * GeoLeaf?.UI?.registerMapTool?.({
 *     id: "my-plugin.tool",
 *     start: (zone) => zone.show([{ text: "Click the map" }]),
 *     stop: () => console.info("stopped"),
 * });
 * ```
 */
export interface MapTool {
    /** Identifier of the menu function that starts it (`measure.tool`). */
    readonly id: string;
    /** i18n key of its title, for a tool no function of the menu starts. */
    readonly labelKey?: string;
    /** Starts the tool. The zone is its own until `stop()`. */
    start(zone: ToolOptionsZone): void;
    /** Stops it cleanly: listeners, cursor, unfinished sketch. */
    stop(): void;
    /** `true` while stopping would lose something typed or drawn: the user is asked first. */
    hasUnsavedInput?(): boolean;
}

/** The interface that serves the tools. */
interface ToolHost {
    readonly zone: ToolOptionsZone;
    /** Asks whether to lose the unsaved input, and runs `leave` if so. */
    askToLeave(leave: () => void): void;
    /** A tool is about to start, or has stopped (`null`): its pane opens, or closes. */
    onRun(tool: MapTool | null): void;
    /** A tool has been declared: a function may have become of use. */
    onDeclare(): void;
}

const _tools = new Map<string, MapTool>();
let _host: ToolHost | null = null;
let _running: MapTool | null = null;

/** Runs a step of a tool: a plugin's failure must not take the interface with it. */
function _attempt(tool: MapTool, step: () => void): boolean {
    try {
        step();
        return true;
    } catch (e) {
        Log.error(`[GeoLeaf.UI] The tool "${tool.id}" failed:`, e);
        return false;
    }
}

/** Stops the running tool, then does what it gives way to: the pane changes content only once. */
function _stopRunning(next?: () => void): void {
    const tool = _running;
    _running = null;
    if (tool) {
        _attempt(tool, () => tool.stop());
        // A tool may start another one as it stops: the zone is then the other's.
        if (!_running) _host?.zone.show([]);
    }
    next?.();
    if (tool && !_running) _host?.onRun(null);
}

function _start(tool: MapTool): void {
    const host = _host;
    if (!host) return;
    _running = tool;
    host.onRun(tool);
    if (!_attempt(tool, () => tool.start(host.zone))) _stopRunning();
}

/**
 * Declares a tool. Declared again under the same identifier, it replaces the previous one.
 *
 * @param tool - The tool, under the identifier of its menu function.
 * @example
 * ```js
 * GeoLeaf?.UI?.registerMapTool?.({ id: "my-plugin.tool", start() {}, stop() {} });
 * ```
 */
export function registerMapTool(tool: MapTool): void {
    if (!tool?.id) return;
    _tools.set(tool.id, tool);
    _host?.onDeclare();
}

/** Whether a tool is declared under this identifier. */
export function isMapTool(id: string): boolean {
    return _tools.has(id);
}

/** Stops the running tool, then goes on. An unsaved input is lost only if the user agrees. */
export function leaveMapTool(next: () => void): void {
    const go = (): void => _stopRunning(next);
    let isUnsaved = false;
    const tool = _running;
    if (tool) _attempt(tool, () => (isUnsaved = tool.hasUnsavedInput?.() === true));
    if (isUnsaved && _host) _host.askToLeave(go);
    else go();
}

/**
 * Starts a tool. The one that runs is stopped first; if it holds an unsaved input, the user is
 * asked, and keeping it cancels the start.
 *
 * @param id - Identifier of the tool.
 * @returns `true` when the tool runs or the user is being asked, `false` when no tool has this
 *   identifier or the interface serves none.
 * @example
 * ```js
 * GeoLeaf?.UI?.openMapTool?.("measure.tool");
 * ```
 */
export function openMapTool(id: string): boolean {
    const tool = _tools.get(id);
    if (!tool || !_host) return false;
    if (_running !== tool) leaveMapTool(() => _start(tool));
    return true;
}

/**
 * Stops the running tool. A tool that ends by itself calls it with its own identifier.
 *
 * @param id - Stops only this tool. Absent: whichever runs.
 * @example
 * ```js
 * GeoLeaf?.UI?.closeMapTool?.();
 * ```
 */
export function closeMapTool(id?: string): void {
    if (_running && (id === undefined || _running.id === id)) leaveMapTool(() => undefined);
}

/**
 * The running tool.
 *
 * @returns Its identifier, or `null` when none runs.
 * @example
 * ```js
 * GeoLeaf?.UI?.getOpenMapTool?.(); // "measure.tool", or null
 * ```
 */
export function getOpenMapTool(): string | null {
    return _running?.id ?? null;
}

/** Gives the tools an interface, or takes it away: the running tool then stops, without asking. */
export function setToolHost(host: ToolHost | null): void {
    _stopRunning();
    _host = host;
}
