/*!
 * @geoleaf/host-runtime — errorMessage: the plugins' copy equals the core's reader
 * © 2026 Mattieu Pottier — MIT License
 *
 * `errorMessage` is a deliberate COPY of the core's `utils/errors/error-message.ts` (the core
 * does not publish that module). Both run here on the same table of thrown values: the first
 * one they read differently reddens, so a plugin never logs another text than the core would.
 */
import { describe, it, expect } from "vitest";
import { errorMessage } from "../unknown-guards.js";

// Loaded by URL, not by a static import: the original lives outside this package's `rootDir`.
const CORE_READER = new URL("../../../../core/src/utils/errors/error-message.ts", import.meta.url)
    .href;
const core = (await import(/* @vite-ignore */ CORE_READER)) as {
    errorMessage: typeof errorMessage;
};

const listWithMessage: unknown = Object.assign(["a"], { message: "carried by a list" });

const THROWN: Array<[string, unknown, string]> = [
    ["an Error", new Error("boom"), "boom"],
    ["a TypeError", new TypeError("not a function"), "not a function"],
    ["a DOMException", new DOMException("aborted", "AbortError"), "aborted"],
    ["a string", "plain text", "plain text"],
    ["an empty string", "", ""],
    ["undefined", undefined, "undefined"],
    ["null", null, "null"],
    ["a number", 404, "404"],
    ["an object with a text message", { message: "from an object" }, "from an object"],
    ["an object with a numeric message", { message: 12 }, "[object Object]"],
    ["an object without message", { code: 3 }, "[object Object]"],
    ["a list carrying a message", listWithMessage, "carried by a list"],
];

describe("errorMessage — parity with the core's reader", () => {
    it.each(THROWN)("reads %s like the core does", (_name, thrown, expected) => {
        expect(errorMessage(thrown)).toBe(expected);
        expect(errorMessage(thrown)).toBe(core.errorMessage(thrown));
    });
});
