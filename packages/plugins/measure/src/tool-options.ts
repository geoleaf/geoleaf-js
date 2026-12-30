/*!
 * @geoleaf-plugins/measure — Options of the tool
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the interface shows while measuring: the kinds of measure, the value, the units, and what
 * applies to the whole drawing. The state is here; where it is drawn is the interface's affair.
 */
import { getMapAccess, type PluginToolOption } from "@geoleaf/host-runtime";
import { _getLabel } from "./internal.js";
import { currentTable, currentValue, onRecapChange } from "./recap.js";
import { measuresWithKeyboard } from "./tools/keyboard-kinds.js";
import type { MeasureConfig, MeasureToolId, MeasureType, Units } from "./types.js";
import { nextUnit, unitButtonName, unitButtonText, type UnitButtonType } from "./unit-labels.js";

/**
 * Where the options are shown: the zone of the interface. Written here, and loosely, so that the
 * published types name no private package.
 */
interface OptionZone {
    show(options: readonly object[]): void;
}

/** What the options ask of the plugin. */
interface OptionCallbacks {
    /**
     * A kind was armed, or disarmed (`null`). `keyboardOpener` is its button when the keyboard (or
     * an assistive technology) pressed it: the measure then runs through the core's pointer
     * instead of waiting for clicks.
     */
    onToolSelect(type: MeasureToolId | null, keyboardOpener?: HTMLElement): void;
    onUnitsChange(u: Partial<Units>): void;
    onClearAll(): void;
    onExport(): void;
}

/** Name and drawing of each kind, in the order they are offered. */
const _KINDS: readonly { id: MeasureType; labelKey: string; icon?: string; iconPath?: string }[] = [
    {
        id: "distance",
        labelKey: "measure.tool.distance",
        iconPath: "M4 18 20 6M4 14v4h4M16 6h4v4",
    },
    {
        id: "gps",
        labelKey: "measure.tool.gps",
        iconPath:
            "M12 21s7-6.5 7-11.5A7 7 0 0 0 5 9.5C5 14.5 12 21 12 21zM12 7.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
    },
    { id: "rect", labelKey: "measure.tool.rect", iconPath: "M4 6h16v12H4z" },
    {
        id: "circle",
        labelKey: "measure.tool.circle",
        iconPath: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z",
    },
    { id: "polygon", labelKey: "measure.tool.polygon", iconPath: "M12 4l8 6-3 9H7l-3-9z" },
    { id: "annotation-tooltip", labelKey: "measure.tool.annotationTooltip", icon: "note" },
];

let _cfg: MeasureConfig | null = null;
let _callbacks: OptionCallbacks | null = null;
let _zone: OptionZone | null = null;
let _activeTool: MeasureToolId | null = null;
/** The kind armed runs through the core's pointer, not through clicks on the map. */
let _isKeyboardRun = false;
let _units: Units = { distance: "auto", area: "auto" };

function _unitOption(type: UnitButtonType): PluginToolOption {
    const unit = type === "dist" ? _units.distance : _units.area;
    const label = unitButtonText(type, unit);
    const name = unitButtonName(type, unit);
    return {
        label,
        // A voice command says what is read on screen: the name holds the text shown. The automatic
        // mode shows "~ m", which the word "automatic" does not carry.
        description: name.includes(label) ? name : `${name}, ${label}`,
        run: () => {
            const next: Partial<Units> =
                type === "dist"
                    ? { distance: nextUnit("dist", _units.distance) }
                    : { area: nextUnit("area", _units.area) };
            setCurrentUnits(next);
            _callbacks?.onUnitsChange(next);
        },
    };
}

/** The keyboard on a kind armed for the mouse starts its keyboard run; anything else toggles. */
function _press(id: MeasureType, isFromKeyboard: boolean): void {
    if (_activeTool === id && (_isKeyboardRun || !isFromKeyboard)) selectTool(null);
    else selectTool(id, isFromKeyboard);
}

/**
 * Measures with the kind armed, through the core's pointer. Its own button does it when the
 * keyboard presses it; a screen reader reading the page presses it with a real mouse click, which
 * nothing tells apart from a hand on the mouse. Kept in its place, of no use, with no such kind.
 */
function _typeOption(): PluginToolOption {
    return {
        label: _getLabel("measure.tool.type"),
        icon: "keyboard",
        isDisabled: !measuresWithKeyboard(_activeTool),
        run: () => {
            // The run ends with no kind armed, and this button of no use: the focus comes back to
            // the one of the kind.
            document.activeElement?.parentElement
                ?.querySelector<HTMLElement>('[aria-pressed="true"]')
                ?.focus();
            selectTool(_activeTool, true);
        },
    };
}

function _draw(): void {
    if (!_zone || !_cfg) return;
    const { enabledTools } = _cfg;
    const table = currentTable();
    const kinds = _KINDS
        .filter((kind) => enabledTools.includes(kind.id))
        .map(({ id, labelKey, ...drawing }): PluginToolOption => ({
            ...drawing,
            label: _getLabel(labelKey),
            isPressed: _activeTool === id,
            run: (isFromKeyboard) => _press(id, isFromKeyboard),
        }));
    _zone.show([
        ...kinds,
        ...(getMapAccess() ? [_typeOption()] : []),
        {
            text:
                currentValue() ||
                _getLabel(_activeTool ? "measure.hint.draw" : "measure.hint.pick"),
        },
        {
            label: _getLabel("measure.btn.clear"),
            icon: "trash",
            run: () => _callbacks?.onClearAll(),
        },
        {
            label: _getLabel("measure.btn.export"),
            icon: "export",
            run: () => _callbacks?.onExport(),
        },
        { heading: _getLabel("measure.units.title") },
        _unitOption("dist"),
        _unitOption("area"),
        ...(table ? [{ heading: _getLabel("measure.recap.title") }, { element: table }] : []),
    ]);
}

/**
 * Gives the options their configuration and what answers them. The units go back to the profile's.
 */
export function bindOptions(cfg: MeasureConfig, callbacks: OptionCallbacks): void {
    _cfg = cfg;
    _callbacks = callbacks;
    _units = { distance: cfg.defaultDistanceUnit, area: cfg.defaultAreaUnit };
    onRecapChange(_draw);
}

/** Draws the options in `zone`, until `closeOptions()`. */
export function openOptions(zone: OptionZone): void {
    _zone = zone;
    _draw();
}

/** Lets go of the zone. What is measured stays on the map. */
export function closeOptions(): void {
    _zone = null;
}

/** Forgets everything: the application is unmounted. */
export function resetOptions(): void {
    closeOptions();
    onRecapChange(null);
    _cfg = null;
    _callbacks = null;
    _activeTool = null;
    _isKeyboardRun = false;
}

/**
 * Sets the armed kind's VISUAL state only — does not notify `onToolSelect`.
 *
 * ⚠️ Use {@link selectTool} to actually arm a kind. This one is for the disarm paths that have
 * already torn the tools down themselves (`stopMeasure`, `clearAll`, the GPS completion
 * callback), where notifying would tear them down a second time — re-entrantly, in the GPS case.
 */
export function setActiveTool(type: MeasureToolId | null): void {
    _activeTool = type;
    _isKeyboardRun = false;
    _draw();
}

/**
 * Arms `type`, exactly as pressing its button does.
 *
 * @param type - The kind to arm, or `null` to arm none.
 * @param isFromKeyboard - The measure runs through the core's pointer, and the focus comes back
 *   to the button.
 */
export function selectTool(type: MeasureToolId | null, isFromKeyboard = false): void {
    setActiveTool(type);
    _isKeyboardRun = isFromKeyboard && type !== null;
    // Drawn again, the zone has put the focus back on the button: read after, never before.
    const opener = _isKeyboardRun ? document.activeElement : null;
    _callbacks?.onToolSelect(type, opener instanceof HTMLElement ? opener : undefined);
}

/** The first kind the profile offers that waits for the map, or `null`: what a start arms. */
export function firstTool(): MeasureType | null {
    const offered = _KINDS.filter((kind) => _cfg?.enabledTools.includes(kind.id));
    return offered.find((kind) => kind.id !== "gps")?.id ?? null;
}

/** Returns the currently armed kind, or null if none. */
export function getCurrentTool(): MeasureToolId | null {
    return _activeTool;
}

/** Sets the units shown. */
export function setCurrentUnits(u: Partial<Units>): void {
    _units = { ..._units, ...u };
    _draw();
}

/** Returns a copy of the currently active units. */
export function getCurrentUnits(): Units {
    return { ..._units };
}
