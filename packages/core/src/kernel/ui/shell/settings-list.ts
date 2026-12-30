/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The list of the settings button: choices, switches and gestures the profile put in it.
 * Built at each opening, so every value shown is the one in force.
 */
import type { MenuFieldChoice, MenuFieldControl } from "../../../contracts/core-module.contract.ts";
import { getLabel } from "../../../utils/i18n/i18n.js";
import { domCreate } from "../../../utils/general/dom-helpers.js";
import { closeChoicePopover } from "../../../utils/controls/choice-popover.js";
import type { PlacedFunction, PlacedItem } from "../menu/resolve-menu.js";
import { functionName, shellBlock, shellButton, shellText } from "./shell-dom.js";

/**
 * An arrow on a closed list would choose the next value at once, and a language or a profile
 * reloads the page: it opens the list instead, where nothing is chosen before Enter.
 */
function openOnArrow(select: HTMLSelectElement): void {
    select.addEventListener("keydown", (e) => {
        if (!/^(Arrow|Page|Home|End)/.test(e.key) || !("showPicker" in select)) return;
        e.preventDefault();
        select.showPicker();
    });
}

/** A choice in a native list: the only one every keyboard and screen reader already knows. */
function drawChoice(name: string, control: MenuFieldChoice): HTMLElement {
    const row = domCreate("label", "gl-shell__setting");
    const select = document.createElement("select");
    select.className = "gl-shell__select";
    const current = control.getValue();
    for (const { value, label, lang } of control.getOptions()) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        option.selected = value === current;
        if (lang) option.lang = lang;
        select.append(option);
    }
    select.addEventListener("change", () => control.onChange(select.value));
    openOnArrow(select);
    row.append(shellText(name), select);
    return row;
}

function drawSwitch(
    name: string,
    control: Extract<MenuFieldControl, { type: "switch" }>
): HTMLElement {
    const row = shellBlock("gl-shell__setting");
    const text = shellText(name);
    const button = domCreate("button", "gl-shell__switch");
    button.type = "button";
    button.setAttribute("role", "switch");
    button.setAttribute("aria-label", name);
    const sync = (): void => button.setAttribute("aria-checked", String(control.isOn()));
    button.addEventListener("click", () => {
        control.onToggle();
        sync();
    });
    sync();
    row.append(text, button);
    return row;
}

function drawFunction(fn: PlacedFunction, run: RunFunction): HTMLElement {
    const name = functionName(fn);
    const { control } = fn;
    if (control?.type === "choice" || control?.type === "switch") {
        const row =
            control.type === "choice" ? drawChoice(name, control) : drawSwitch(name, control);
        row.dataset.glFunction = fn.id;
        return row;
    }
    return shellButton({
        label: name,
        look: "row",
        fnId: fn.id,
        ...(fn.icon !== undefined && { icon: fn.icon }),
        ...(fn.iconMarkup !== undefined && { iconMarkup: fn.iconMarkup }),
        onClick: (button) => {
            closeChoicePopover();
            if (fn.control?.type === "button") fn.control.run();
            else run(fn, button);
        },
    });
}

type RunFunction = (fn: PlacedFunction, button: HTMLElement) => void;

/** Builds the list. */
export function buildSettingsList(items: readonly PlacedItem[], run: RunFunction): HTMLElement {
    const list = shellBlock("gl-shell__list");
    list.setAttribute("aria-label", getLabel("ui.shell.settings"));
    for (const item of items) {
        list.append("separator" in item ? shellBlock("gl-shell__rule") : drawFunction(item, run));
    }
    return list;
}
