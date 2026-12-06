/*!
 * @geoleaf/host-runtime — roving arithmetic: the plugins' copy equals the core's
 * © 2026 Mattieu Pottier — MIT License
 *
 * `ui/roving.ts` is a deliberate COPY of the core's `kernel/ui/roving-tabindex.ts`. Both run here
 * on every key × index × count of the table below, which covers the core's own cases
 * (`packages/core/__tests__/ui/roving-tabindex.test.js`): the first input on which they differ
 * reddens, so a plugin's toolbar cannot move its focus by another rule than the core's.
 */
import { describe, expect, it } from "vitest";

import { resolveRovingIndex } from "../ui/roving.js";

// The original is loaded by URL, not by a static import: it lives outside this package's
// `rootDir`, and the suites' type-check (TTC) refuses a file it cannot own. This suite runs in
// the `node` environment, where that URL is a file one.
const CORE_ROVING = new URL("../../../../core/src/kernel/ui/roving-tabindex.ts", import.meta.url)
    .href;
const core = (await import(/* @vite-ignore */ CORE_ROVING)) as {
    resolveRovingIndex: typeof resolveRovingIndex;
};

const KEYS = [
    "ArrowDown",
    "ArrowRight",
    "ArrowUp",
    "ArrowLeft",
    "Home",
    "End",
    "Tab",
    "Enter",
    " ",
    "Escape",
    "PageDown",
    "a",
];

describe("resolveRovingIndex — parity with the core", () => {
    it("answers like the core's on every key, index and count", () => {
        let compared = 0;
        for (const key of KEYS) {
            for (let count = 0; count <= 5; count++) {
                for (let index = 0; index < Math.max(count, 1); index++) {
                    expect(resolveRovingIndex(key, index, count), `${key} ${index}/${count}`).toBe(
                        core.resolveRovingIndex(key, index, count)
                    );
                    compared++;
                }
            }
        }
        // The table is what holds the copy: a loop that ran on nothing would prove nothing.
        expect(compared).toBe(KEYS.length * (1 + 1 + 2 + 3 + 4 + 5));
    });

    it("wraps, and goes to the ends", () => {
        expect(resolveRovingIndex("ArrowDown", 3, 4)).toBe(0);
        expect(resolveRovingIndex("ArrowUp", 0, 4)).toBe(3);
        expect(resolveRovingIndex("End", 0, 4)).toBe(3);
        expect(resolveRovingIndex("Home", 3, 4)).toBe(0);
        expect(resolveRovingIndex("Tab", 0, 4)).toBeNull();
        expect(resolveRovingIndex("ArrowDown", 0, 0)).toBeNull();
    });
});
