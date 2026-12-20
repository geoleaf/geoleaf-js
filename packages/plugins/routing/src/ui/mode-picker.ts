/*!
 * @geoleaf-plugins/routing — Travel mode selector
 *
 * The radio group the panel offers when the profile names several travel modes.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { TravelProfile } from "../model.js";

/** The strings the selector renders, resolved in the interface language by the caller. */
export interface ModePickerLabels {
    /** The group's accessible name. */
    readonly group: string;
    /** The name of one mode. */
    name(mode: TravelProfile): string;
}

/** Name shared by the radios: one group per page, the panel being one. */
const GROUP = "gl-routing-mode";

/**
 * Creates the selector.
 *
 * Native radios, so that arrow keys, the checked state and the group's name need no script.
 *
 * @param labels The strings.
 * @param offered The modes, in the order shown.
 * @param selected The one checked at first.
 * @param onSelect Called with the mode just picked.
 * @returns The group, to attach once.
 */
export function createModePicker(
    labels: ModePickerLabels,
    offered: readonly TravelProfile[],
    selected: TravelProfile,
    onSelect: (mode: TravelProfile) => void
): HTMLFieldSetElement {
    const group = document.createElement("fieldset");
    group.className = "gl-routing-modes";
    const legend = document.createElement("legend");
    legend.className = "gl-routing-modes__legend";
    legend.textContent = labels.group;
    group.append(legend);

    for (const mode of offered) {
        const option = document.createElement("label");
        option.className = "gl-routing-modes__option";
        const input = document.createElement("input");
        input.type = "radio";
        input.className = "gl-routing-modes__radio";
        input.name = GROUP;
        input.value = mode;
        input.checked = mode === selected;
        input.addEventListener("change", () => onSelect(mode));
        option.append(input, labels.name(mode));
        group.append(option);
    }
    return group;
}
