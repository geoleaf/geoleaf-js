/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The start of the header: the page's icon, then what can be changed of the map — the choices the
 * settings hand to the header, the profile for one, and the theme. What offers no choice is not
 * drawn. A phone has room for one button: the profile's name and the theme, to change the theme.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import { getGeoLeaf } from "../../../utils/general/geoleaf-global.js";
import { Log } from "../../../utils/log/index.js";
import {
    closeChoicePopover,
    initChoiceButton,
    toggleChoicePopover,
} from "../../../utils/controls/choice-popover.js";
import type { HeaderChoice } from "./drawn-menu.js";
import { SHELL_ICONS, functionName, shellBlock, shellButton, shellIcon } from "./shell-dom.js";

/** The theme selector: a capability, which the kernel does not import. */
type ThemeSource = GeoLeafThemeSelector;

/** What the title reads of a theme. */
interface ThemeEntry {
    readonly id: string;
    readonly label?: string;
    readonly type?: string;
}

/** The title and what drives it. */
interface BannerTitle {
    readonly el: HTMLElement;
    /** The choices to draw before the theme; `null` where there is room for one button only. */
    setChoices(choices: readonly HeaderChoice[] | null): void;
    fit(): void;
    dispose(): void;
}

function profileName(): string {
    const { displayLabel, label } = getGeoLeaf()?.Config?.getActiveProfile?.() ?? {};
    if (typeof displayLabel === "string") return displayLabel;
    return typeof label === "string" ? label : "";
}

/** The icon the page declares for itself: the brand of whoever publishes the map. */
function pageIcon(): HTMLImageElement | null {
    const link = document.querySelector<HTMLLinkElement>('link[rel~="icon"][href]');
    if (!link) return null;
    const img = document.createElement("img");
    img.className = "gl-shell__logo";
    img.src = link.href;
    img.alt = "";
    return img;
}

/** One group of themes. */
function drawThemes(source: ThemeSource, themes: readonly ThemeEntry[]): HTMLElement[] {
    return themes.map(({ id, label }) => {
        const row = shellButton({
            label: label ?? id,
            look: "row",
            onClick: () => {
                closeChoicePopover();
                source
                    .setTheme?.(id)
                    .catch((e: unknown) => Log.error("[GeoLeaf.UI] Theme not applied:", e));
            },
        });
        row.dataset.glTheme = id;
        if (id === source.getCurrentTheme?.()) row.setAttribute("aria-current", "true");
        return row;
    });
}

function buildThemeList(source: ThemeSource): HTMLElement {
    const list = shellBlock("gl-shell__list");
    list.setAttribute("aria-label", getLabel("aria.toolbar.themes"));
    const offered: readonly ThemeEntry[] = source.getOfferedThemes?.() ?? [];
    const isMain = (theme: ThemeEntry): boolean => theme.type === "primary";
    const others = drawThemes(
        source,
        offered.filter((theme) => !isMain(theme))
    );
    list.append(...drawThemes(source, offered.filter(isMain)));
    if (others.length > 0 && list.childElementCount > 0) {
        const heading = shellBlock("gl-shell__heading");
        heading.textContent = getLabel("ui.shell.other_maps");
        list.append(heading);
    }
    list.append(...others);
    return list;
}

/** A button that shows the value in force, and opens the list of the others. */
function drawChoiceButton(
    id: string,
    { name, value }: { readonly name: string; readonly value: string },
    build: () => HTMLElement
): HTMLButtonElement {
    const button = shellButton({
        label: value,
        look: "text",
        fnId: id,
        onClick: (b) => toggleChoicePopover(b, build),
    });
    // What the value is of: a sighted user reads it from its place.
    button.setAttribute("aria-label", `${name}, ${value}`);
    initChoiceButton(button);
    button.append(shellIcon({ path: SHELL_ICONS.chevron }));
    return button;
}

function drawChoice({ fn, control }: HeaderChoice): HTMLElement {
    const name = functionName(fn);
    const anchor = shellBlock("gl-shell__anchor");
    const current = control.getValue();
    const value = control.getOptions().find((o) => o.value === current)?.label ?? name;
    const build = (): HTMLElement => {
        const list = shellBlock("gl-shell__list");
        list.setAttribute("aria-label", name);
        for (const option of control.getOptions()) {
            const row = shellButton({
                label: option.label,
                look: "row",
                onClick: () => {
                    closeChoicePopover();
                    if (option.value !== current) control.onChange(option.value);
                },
            });
            row.setAttribute("data-gl-value", option.value);
            if (option.lang) row.lang = option.lang;
            if (option.value === current) row.setAttribute("aria-current", "true");
            list.append(row);
        }
        return list;
    };
    anchor.append(drawChoiceButton(fn.id, { name, value }, build));
    return anchor;
}

/** The name of the theme on the map, when there is another to choose. */
function changeableTheme(): string | null {
    const themes = getGeoLeaf()?.ThemeSelector;
    const all: readonly ThemeEntry[] = themes?.getOfferedThemes?.() ?? [];
    if (all.length < 2) return null;
    const current = themes?.getCurrentTheme?.();
    return all.find((t) => t.id === current)?.label ?? getLabel("aria.toolbar.themes");
}

/**
 * Builds the title.
 *
 * @param hasThemes - Whether the profile lets the user change the theme.
 * @returns The title. It follows the theme by itself until `dispose()`.
 */
export function createBannerTitle(hasThemes: boolean): BannerTitle {
    const el = shellBlock("gl-shell__title");
    const icon = pageIcon();
    const anchor = shellBlock("gl-shell__anchor");
    let isAlone = false;
    let full = "";
    let short = "";
    let name: HTMLElement | null = null;

    /** Too long, the one button of a phone keeps the theme alone. */
    const fit = (): void => {
        if (!name || full === short) return;
        name.textContent = full;
        // Its two lines overflow in height; the one line of a wider window, in width.
        const isCut =
            name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 1;
        if (isCut) name.textContent = short;
    };

    const draw = (): void => {
        const themes = hasThemes ? getGeoLeaf()?.ThemeSelector : undefined;
        const theme = changeableTheme();
        anchor.hidden = !themes || theme === null;
        if (!themes || theme === null) return;
        short = theme;
        full = [isAlone ? profileName() : "", short].filter(Boolean).join(", ");
        const text = { name: getLabel("aria.toolbar.themes"), value: full };
        const button = drawChoiceButton("shell.title", text, () => buildThemeList(themes));
        name = button.querySelector(".gl-shell__name");
        anchor.replaceChildren(button);
        fit();
    };

    if (icon) el.append(icon);
    el.append(anchor);
    draw();
    const events = ["geoleaf:themes:ready", "geoleaf:theme:applied"];
    for (const type of events) document.addEventListener(type, draw);
    return {
        el,
        fit,
        setChoices(choices) {
            isAlone = choices === null;
            el.replaceChildren(...(icon ? [icon] : []), ...(choices ?? []).map(drawChoice), anchor);
            draw();
        },
        dispose() {
            for (const type of events) document.removeEventListener(type, draw);
        },
    };
}
