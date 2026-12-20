/**
 * The camera that shows a line in relief, judged by projecting the line through it.
 *
 * The projection is written apart from the code under test, from where the camera stands.
 */
import { describe, expect, it } from "vitest";

import { cameraFor, type HighVertex, type Place } from "../tilted-fit.js";

type View = Parameters<typeof cameraFor>[1];
const VIEW: View = { bearing: 0, pitch: 60, fieldOfView: 36.87, width: 1000, height: 800 };
const PLACE: Place = { left: 60, top: 60, right: 960, bottom: 400 };
/** A path climbing 500 m to the north, over 2 km. */
const PATH: HighVertex[] = Array.from({ length: 41 }, (_, i) => [
    6.88 + 0.004 * Math.sin(i / 5),
    45.96 + i * 0.00045,
    1860 + i * 12.5,
]);
/** The ground under it: the same slope, everywhere. */
const slope = (_lon: number, lat: number): number => 1860 + ((lat - 45.96) / 0.00045) * 12.5;

const rad = (d: number): number => (d * Math.PI) / 180;
/** Web Mercator, in metres at the latitude of the path. */
function metres(lon: number, lat: number): [number, number] {
    const k = 6378137 * Math.cos(rad(45.969));
    return [rad(lon) * k, Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2)) * k];
}

/** Where the vertices come out on the screen, from a centre standing on `ground`. */
function project(
    line: readonly HighVertex[],
    view: View,
    camera: { center: [number, number]; zoom: number },
    ground: number
): { left: number; right: number; top: number; bottom: number } {
    const focal = view.height / 2 / Math.tan(rad(view.fieldOfView) / 2);
    const perPx = (2 * Math.PI * 6378137 * Math.cos(rad(45.969))) / (512 * 2 ** camera.zoom);
    const [b, p] = [rad(view.bearing), rad(view.pitch)];
    const [cx, cy] = metres(...camera.center);
    const at = line.map(([lon, lat, h]) => {
        const [x, y] = metres(lon, lat);
        const [east, north, up] = [(x - cx) / perPx, (y - cy) / perPx, (h - ground) / perPx];
        const across = east * Math.cos(b) - north * Math.sin(b);
        const along = east * Math.sin(b) + north * Math.cos(b);
        const depth = focal + along * Math.sin(p) - up * Math.cos(p);
        return [
            view.width / 2 + (focal * across) / depth,
            view.height / 2 - (focal * (along * Math.cos(p) + up * Math.sin(p))) / depth,
        ] as const;
    });
    const [xs, ys] = [at.map(([x]) => x), at.map(([, y]) => y)];
    return {
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
    };
}

describe("cameraFor", () => {
    it.each([
        ["looking straight down", { ...VIEW, pitch: 0 }],
        ["tilted", VIEW],
        ["tilted and turned", { ...VIEW, bearing: 130 }],
        ["on a narrow screen", { ...VIEW, width: 390 }],
    ])("fills the place with the line, %s", (_name, view) => {
        const place = { ...PLACE, right: view.width - 40 };
        const camera = cameraFor(PATH, view, place, slope, 22)!;
        const seen = project(PATH, view, camera, slope(...camera.center));
        expect(seen.left).toBeGreaterThan(place.left - 1);
        expect(seen.right).toBeLessThan(place.right + 1);
        expect(seen.top).toBeGreaterThan(place.top - 1);
        expect(seen.bottom).toBeLessThan(place.bottom + 1);
        // As large as it can be: one way or the other, it goes from edge to edge.
        const free = Math.min(
            place.right - place.left - (seen.right - seen.left),
            place.bottom - place.top - (seen.bottom - seen.top)
        );
        expect(Math.abs(free)).toBeLessThan(2);
    });

    it("does not go closer than asked, and keeps the line in the middle of its place", () => {
        const camera = cameraFor(PATH, VIEW, PLACE, () => 0, 11)!;
        expect(camera.zoom).toBeCloseTo(11, 6);
        const seen = project(PATH, VIEW, camera, 0);
        expect(seen.left + seen.right).toBeGreaterThan(PLACE.left + PLACE.right - 20);
        expect(seen.left + seen.right).toBeLessThan(PLACE.left + PLACE.right + 20);
        expect(seen.top).toBeGreaterThan(PLACE.top);
        expect(seen.bottom).toBeLessThan(PLACE.bottom);
    });

    it("has no answer for a place of no size, or no line", () => {
        expect(cameraFor(PATH, VIEW, { ...PLACE, bottom: 60 }, slope, 17)).toBeNull();
        expect(cameraFor([], VIEW, PLACE, slope, 17)).toBeNull();
    });
});
