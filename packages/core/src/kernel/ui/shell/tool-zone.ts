/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The options of the running tool, from top to bottom of its pane: its choices, its value, and the
 * question asked before an unsaved input is lost.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import type { ToolOption, ToolOptionsZone } from "../map-tools.js";
import { shellBlock, shellButton, takeOver } from "./shell-dom.js";

/** The zone, and what its pane drives. */
interface ToolZone extends ToolOptionsZone {
    readonly el: HTMLElement;
    askToLeave(leave: () => void): void;
}

/** The titles and the values this zone wrote: an element of the caller's is never one. */
const _texts = new WeakSet<Element>();

/** What each button of an option runs: read at the click, since a button outlives its option. */
const _runs = new WeakMap<Element, (isFromKeyboard: boolean) => void>();

function drawOption(option: ToolOption): HTMLElement {
    if ("element" in option) return option.element;
    if ("heading" in option) {
        const heading = shellBlock("gl-shell__heading", "h3");
        heading.textContent = option.heading;
        _texts.add(heading);
        return heading;
    }
    if ("text" in option) {
        const value = shellBlock("gl-shell__value");
        value.textContent = option.text;
        _texts.add(value);
        return value;
    }
    const button = shellButton({
        label: option.label,
        look: "text",
        ...(option.icon !== undefined && { icon: option.icon }),
        ...(option.iconPath !== undefined && { path: option.iconPath }),
        // A click the keyboard made counts no press. A screen reader's may count one: in its
        // reading mode, NVDA presses with the mouse. Nothing here may be the keyboard's alone.
        onClick: (el, e) => _runs.get(el)?.(e.detail === 0),
    });
    _runs.set(button, (isFromKeyboard) => option.run(isFromKeyboard));
    button.disabled = option.isDisabled === true;
    if (option.description !== undefined) {
        button.title = option.description;
        button.setAttribute("aria-label", option.description);
    }
    if (option.isPressed !== undefined) {
        button.setAttribute("aria-pressed", String(option.isPressed));
    }
    return button;
}

/**
 * The button of the same rank takes the new option over, instead of giving its place: a value that
 * changes under the pointer must not lose the press, nor a tool the button it gives the focus back to.
 * A text does too: with nothing replaced, an element of the tool keeps its focus and its drag.
 */
function reuse(old: Element | undefined, next: HTMLElement): Element {
    if (old && _texts.has(old) && _texts.has(next) && old.className === next.className) {
        if (old.textContent !== next.textContent) old.textContent = next.textContent;
        return old;
    }
    const run = _runs.get(next);
    if (!(old instanceof HTMLButtonElement) || !_runs.has(old) || !run) return next;
    _runs.set(old, run);
    takeOver(old, next);
    return old;
}

/** The usable button closest to `rank`, before it if there is one. */
function closestButton(el: HTMLElement, rank: number): HTMLButtonElement | undefined {
    const usable = (c: Element): c is HTMLButtonElement =>
        c instanceof HTMLButtonElement && !c.disabled;
    const children = [...el.children];
    return (
        children
            .slice(0, rank + 1)
            .filter(usable)
            .at(-1) ?? children.find(usable)
    );
}

/** Builds the zone, empty and hidden. */
export function createToolZone(): ToolZone {
    const el = shellBlock("gl-shell__options");
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", getLabel("ui.shell.tool_options"));
    el.hidden = true;
    let options: readonly ToolOption[] = [];

    const draw = (children: readonly HTMLElement[]): void => {
        const current = [...el.children];
        const focused = current.findIndex((c) => c.contains(document.activeElement));
        const drawn = children.map((child, i) => reuse(current[i], child));
        if (drawn.length !== current.length || drawn.some((c, i) => c !== current[i])) {
            el.replaceChildren(...drawn);
        }
        el.hidden = drawn.length === 0;
        // The focus stays on the option of the same rank; a text or a button of no use hands it on.
        const held = drawn[focused];
        const isLost = !held?.contains(document.activeElement);
        const isOff = held instanceof HTMLButtonElement && held.disabled;
        if (focused >= 0 && (isLost || isOff)) {
            closestButton(el, focused)?.focus();
        }
    };

    const show = (next: readonly ToolOption[]): void => {
        options = next;
        draw(next.map(drawOption));
    };

    return {
        el,
        show,
        askToLeave(leave) {
            const question = shellBlock("gl-shell__value");
            question.setAttribute("role", "alert");
            question.textContent = getLabel("ui.shell.unsaved");
            const keep = shellButton({
                label: getLabel("ui.shell.unsaved_keep"),
                look: "text",
                onClick: () => show(options),
            });
            const drop = shellButton({
                label: getLabel("ui.shell.unsaved_drop"),
                look: "text",
                onClick: leave,
            });
            draw([question, keep, drop]);
            keep.focus();
        },
    };
}
