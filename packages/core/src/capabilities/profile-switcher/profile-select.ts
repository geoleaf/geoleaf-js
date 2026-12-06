/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Profile-switcher capability — the selector DOM.
 *
 * Mirrors the layer manager's own style-selector idiom (`div > select` carrying an
 * `aria-label`, since there is no visible `<label>` to associate), followed by an
 * « Apply » button: choosing in the list only selects, the button switches. A `change`
 * that reloaded the page made a keyboard user leave the app on the first arrow press
 * inside a closed list (WCAG 3.2.2, On Input).
 */

import { domCreate } from "../../utils/general/dom-helpers.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import type { AvailableProfileEntry } from "../../kernel/config/geoleaf-config/config-types.js";

/**
 * Root class of the injected control — also the idempotency marker.
 *
 * ⚠️ Class names are written as **string literals** here, never composed
 * (`` `${ROOT}__select` ``). purgecss scans the sources statically: a name it cannot
 * read as a literal is reported as a dead rule and the style gets stripped from the
 * production CSS — the control would render unstyled, with every test still green.
 */
export const PROFILE_SWITCHER_CLASS = "gl-profile-switcher";

/** Class of the `<select>` itself — literal, for the reason above. Module-local. */
const PROFILE_SELECT_CLASS = "gl-profile-switcher__select";

/** Class of the « Apply » button — literal, for the reason above. Module-local. */
const PROFILE_APPLY_CLASS = "gl-profile-switcher__apply";

/**
 * Says whether « Apply » would do anything. `aria-disabled` rather than `disabled`: the
 * button stays in the tab order, so a keyboard user meets it and hears that it is inactive.
 */
function _syncApply(container: HTMLElement, select: HTMLSelectElement): void {
    const apply = container.querySelector<HTMLButtonElement>(`.${PROFILE_APPLY_CLASS}`);
    if (!apply) return;
    const active = container.dataset.glActiveProfile ?? "";
    apply.setAttribute("aria-disabled", String(!select.value || select.value === active));
}

/**
 * Builds the profile selector.
 *
 * @param profiles - Profiles to offer (caller guarantees ≥ 2).
 * @param activeId - Currently active profile id, reflected as the selected option.
 * @param onSwitch - Called with the selected id when « Apply » is pressed and the selection
 *   differs from the active profile. Choosing in the list alone never calls it.
 * @returns The container element, ready to insert.
 */
export function createProfileSelect(
    profiles: AvailableProfileEntry[],
    activeId: string | null,
    onSwitch: (id: string) => void
): HTMLElement {
    const container = domCreate("div", PROFILE_SWITCHER_CLASS);
    container.dataset.glActiveProfile = activeId ?? "";

    const select = domCreate("select", PROFILE_SELECT_CLASS, container);
    // WCAG 2.1 AA (4.1.2 Name, Role, Value): no visible <label> is attached, so the
    // control needs an accessible name of its own.
    select.setAttribute("aria-label", getLabel("aria.profile_switcher.select"));
    // And as a `title`: a field named by `aria-label` alone has a label no one sees (RGAA
    // 11.1.3); the tooltip shows it to the pointer, which is the technique the test accepts.
    select.title = getLabel("aria.profile_switcher.select");

    for (const profile of profiles) {
        const option = document.createElement("option");
        option.value = profile.id;
        // textContent, never innerHTML: `displayLabel` comes from a profile JSON, i.e. data
        // the core does not author. The profile's `icon` stays out: an option holds text only,
        // nothing in it can be hidden from a screen reader, which spelled the emoji out before
        // every name (RGAA 13.5).
        option.textContent = profile.displayLabel;
        if (profile.id === activeId) option.selected = true;
        select.appendChild(option);
    }

    const apply = domCreate("button", PROFILE_APPLY_CLASS, container);
    apply.type = "button";
    apply.textContent = getLabel("ui.profile_switcher.apply");

    select.addEventListener("change", () => _syncApply(container, select));
    apply.addEventListener("click", () => {
        // Re-applying the active profile would reload for nothing.
        if (apply.getAttribute("aria-disabled") === "true") return;
        onSwitch(select.value);
    });
    _syncApply(container, select);

    return container;
}

/**
 * Reflects `activeId` in an already-built selector.
 *
 * The active profile is only known once the config has loaded, which can be after the
 * layer manager built its panel — so the selector is created first and synced after.
 * The « Apply » button follows: it is inactive while the active profile is selected.
 */
export function syncProfileSelect(container: HTMLElement, activeId: string): void {
    const select = container.querySelector<HTMLSelectElement>(`.${PROFILE_SELECT_CLASS}`);
    if (!select) return;
    container.dataset.glActiveProfile = activeId;
    if (select.value !== activeId) select.value = activeId;
    _syncApply(container, select);
}
