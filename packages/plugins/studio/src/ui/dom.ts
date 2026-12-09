/*!
 * @geoleaf-plugins/studio — element helpers of the interface
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The two element builders every view of the studio goes through: a text element, whose content
 * is never parsed as markup, and an action button labelled from the dictionaries.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

/**
 * Creates an element holding a text — always through `textContent`, so that a name taken from a
 * profile can never become markup.
 *
 * @param tag - The tag.
 * @param className - Its classes, if any.
 * @param content - Its text.
 * @returns The element.
 */
export function textEl<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string | undefined,
    content: string
): HTMLElementTagNameMap[K] {
    const el = createEl(tag, className);
    el.textContent = content;
    return el;
}

/**
 * Creates a button whose text is a translated label.
 *
 * @param key - The translation key of its text.
 * @param onClick - What it does.
 * @param className - Its classes; the studio's plain button by default.
 * @returns The button, of type `button`.
 */
export function actionButton(
    key: string,
    onClick: () => void,
    className = "gl-studio-btn"
): HTMLButtonElement {
    const button = textEl("button", className, tLabel(key));
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
}

/**
 * A translated text with its `{name}` placeholders filled.
 *
 * @param key - The translation key.
 * @param params - The values, by placeholder name.
 * @returns The text; a placeholder without a value stays as written.
 */
export function labelWith(key: string, params: Readonly<Record<string, string>> = {}): string {
    let text = tLabel(key);
    for (const [name, value] of Object.entries(params)) text = text.split(`{${name}}`).join(value);
    return text;
}
