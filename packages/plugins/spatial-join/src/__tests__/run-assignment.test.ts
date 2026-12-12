/**
 * @geoleaf-plugins/spatial-join — the worker, and the main thread when the page refuses it
 *
 * The real worker runs in a browser (the plugin's end-to-end check); here, the page's refusal in
 * its two shapes — a constructor that throws, a worker that reports an error — must leave the
 * result unchanged, computed on the main thread.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AssignmentJob } from "../engine/assign-points.js";
import { packContours, packPoints } from "../engine/pack.js";
import { runAssignment } from "../engine/run-assignment.js";

function job(): AssignmentJob {
    // 40 contours side by side: more than one slice, so the main thread yields between slices.
    const contours = packContours(
        Array.from({ length: 40 }, (_, k) => ({
            geometry: {
                type: "Polygon",
                coordinates: [
                    [
                        [k, 0],
                        [k + 1, 0],
                        [k + 1, 1],
                        [k, 1],
                        [k, 0],
                    ],
                ],
            },
        }))
    );
    const points = packPoints(
        Array.from({ length: 80 }, (_, i) => ({
            geometry: { type: "Point", coordinates: [i / 2 + 0.25, 0.5] },
        }))
    );
    return { ...contours, xs: points.xs, ys: points.ys, from: 0, to: 40 };
}
const expected = Array.from({ length: 80 }, (_, i) => Math.floor(i / 2));

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("runAssignment", () => {
    it("computes on the main thread, a slice at a time, when the worker is off", async () => {
        const { owner, mode } = await runAssignment(job(), false);
        expect(mode).toBe("main");
        expect([...owner]).toEqual(expected);
    });

    it("falls back on the main thread when the page refuses to build the worker", async () => {
        vi.stubGlobal(
            "Worker",
            vi.fn(function () {
                throw new DOMException("refused by the Content-Security-Policy", "SecurityError");
            })
        );
        const { owner, mode } = await runAssignment(job(), true);
        expect(mode).toBe("main");
        expect([...owner]).toEqual(expected);
    });

    it("falls back on the main thread when the worker reports an error", async () => {
        vi.stubGlobal(
            "Worker",
            class {
                onerror: ((e: Event) => void) | null = null;
                onmessage = null;
                onmessageerror = null;
                postMessage(): void {
                    setTimeout(() => this.onerror?.(new Event("error", { cancelable: true })), 0);
                }
                terminate(): void {}
            }
        );
        const { owner, mode } = await runAssignment(job(), true);
        expect(mode).toBe("main");
        expect([...owner]).toEqual(expected);
    });
});
