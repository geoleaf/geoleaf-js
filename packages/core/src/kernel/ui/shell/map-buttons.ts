/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The buttons laid on the map, bottom right: the user's position and the zoom.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import { SHELL_ICONS, shellBlock, shellButton } from "./shell-dom.js";

/** What the interface asks of the map. */
export interface ShellMapLike {
    getContainer?(): HTMLElement;
    getZoom(): number;
    setZoom(zoom: number): void;
}

const POSITION = "shell.position";
const ownControl = (): HTMLElement | null =>
    document.querySelector<HTMLElement>(".geoleaf-ctrl-geolocation a");

/** Shows on the button whether the position is followed, as the capability's own control says. */
export function syncPositionButton(el: HTMLElement): void {
    el.querySelector(`[data-gl-function="${POSITION}"]`)?.setAttribute(
        "aria-pressed",
        ownControl()?.getAttribute("aria-pressed") ?? "false"
    );
}

/**
 * Builds the buttons.
 *
 * @param map - The map, or `null`: no zoom button then.
 * @param hasPosition - Whether the geolocation is served.
 * @returns The block, to be laid on the map.
 */
export function createMapButtons(map: ShellMapLike | null, hasPosition: boolean): HTMLElement {
    const el = shellBlock("gl-shell__map-buttons");
    if (hasPosition) {
        el.append(
            shellButton({
                label: getLabel("aria.toolbar.geoloc"),
                look: "icon",
                fnId: POSITION,
                path: SHELL_ICONS.position,
                // The capability owns the state and the permission: its own control is pressed.
                onClick: () => {
                    ownControl()?.click();
                    syncPositionButton(el);
                },
            })
        );
        syncPositionButton(el);
    }
    if (!map) return el;
    const zoom = (step: number) => () => map.setZoom(map.getZoom() + step);
    el.append(
        shellButton({
            label: getLabel("aria.toolbar.zoom_in"),
            look: "icon",
            fnId: "shell.zoom-in",
            path: SHELL_ICONS.zoomIn,
            onClick: zoom(1),
        }),
        shellButton({
            label: getLabel("aria.toolbar.zoom_out"),
            look: "icon",
            fnId: "shell.zoom-out",
            path: SHELL_ICONS.zoomOut,
            onClick: zoom(-1),
        })
    );
    return el;
}
