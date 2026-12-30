/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The header: logo and choices, tabs, and the buttons that act on the interface itself.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import { initChoiceButton, toggleChoicePopover } from "../../../utils/controls/choice-popover.js";
import { createBannerTitle } from "./banner-title.js";
import type { HeaderChoice } from "./drawn-menu.js";
import { SHELL_ICONS, shellBlock, shellButton } from "./shell-dom.js";
import type { PaneSide } from "./slide-pane.js";
import { createStrip, type Strip } from "./strip.js";

/** What the header asks of the shell. */
interface HeaderOptions {
    readonly hasThemes: boolean;
    onTogglePane(side: PaneSide, button: HTMLElement): void;
    buildSettings(): HTMLElement;
    onHide(): void;
}

/** The state of the three pane buttons, and which are of use. */
interface HeaderState {
    readonly open: Readonly<Record<PaneSide, boolean>>;
    readonly offered: Readonly<Record<PaneSide, boolean>>;
    readonly hasSettings: boolean;
}

/** The header and what drives it. */
export interface Header {
    readonly el: HTMLElement;
    /** The tabs' own bar: a phone draws it at the foot of the screen. */
    readonly nav: HTMLElement;
    readonly tabs: Strip;
    /** The functions beside the tabs. */
    readonly main: Strip;
    readonly hideButton: HTMLElement;
    /** See `BannerTitle.setChoices`. */
    setChoices(choices: readonly HeaderChoice[] | null): void;
    sync(state: HeaderState): void;
    fit(): void;
    dispose(): void;
}

const SIDES: readonly PaneSide[] = ["left", "bottom", "right"];

/** Shows the whole page on the whole screen, or gives the screen back. */
function toggleFullscreen(): void {
    const change = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen();
    // Refused by the browser or by the page that embeds the map: nothing changes.
    change.catch(() => undefined);
}

function createFullscreenButton(): { button: HTMLButtonElement; dispose(): void } {
    const button = shellButton({
        label: getLabel("aria.toolbar.fullscreen"),
        fnId: "shell.fullscreen",
        look: "icon",
        path: SHELL_ICONS.fullscreen,
        onClick: toggleFullscreen,
    });
    button.hidden = !document.fullscreenEnabled;
    const sync = (): void =>
        button.setAttribute("aria-pressed", String(Boolean(document.fullscreenElement)));
    sync();
    document.addEventListener("fullscreenchange", sync);
    return { button, dispose: () => document.removeEventListener("fullscreenchange", sync) };
}

/** Builds the header. */
export function createHeader(options: HeaderOptions): Header {
    const el = shellBlock("gl-shell__header", "header");
    const title = createBannerTitle(options.hasThemes);
    const nav = shellBlock("gl-shell__nav");
    const tabs = createStrip({
        label: getLabel("ui.shell.menu"),
        isTabs: true,
        doesKeepPressed: true,
    });
    const main = createStrip({ label: getLabel("ui.shell.main"), doesKeepPressed: true });
    nav.append(tabs.el, main.el);

    const paneLabels = { left: "left", bottom: "bottom", right: "right_card" };
    const paneButtons = SIDES.map((side) => ({
        side,
        button: shellButton({
            label: getLabel(`ui.shell.${paneLabels[side]}`),
            look: "icon",
            fnId: `shell.${side}`,
            path: SHELL_ICONS[side],
            onClick: (button) => options.onTogglePane(side, button),
        }),
    }));
    const settings = shellBlock("gl-shell__anchor");
    const settingsButton = shellButton({
        label: getLabel("ui.shell.settings"),
        look: "icon",
        fnId: "shell.settings",
        icon: "settings",
        onClick: (button) => toggleChoicePopover(button, options.buildSettings),
    });
    initChoiceButton(settingsButton);
    settings.append(settingsButton);
    const fullscreen = createFullscreenButton();
    const hideButton = shellButton({
        label: getLabel("ui.shell.hide"),
        look: "icon",
        fnId: "shell.hide",
        path: SHELL_ICONS.hide,
        onClick: options.onHide,
    });
    const actions = shellBlock("gl-shell__actions");
    // A phone has one sheet and no room: these are not drawn there.
    const extras = [...paneButtons.map(({ button }) => button), shellBlock("gl-shell__line")];
    for (const part of [...extras, fullscreen.button]) part.classList.add("gl-shell__extra");
    actions.append(...extras, settings, fullscreen.button, hideButton);
    el.append(title.el, nav, actions);

    return {
        el,
        nav,
        tabs,
        main,
        hideButton,
        setChoices: title.setChoices,
        sync({ open, offered, hasSettings }) {
            for (const { side, button } of paneButtons) {
                button.hidden = !offered[side];
                button.setAttribute("aria-pressed", String(open[side]));
            }
            settings.hidden = !hasSettings;
        },
        fit() {
            title.fit();
            tabs.fit();
            main.fit();
        },
        dispose() {
            title.dispose();
            fullscreen.dispose();
        },
    };
}
