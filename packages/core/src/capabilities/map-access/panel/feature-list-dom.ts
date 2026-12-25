/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — the entity list's DOM.
 *
 * One `<section>` per layer, named by its heading, holding a `<ul>` of buttons — and of plain
 * text for the entities whose layer answers no click. Every text
 * goes through `textContent`: labels come from profile data and are never parsed as HTML.
 */

import type { EntityEntry, EntityListModel } from "./entity-groups.js";

let _seq = 0;

/** Writes the status line. */
export function renderStatus(status: HTMLElement, sentence: string): void {
    status.textContent = sentence;
}

/** Builds one entry's button. */
function _entryButton(
    entry: EntityEntry,
    onActivate: (key: string, button: HTMLElement) => void
): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className =
        entry.entity.kind === "cluster"
            ? "gl-map-access__entry gl-map-access__entry--cluster"
            : "gl-map-access__entry";
    btn.dataset["key"] = entry.key;
    btn.dataset["layer"] = entry.entity.layerId;
    btn.textContent = entry.label;
    btn.addEventListener("click", () => onActivate(entry.key, btn));
    return btn;
}

/**
 * Builds the text of an entry that opens nothing: read like the others, never focused, and
 * without the key the focus is restored by.
 */
function _entryText(entry: EntityEntry): HTMLSpanElement {
    const text = document.createElement("span");
    text.className = "gl-map-access__entry gl-map-access__entry--inert";
    text.textContent = entry.label;
    return text;
}

/**
 * Replaces the groups' content with the model and returns the entries by key.
 *
 * @param container - The groups container.
 * @param model - The list model to render.
 * @param onActivate - Called with the entry key and its button on activation.
 */
export function renderGroups(
    container: HTMLElement,
    model: EntityListModel,
    onActivate: (key: string, button: HTMLElement) => void
): Map<string, EntityEntry> {
    const entries = new Map<string, EntityEntry>();
    const sections: HTMLElement[] = [];
    for (const group of model.groups) {
        const section = document.createElement("section");
        section.className = "gl-map-access__group";
        const heading = document.createElement("h3");
        heading.className = "gl-map-access__group-title";
        heading.id = `gl-map-access-g${++_seq}`;
        heading.textContent = group.layerLabel;
        section.setAttribute("aria-labelledby", heading.id);
        const list = document.createElement("ul");
        list.className = "gl-map-access__list";
        for (const entry of group.entries) {
            entries.set(entry.key, entry);
            const li = document.createElement("li");
            li.appendChild(entry.inert ? _entryText(entry) : _entryButton(entry, onActivate));
            list.appendChild(li);
        }
        section.append(heading, list);
        sections.push(section);
    }
    container.replaceChildren(...sections);
    return entries;
}
