/*!
 * @geoleaf-plugins/studio — the styles of a layer, side by side
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The « all styles » tab of a layer: each style with its name and file, which one the layer draws
 * with by default, and in each theme that shows the layer, the style that theme uses — chosen in
 * a list closed to the styles that exist, so a theme can never name a style that is not there.
 * Names come from the profile: they are shown as text, never as markup.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { StyleEntry } from "../domain/commands/style-set.js";

import { actionButton, labelWith, textEl as text } from "./dom.js";
import { select } from "./form-parts.js";
import "../css/geoleaf-studio-layers.css";

/** What the tab shows. */
export interface StyleSetView {
    readonly layerId: string;
    readonly styles: readonly StyleEntry[];
    /** The default style's id, or `null` when the configuration names none it declares. */
    readonly defaultId: string | null;
    /** The themes that show the layer, and the style each names (`null`: the default). */
    readonly themes: ReadonlyArray<{ readonly theme: string; readonly style: string | null }>;
}

/** What the tab asks for. */
export interface StyleSetIntents {
    readonly setDefault: (id: string) => void;
    readonly remove: (id: string) => void;
    readonly setThemeStyle: (theme: string, id: string) => void;
}

/**
 * Renders a layer's styles and their use by the themes.
 *
 * @param panel - The panel to append to.
 * @param view - The styles and the themes.
 * @param intents - What the controls ask for.
 */
export function renderStyleSet(
    panel: HTMLElement,
    view: StyleSetView,
    intents: StyleSetIntents
): void {
    const list = createEl("ul", "gl-studio-style-list");
    for (const style of view.styles) list.append(styleItem(style, view.defaultId, intents));
    panel.append(list, text("p", "gl-studio-help", tLabel("studio.styles.removeHelp")));
    const themes = createEl("fieldset", "gl-studio-fieldset");
    themes.append(text("legend", undefined, tLabel("studio.styles.byTheme")));
    if (!view.themes.length) {
        themes.append(text("p", "gl-studio-help", tLabel("studio.styles.noTheme")));
    }
    view.themes.forEach(({ theme, style }, index) => {
        const pick = select(
            `gl-studio-theme-style-${index}`,
            "studio.styles.themeStyle",
            view.styles.map((s) => [s.id, s.label] as const)
        );
        // The label names the theme: the translated caption is a template, filled as text.
        const caption = pick.row.querySelector("label");
        if (caption) caption.textContent = labelWith("studio.styles.themeStyle", { theme });
        pick.input.value = style ?? view.defaultId ?? "";
        pick.input.addEventListener("change", () => intents.setThemeStyle(theme, pick.input.value));
        themes.append(pick.row);
    });
    panel.append(themes);
}

function styleItem(
    style: StyleEntry,
    defaultId: string | null,
    intents: StyleSetIntents
): HTMLElement {
    const item = createEl("li", "gl-studio-style-list__item");
    const name = text("span", "gl-studio-style-list__name", style.label);
    item.append(name, " ", text("code", undefined, style.file));
    // A file the configuration does not declare is shown, not acted on: its name may not even
    // be an identifier, and the map never loads it.
    if (!style.declared) {
        item.append(" ", text("em", undefined, tLabel("studio.styles.undeclared")));
        return item;
    }
    if (style.id === defaultId) {
        item.append(" ", text("strong", undefined, tLabel("studio.styles.isDefault")));
        return item;
    }
    const actions = createEl("span", "gl-studio-style-list__actions");
    const makeDefault = actionButton("studio.styles.makeDefault", () =>
        intents.setDefault(style.id)
    );
    const remove = actionButton(
        "studio.styles.remove",
        () => intents.remove(style.id),
        "gl-studio-btn gl-studio-btn--danger"
    );
    // Several rows carry the same two buttons: each names its style for a screen reader.
    const named = { name: style.label };
    makeDefault.setAttribute("aria-label", labelWith("studio.styles.makeDefaultNamed", named));
    remove.setAttribute("aria-label", labelWith("studio.styles.removeNamed", named));
    actions.append(makeDefault, remove);
    item.append(actions);
    return item;
}
