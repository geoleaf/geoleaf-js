/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The proximity search in the filter panel: place a centre on the map, set the radius, see the
 * filter follow. It is a filter like the others — an area instead of a value.
 */
import type { IMapAdapter } from "../../../../contracts/map-adapter.contract.js";
import { setShellPaneSize } from "../../../../kernel/ui/index.js";
import { getLabel } from "../../../../utils/i18n/i18n.js";
import { createElement } from "../../../../utils/general/dom-helpers.js";
import type { FilterFieldDescriptor } from "../../types.js";
import { FilterPanelProximity } from "./proximity.js";
import { hasRecentGPS } from "./proximity-gps-mode.js";
import {
    canPickProximityWithKeyboard,
    pickProximityPointWithKeyboard,
} from "./proximity-keyboard.js";
import { ProximityState } from "./proximity-state.js";

interface ProximityControlContext {
    readonly map: IMapAdapter;
    /** The `proximity` field of the profile, whose bounds the slider follows. */
    readonly field: FilterFieldDescriptor;
    /** Applies the filter: the centre has changed. A change of radius goes through the panel. */
    apply(): void;
}

/** The control, as the lifecycle of the filter drives it. */
interface ProximityControl {
    readonly element: HTMLElement;
    /** Shows the state of the area again: it may have been changed elsewhere. */
    redraw(): void;
    /** Stops waiting for a click on the map. An area already placed stays. */
    disarm(): void;
}

const isPositive = (value: number | undefined): value is number =>
    value !== undefined && Number.isFinite(value) && value > 0;

/** The bounds of the profile, or the usual ones: 1 to 50 km, 10 at first. */
function readBounds(
    field: FilterFieldDescriptor
): Record<"min" | "max" | "step" | "start", number> {
    const min = isPositive(field.radiusMin) ? field.radiusMin : 1;
    const max = isPositive(field.radiusMax) ? field.radiusMax : 50;
    const start = isPositive(field.radiusDefault) ? field.radiusDefault : 10;
    return {
        min,
        max,
        step: isPositive(field.radiusStep) ? field.radiusStep : 1,
        start: Math.max(min, Math.min(start, max)),
    };
}

const SLIDER_ID = "gl-filter-proximity-radius";

/** The radius: its name, a slider and its value. The panel hears it move, and applies the filter. */
function createRadius(field: FilterFieldDescriptor): { row: HTMLElement; write(): void } {
    const bounds = readBounds(field);
    const slider = document.createElement("input");
    slider.type = "range";
    slider.className = "gl-filter-panel__range";
    slider.min = String(bounds.min);
    slider.max = String(bounds.max);
    slider.step = String(bounds.step);
    slider.id = SLIDER_ID;
    const name = document.createElement("label");
    name.className = "gl-filter-panel__range-bound";
    name.htmlFor = SLIDER_ID;
    name.textContent = getLabel("aria.proximity.slider");
    const value = createElement("output", { className: "gl-filter-panel__range-value" });
    // An `output` is a live region: the slider already says its value, which was heard twice.
    value.setAttribute("aria-live", "off");
    const say = (): void => {
        value.textContent = getLabel("format.proximity.radius", slider.value);
        slider.setAttribute("aria-valuetext", value.textContent);
    };
    slider.addEventListener("input", () => {
        FilterPanelProximity.setProximityRadius(Number.parseFloat(slider.value));
        say();
    });
    const row = createElement("div", { className: "gl-filter-panel__range-row" });
    row.append(name, slider, value);
    return {
        row,
        write() {
            slider.value = String(ProximityState.pendingRadius ?? bounds.start);
            say();
        },
    };
}

function button(label: string, run: () => void): HTMLElement {
    const element = createElement("button", {
        type: "button",
        className: "gl-filter-panel__button",
        textContent: label,
    });
    element.addEventListener("click", run);
    return element;
}

/** Builds the control. */
export function createProximityControl({
    map,
    field,
    apply,
}: ProximityControlContext): ProximityControl {
    const radius = createRadius(field);
    const say = createElement("p", {
        className: "gl-filter-panel__hint",
        attributes: { role: "status", "aria-live": "polite" },
    });
    const actions = createElement("div", { className: "gl-filter-panel__buttons" });
    const element = createElement("div", { className: "gl-filter-panel__proximity-control" });
    element.append(say, actions, radius.row);
    let drawnAs = "";

    const arm = (from?: "map"): void => {
        if (ProximityState.mode) FilterPanelProximity.resetProximity();
        FilterPanelProximity.setProximityRadius(
            Number.parseFloat(radius.row.querySelector("input")?.value ?? "")
        );
        FilterPanelProximity.toggleProximityToolbar(map, readBounds(field).start, {
            ...(from && { from }),
            onPointPlaced: () => {
                apply();
                redraw();
            },
        });
        redraw();
    };
    const clear = (): void => {
        FilterPanelProximity.resetProximity();
        apply();
        redraw();
    };

    /** What can be done now, by state of the area. */
    const buttonsOf = (state: string): HTMLElement[] => {
        if (state === "placed") return [button(getLabel("common.clear"), clear)];
        if (state === "armed") {
            const pick = (): void => void pickProximityPointWithKeyboard();
            return [
                ...(canPickProximityWithKeyboard()
                    ? [button(getLabel("ui.proximity.keyboard"), pick)]
                    : []),
                button(getLabel("common.cancel"), clear),
            ];
        }
        return [
            button(getLabel("ui.proximity.place"), () => arm("map")),
            ...(hasRecentGPS() ? [button(getLabel("ui.proximity.around_me"), () => arm())] : []),
        ];
    };

    function redraw(): void {
        const state = ProximityState.circle ? "placed" : ProximityState.mode ? "armed" : "idle";
        radius.write();
        const key = `${state}:${String(hasRecentGPS())}`;
        if (key === drawnAs) return;
        drawnAs = key;
        // On a phone, the sheet then keeps this control alone: the map is what there is to touch.
        element.classList.toggle("gl-is-over-map", state === "armed");
        if (state === "armed") setShellPaneSize("half");
        const isFocusInside = actions.contains(document.activeElement);
        say.textContent =
            state === "placed"
                ? getLabel("ui.proximity.point_placed")
                : state === "armed"
                  ? getLabel("ui.proximity.instruction_initial")
                  : "";
        actions.replaceChildren(...buttonsOf(state));
        // The button just pressed is gone: the next one takes over, not the top of the page.
        if (isFocusInside) actions.querySelector("button")?.focus();
    }

    ProximityState.onMoved = apply;
    redraw();
    return {
        element,
        redraw,
        disarm() {
            if (!ProximityState.mode || ProximityState.circle) return;
            FilterPanelProximity.resetProximity();
            redraw();
        },
    };
}
