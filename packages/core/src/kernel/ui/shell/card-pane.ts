/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The right pane: the card of the entity the user has picked. The card is built, opened and closed
 * by the capability that owns it; the pane follows it.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import type { Adopter } from "./adopter.js";
import { SHELL_ICONS, shellBlock, shellButton } from "./shell-dom.js";
import type { SlidePane } from "./slide-pane.js";

/** The card and what drives it. */
export interface CardPane {
    toggle(): void;
    close(): void;
    dispose(): void;
}

const CARD = ".gl-poi-sidepanel";
/** The name of the entity, in its card. */
const NAME = ".gl-poi-sidepanel__title";

/**
 * Puts the card in the pane.
 *
 * @param pane - The right pane.
 * @param adopter - Takes the card in.
 * @param on - `opening`: called before the pane opens. `change`: called once it opens or closes,
 *   with what takes the focus.
 * @returns What drives it.
 */
export function createCardPane(
    pane: SlidePane,
    adopter: Adopter,
    on: { opening(): void; change(target: HTMLElement): void }
): CardPane {
    const header = shellBlock("gl-shell__pane-head");
    const title = document.createElement("h2");
    title.className = "gl-shell__pane-title";
    title.textContent = getLabel("ui.shell.card");
    // Shown while no entity is picked: the pane can be opened first, and says what to do.
    const hint = shellBlock("gl-shell__hint");
    hint.textContent = getLabel("ui.shell.card_hint");
    const holder = shellBlock("gl-shell__card");
    pane.el.append(header, hint, holder);

    let card: HTMLElement | null = null;
    let observer: MutationObserver | null = null;
    let frame = 0;
    const isCardOpen = (): boolean => card?.classList.contains("open") === true;

    const close = (): void => {
        if (isCardOpen()) card?.querySelector<HTMLElement>("[data-action='close']")?.click();
        else {
            pane.close();
            on.change(closeButton);
        }
    };
    const closeButton = shellButton({
        label: getLabel("common.close"),
        look: "icon",
        path: SHELL_ICONS.close,
        onClick: close,
    });
    header.append(title, closeButton);

    /** What takes the focus once an entity is shown: its name, said on arrival. */
    const entry = (): HTMLElement => {
        const name = isCardOpen() ? card?.querySelector<HTMLElement>(NAME) : null;
        if (!name) return closeButton;
        name.tabIndex = -1;
        return name;
    };

    const follow = (): void => {
        hint.hidden = isCardOpen();
        holder.hidden = !isCardOpen();
        if (isCardOpen()) {
            if (!pane.isOpen()) on.opening();
            pane.open();
        } else pane.close();
        // Told first: it notes where the focus was, to give it back.
        const target = entry();
        on.change(target);
        // The card's own close button, which took the focus, is not drawn here.
        if (isCardOpen()) target.focus({ preventScroll: true });
    };
    // Picking another entity closes the card, then opens it again in the same gesture: read once
    // both are done, or the map would be resized twice for nothing.
    const schedule = (): void => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(follow);
    };

    adopter.adopt(CARD, holder, (el) => {
        card = el;
        observer = new MutationObserver(schedule);
        observer.observe(el, { attributes: true, attributeFilter: ["class"] });
        schedule();
    });

    return {
        close() {
            if (pane.isOpen()) close();
        },
        toggle() {
            if (pane.isOpen()) close();
            else {
                hint.hidden = false;
                holder.hidden = true;
                on.opening();
                pane.open();
                on.change(closeButton);
            }
        },
        dispose() {
            cancelAnimationFrame(frame);
            observer?.disconnect();
        },
    };
}
