/**
 * @tests utils/log/redact — objects handed to the console
 *
 * A string and an `Error` were redacted on their way to the console; an object was handed over
 * as it was, secret included. A basemap definition logged at debug level carried its tile
 * address, key and all.
 */
import { describe, expect, it } from "vitest";

import { redactLogArgs } from "../../src/utils/log/redact.js";

describe("redactLogArgs — an object that carries a secret", () => {
    it("🛑 hands over a copy without the key of an address, whatever the depth", () => {
        const basemaps = {
            sat: { id: "sat", url: "https://tiles.example/{z}/{x}/{y}.png?key=SECRET123" },
        };
        const [, out] = redactLogArgs(["All basemaps:", basemaps]);
        expect(JSON.stringify(out)).not.toContain("SECRET123");
        expect((out as typeof basemaps).sat.id).toBe("sat");
        // The caller's object is not written to.
        expect(basemaps.sat.url).toContain("SECRET123");
    });

    it("🛑 redacts a member whose name says secret, and an Authorization header", () => {
        const [out] = redactLogArgs([
            { headers: { Authorization: "Bearer abc.def.ghi" }, password: "hunter2", n: 3 },
        ]);
        const text = JSON.stringify(out);
        expect(text).not.toContain("abc.def.ghi");
        expect(text).not.toContain("hunter2");
        expect((out as { n: number }).n).toBe(3);
    });

    it("redacts inside an array as well", () => {
        const [out] = redactLogArgs([["https://a.example/t?token=T0K3N"]]);
        expect(JSON.stringify(out)).not.toContain("T0K3N");
        expect(Array.isArray(out)).toBe(true);
    });

    it("hands over the SAME object when it carries no secret", () => {
        const plain = { id: "sat", zoom: 4, nested: { ok: true } };
        expect(redactLogArgs([plain])[0]).toBe(plain);
    });

    it("leaves alone what is not a plain object or an array", () => {
        const map = new Map([["k", "https://a.example/t?token=T0K3N"]]);
        const node = { self: null as unknown };
        node.self = node; // a cycle cannot be serialised
        expect(redactLogArgs([map])[0]).toBe(map);
        expect(redactLogArgs([node])[0]).toBe(node);
    });
});
