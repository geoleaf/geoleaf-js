/**
 * Tests for GeoLeaf.Utils type guards (utils/general/type-guards.ts)
 * Feature-data narrowing helpers.
 */

import { describe, it, expect } from "vitest";
import * as G from "../../src/utils/general/type-guards.js";

describe("utils/general/type-guards", () => {
    describe("asObject", () => {
        it("returns plain objects", () => {
            const o = { a: 1 };
            expect(G.asObject(o)).toBe(o);
        });
        it("rejects null, arrays and primitives", () => {
            expect(G.asObject(null)).toBeNull();
            expect(G.asObject([1, 2])).toBeNull();
            expect(G.asObject("x")).toBeNull();
        });
    });

    describe("asArray", () => {
        it("returns arrays unchanged", () => {
            const a = [1, 2, 3];
            expect(G.asArray(a)).toBe(a);
        });
        it("returns null for non-arrays", () => {
            expect(G.asArray({})).toBeNull();
            expect(G.asArray("ab")).toBeNull();
        });
    });

    describe("isElement", () => {
        /**
         * An element as another window hands it over: its prototype is not this window's
         * `HTMLElement`, so `instanceof` fails, while it IS an element node. happy-dom shares
         * one set of classes between its windows, so the prototype is hidden by a proxy.
         */
        function foreignElement() {
            const el = document.createElement("div");
            return new Proxy(el, { getPrototypeOf: () => Object.prototype });
        }

        it("accepts an element of this window", () => {
            expect(G.isElement(document.createElement("div"))).toBe(true);
        });
        it("accepts an element of another window, which instanceof refuses", () => {
            const el = foreignElement();
            expect(el instanceof HTMLElement).toBe(false);
            expect(G.isElement(el)).toBe(true);
        });
        it("refuses what is not an element", () => {
            expect(G.isElement(document.createTextNode("x"))).toBe(false);
            expect(G.isElement({})).toBe(false);
            expect(G.isElement({ nodeType: 1 })).toBe(false);
            expect(G.isElement(42)).toBe(false);
            expect(G.isElement(null)).toBe(false);
            expect(G.isElement(undefined)).toBe(false);
        });
    });
});
