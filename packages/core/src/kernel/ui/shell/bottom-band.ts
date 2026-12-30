/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The band: a content that stays on screen whatever the panes show, a timeline for one.
 *
 * On a wide window it is the foot of the bottom pane, under the content if there is one. On a phone
 * it stands above the ribbon; while a sheet or a tool needs the room, it is reduced to its essential
 * at the top of the map (`.gl-is-brief`, which its owner's stylesheet reads).
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import type { Adopter } from "./adopter.js";
import { createHolders, type PaneContent } from "./content-pane.js";
import { SHELL_ICONS, shellBlock, shellButton } from "./shell-dom.js";
import type { SlidePane } from "./slide-pane.js";

/** The band and what drives it. */
export interface BottomBand {
    readonly el: HTMLElement;
    /** The bottom pane as its content drives it: it stays open as long as the band is in it. */
    readonly contentSlide: SlidePane;
    /** The content shown, or `null`. */
    current(): string | null;
    show(content: PaneContent, isInstant?: boolean): void;
    close(): void;
    /** Puts it where the layout wants it. */
    setPlace(place: { readonly isSheet: boolean; readonly isBrief: boolean }): void;
}

/** Where the band may stand. */
interface BandPlaces {
    readonly slide: SlidePane;
    /** The map's element: the band of a phone follows it. */
    readonly map: HTMLElement;
    /** The block at the top of the map. */
    readonly overMap: HTMLElement;
}

/** Builds the band, closed. */
export function createBottomBand(
    { slide, map, overMap }: BandPlaces,
    adopter: Adopter,
    onClose: () => void
): BottomBand {
    const el = shellBlock("gl-shell__band");
    const close = shellButton({
        label: getLabel("common.close"),
        look: "icon",
        path: SHELL_ICONS.close,
        onClick: onClose,
    });
    close.classList.add("gl-shell__band-close");
    el.append(close);
    const holders = createHolders(el, adopter);
    let shown: string | null = null;
    let hasContent = false;
    let isSheet = false;

    const sync = (isInstant = false): void => {
        const isInSlide = shown !== null && !isSheet;
        if (!hasContent && !isInSlide) {
            slide.close();
            return;
        }
        slide.el.classList.toggle("gl-is-band-alone", !hasContent);
        slide.open(isInstant);
    };

    return {
        el,
        contentSlide: {
            ...slide,
            open(isInstant) {
                hasContent = true;
                sync(isInstant);
            },
            close() {
                hasContent = false;
                sync();
            },
        },
        current: () => shown,
        show(content, isInstant) {
            shown = content.id;
            holders.show(content);
            el.hidden = false;
            sync(isInstant);
        },
        close() {
            shown = null;
            // In the pane, it leaves with it.
            if (isSheet || hasContent) el.hidden = true;
            sync();
        },
        setPlace(place) {
            const hasMoved = isSheet !== place.isSheet;
            isSheet = place.isSheet;
            const isBrief = isSheet && place.isBrief;
            el.classList.toggle("gl-is-brief", isBrief);
            const parent = isBrief ? overMap : isSheet ? map.parentElement : slide.el;
            if (el.parentElement !== parent) {
                if (isSheet && !isBrief) map.after(el);
                else parent?.append(el);
            }
            if (shown === null) el.hidden = true;
            if (hasMoved) sync(true);
        },
    };
}
