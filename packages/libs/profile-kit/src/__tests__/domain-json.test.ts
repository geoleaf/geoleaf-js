// @vitest-environment node
/*!
 * @geoleaf/profile-kit — untrusted JSON entering the draft
 * © 2026 Mattieu Pottier — MIT License
 */
import { runInNewContext } from "node:vm";

import { describe, expect, it } from "vitest";

import { isJsonObject, isUnsafeKey, sanitizeJson, sanitizeParsed } from "../index.js";

describe("sanitizeJson — prototype pollution", () => {
    it("drops __proto__, constructor and prototype at every level", () => {
        // Through JSON.parse: an object literal would set the prototype, never an own key.
        const hostile = JSON.parse(
            '{"a":1,"__proto__":{"polluted":true},"b":{"constructor":{"prototype":{"x":1}},"c":[{"__proto__":{"y":1}}]}}'
        ) as unknown;
        const clean = sanitizeJson(hostile);
        expect(clean).toEqual({ a: 1, b: { c: [{}] } });
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
        expect(Object.getPrototypeOf(clean)).toBe(Object.prototype);
    });

    it("keeps every other key, and shares nothing with the input", () => {
        const input = { label: "x", nested: { list: [1, "two", null, true] } };
        const clean = sanitizeJson(input);
        expect(clean).toEqual(input);
        expect(clean).not.toBe(input);
        expect((clean as { nested: unknown }).nested).not.toBe(input.nested);
    });

    it("drops what JSON cannot carry, as JSON.stringify does", () => {
        const input = {
            f: () => 1,
            u: undefined,
            n: Number.NaN,
            d: new Date(0),
            list: [undefined, Infinity],
        };
        expect(sanitizeJson(input)).toEqual({ list: [null, null] });
        expect(sanitizeJson(undefined)).toBeUndefined();
        expect(sanitizeJson(new Map())).toBeUndefined();
    });

    it("accepts an object of another realm — what IndexedDB or postMessage hands back", () => {
        const foreign = runInNewContext('({ id: "x", list: [{ k: 1 }] })') as unknown;
        expect(Object.getPrototypeOf(foreign)).not.toBe(Object.prototype);
        expect(sanitizeJson(foreign)).toEqual({ id: "x", list: [{ k: 1 }] });
    });

    it("refuses a class instance, of this realm or another", () => {
        class Box {
            k = 1;
        }
        expect(sanitizeJson(new Box())).toBeUndefined();
        expect(
            sanitizeJson(runInNewContext("new (class { constructor() { this.k = 1; } })()"))
        ).toBeUndefined();
        expect(sanitizeJson(runInNewContext("new Map()"))).toBeUndefined();
    });

    it("accepts a prototype-less object", () => {
        const bare = Object.create(null) as Record<string, unknown>;
        bare["k"] = "v";
        expect(sanitizeJson(bare)).toEqual({ k: "v" });
    });
});

describe("isJsonObject", () => {
    it("is true for objects only", () => {
        expect(isJsonObject({})).toBe(true);
        expect(isJsonObject([])).toBe(false);
        expect(isJsonObject(null)).toBe(false);
        expect(isJsonObject("x")).toBe(false);
        expect(isJsonObject(undefined)).toBe(false);
    });
});

describe("isUnsafeKey", () => {
    it("names the three keys, and only them", () => {
        expect(["__proto__", "constructor", "prototype"].every(isUnsafeKey)).toBe(true);
        expect(isUnsafeKey("proto")).toBe(false);
        expect(isUnsafeKey("Constructor")).toBe(false);
    });
});

describe("sanitizeParsed — the same rules, in place", () => {
    it.each([
        '{"a":1,"__proto__":{"x":1},"b":{"constructor":{"y":2},"c":[{"prototype":0,"d":null}]}}',
        '{"n":1e999,"list":[1e999,-1e999,0],"deep":{"n":1e999}}',
        '[[],{},[[{"__proto__":1}]],"x",true,null]',
        "1e999",
        '"text"',
    ])("cleans %s as sanitizeJson does", (text) => {
        expect(sanitizeParsed(JSON.parse(text))).toStrictEqual(sanitizeJson(JSON.parse(text)));
    });

    it("copies an object only when a key has to go", () => {
        const parsed = JSON.parse('{"in":{"__proto__":{"polluted":true},"kept":1},"as":{"b":2}}');
        const { in: hostile, as: plain } = parsed;
        const clean = sanitizeParsed(parsed) as typeof parsed;
        expect(clean).toBe(parsed);
        expect(clean.as).toBe(plain);
        expect(clean.in).not.toBe(hostile);
        expect(Object.keys(clean.in)).toEqual(["kept"]);
        expect(clean.in.polluted).toBeUndefined();
    });
});
