/**
 * Three public helpers that failed on an input their signature accepts.
 *
 * None had an internal caller reaching the case, which is how each lasted: a path with a
 * `null` link, an error whose `code` is a number, a retry asked for zero times.
 */
import { describe, expect, it, vi } from "vitest";

import { Errors } from "../../src/utils/errors/errors.js";
import { Helpers } from "../../src/utils/general/helpers-namespace.js";
import { setNestedValue } from "../../src/utils/general/object-utils.js";

describe("setNestedValue — a link of the path that is null", () => {
    it("replaces it and writes, instead of throwing on the next link", () => {
        const target: Record<string, unknown> = { ui: null };
        expect(setNestedValue(target, "ui.theme.mode", "dark")).toEqual({
            ui: { theme: { mode: "dark" } },
        });
    });
});

describe("getErrorCode — a code that is not a text", () => {
    it("answers a string for a numeric code, as DOMException carries", () => {
        // The shape of a browser's `DOMException`, whose `code` is an inherited getter and a
        // number (22 for a full quota) — built here so the case does not depend on which DOM
        // the suite runs under.
        class QuotaError extends Error {
            get code(): number {
                return 22;
            }
        }
        const code = Errors.getErrorCode(new QuotaError("full"));
        expect(typeof code).toBe("string");
        expect(code).toBe("22");
    });

    it.each([{ code: null }, { code: {} }, { code: "" }, { code: Number.NaN }])(
        "answers UNKNOWN_ERROR for %j",
        (error) => {
            expect(Errors.getErrorCode(error)).toBe("UNKNOWN_ERROR");
        }
    );

    it("still answers a textual code as it is", () => {
        expect(Errors.getErrorCode({ code: "E_CONFIG" })).toBe("E_CONFIG");
    });
});

describe("retryWithBackoff — asked for no attempt", () => {
    it.each([0, -1, Number.NaN])("still attempts once with maxRetries %s", async (maxRetries) => {
        const fn = vi.fn(async () => "done");
        await expect(Helpers.retryWithBackoff(fn, maxRetries, 0)).resolves.toBe("done");
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it("rejects with the failure itself, never with undefined", async () => {
        const failure = new Error("offline");
        const fn = vi.fn(async () => {
            throw failure;
        });
        await expect(Helpers.retryWithBackoff(fn, 0, 0)).rejects.toBe(failure);
    });
});
