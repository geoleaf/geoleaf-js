import { describe, expect, it } from "vitest";

import { errorMessage, errorName } from "../../src/utils/errors/error-message.js";

describe("errorMessage", () => {
    it("reads the message of an Error", () => {
        expect(errorMessage(new Error("boom"))).toBe("boom");
    });

    it("reads a thrown string as it is", () => {
        expect(errorMessage("plain text")).toBe("plain text");
    });

    it("reads the text message of an object that is not an Error", () => {
        expect(errorMessage({ message: "from another window" })).toBe("from another window");
    });

    it("never throws on what carries no message", () => {
        expect(errorMessage(undefined)).toBe("undefined");
        expect(errorMessage(null)).toBe("null");
        expect(errorMessage(42)).toBe("42");
        expect(errorMessage({ message: 42 })).toBe("[object Object]");
    });
});

describe("errorName", () => {
    it("reads the name of an Error and of a look-alike", () => {
        expect(errorName(new TypeError("x"))).toBe("TypeError");
        expect(errorName({ name: "AbortError" })).toBe("AbortError");
    });

    it("answers undefined when there is no text name", () => {
        expect(errorName(undefined)).toBeUndefined();
        expect(errorName("AbortError")).toBeUndefined();
        expect(errorName({ name: 3 })).toBeUndefined();
    });
});
