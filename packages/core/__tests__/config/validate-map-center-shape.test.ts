/**
 * `validateMapCenter` is an advisory check: it warns about a swapped center. It read `map.bounds`
 * on the faith of its type, so a profile written by hand with flat bounds threw from inside the
 * check and never loaded. A check that only warns must not be what stops a profile.
 */
import { describe, expect, it, vi } from "vitest";
import { validateMapCenter } from "../../src/kernel/config/profile-loader-helpers.js";

describe("validateMapCenter — bounds of an unexpected shape", () => {
    const shapes: Array<[string, unknown]> = [
        ["flat pair", [-5.5, 5.2]],
        ["flat quadruple cut in two", [[-5.5, 5.2], 7]],
        ["corner too short", [[-5.5], [7, 8]]],
        [
            "corner holding a string",
            [
                ["a", 5.2],
                [7, 8],
            ],
        ],
        ["null corner", [null, [7, 8]]],
    ];

    it.each(shapes)("%s: warns about the bounds, does not throw", (_name, bounds) => {
        const warn = vi.fn<(message: string) => void>();
        expect(() => validateMapCenter({ center: [4, -53], bounds }, warn)).not.toThrow();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0]?.[0]).toEqual(expect.stringMatching(/^map\.bounds: /));
    });

    it("well-formed bounds still report a swapped center", () => {
        const warn = vi.fn<(message: string) => void>();
        validateMapCenter(
            {
                center: [-53, 4],
                bounds: [
                    [2, -55],
                    [6, -51],
                ],
            },
            warn
        );
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0]?.[0]).toContain("fits once swapped");
    });

    it("well-formed bounds around the center stay silent", () => {
        const warn = vi.fn<(message: string) => void>();
        validateMapCenter(
            {
                center: [4, -53],
                bounds: [
                    [2, -55],
                    [6, -51],
                ],
            },
            warn
        );
        expect(warn).not.toHaveBeenCalled();
    });
});
