/**
 * The report of a failed resource removes the query of its address. The address comes from the
 * profile: its length must not decide how long the boot takes.
 */
import { afterEach, describe, expect, it } from "vitest";
import {
    beginProfileLoad,
    getProfileLoadReport,
    recordProfileFailure,
    resetProfileLoadReport,
} from "../../src/kernel/config/profile-load-report.js";

afterEach(() => resetProfileLoadReport());

function reported(text: string): { url: string; message: string } {
    beginProfileLoad("demo");
    recordProfileFailure({ resource: "r", url: text, required: false, error: new Error(text) });
    const [failure] = getProfileLoadReport().failures;
    if (!failure) throw new TypeError("no failure was recorded");
    return failure;
}

describe("the address of a failed resource", () => {
    it.each([
        ["/p/a.json?t=12&sig=s", "/p/a.json?t=12"],
        ["/p/a.json?sig=s&t=12", "/p/a.json?t=12"],
        ["/p/a.json?sig=s", "/p/a.json"],
        ["HTTP 404 for /p/a.json?sig=s (retry?)", "HTTP 404 for /p/a.json (retry?)"],
        ['"/p/a?k=1" then /p/b?k=2, why?', '"/p/a" then /p/b why?'],
        ["why? because /a", "why? because /a"],
        ["/p/a?t=1?sig=s", "/p/a?t=1"],
    ])("%s", (text, expected) => {
        expect(reported(text).url).toBe(expected);
        expect(reported(text).message).toBe(expected);
    });

    it("is read in the time its first characters take", () => {
        const start = performance.now();
        const failure = reported("a" + "/".repeat(3200));
        expect(performance.now() - start).toBeLessThan(200);
        expect(failure.url.length).toBeLessThanOrEqual(2048);
        expect(failure.message.length).toBeLessThanOrEqual(300);
    });
});
