/*!
 * @geoleaf-plugins/print — The frame of the page
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Shows on the map what the page holds, and follows the map while it moves. It takes no press: the
 * map stays free under it.
 */
import type { EmpriseBbox } from "./types.js";

/** The part of the native map this module reads. */
interface FramedMap {
    getContainer(): HTMLElement;
    project(lngLat: [number, number]): { x: number; y: number };
    on(event: "move" | "resize", handler: () => void): unknown;
    off(event: "move" | "resize", handler: () => void): unknown;
}

/** The frame, as the flow drives it. */
interface PageFrame {
    /** Draws the frame around the extent, or takes it off with `null`. */
    show(bbox: EmpriseBbox | null): void;
    destroy(): void;
}

/** Creates the frame, hidden until an extent is given. */
export function createPageFrame(map: FramedMap): PageFrame {
    const el = document.createElement("div");
    el.className = "gl-print-frame";
    el.hidden = true;
    map.getContainer().append(el);
    let extent: EmpriseBbox | null = null;

    const place = (): void => {
        el.hidden = extent === null;
        if (!extent) return;
        const { minLng, minLat, maxLng, maxLat } = extent;
        const corners = [
            map.project([minLng, minLat]),
            map.project([minLng, maxLat]),
            map.project([maxLng, minLat]),
            map.project([maxLng, maxLat]),
        ];
        const xs = corners.map((p) => p.x);
        const ys = corners.map((p) => p.y);
        const [left, top] = [Math.min(...xs), Math.min(...ys)];
        Object.assign(el.style, {
            left: `${left}px`,
            top: `${top}px`,
            width: `${Math.max(...xs) - left}px`,
            height: `${Math.max(...ys) - top}px`,
        });
    };
    map.on("move", place);
    map.on("resize", place);

    return {
        show(bbox) {
            extent = bbox;
            place();
        },
        destroy() {
            map.off("move", place);
            map.off("resize", place);
            el.remove();
        },
    };
}
