/** topic-filter.test.ts — the wildcards of MQTT, as section 4.7 of its standard gives them. */
import { describe, expect, it } from "vitest";
import { covers, decode, encode } from "../transports/topic-filter.js";

describe("covers()", () => {
    it.each([
        ["sport/tennis/player1/#", "sport/tennis/player1", true],
        ["sport/tennis/player1/#", "sport/tennis/player1/score/wimbledon", true],
        ["sport/tennis/player1/#", "sport/tennis/player2", false],
        ["#", "a/b", true],
        ["sport/tennis/+", "sport/tennis/player1", true],
        ["sport/tennis/+", "sport/tennis/player1/ranking", false],
        ["sport/+", "sport", false],
        ["sport/+", "sport/", true],
        ["+/+", "/finance", true],
        ["/+", "/finance", true],
        ["+", "/finance", false],
        ["a/+/c", "a/b/c", true],
        ["a/b", "a/b", true],
        ["a/b", "a/B", false],
        ["#", "$SYS/uptime", false],
        ["+/uptime", "$SYS/uptime", false],
        ["$SYS/#", "$SYS/uptime", true],
        ["$share/group/a/+", "a/b", true],
    ])("%s covers %s: %s", (filter, topic, isCovered) => {
        expect(covers(filter, topic)).toBe(isCovered);
    });
});

describe("decode() and encode()", () => {
    const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

    it("reads JSON, and gives the rest as text", () => {
        expect(decode(bytes('{"level":12}'))).toEqual({ level: 12 });
        expect(decode(bytes("21.5"))).toBe(21.5);
        expect(decode(bytes("on"))).toBe("on");
        expect(decode(bytes('{"level":'))).toBe('{"level":');
        expect(decode(bytes(""))).toBe("");
        expect(() => decode(new Uint8Array([0xff, 0xfe, 0x00]))).not.toThrow();
    });

    it("sends a text as it is, anything else as JSON", () => {
        expect(encode("on")).toBe("on");
        expect(encode({ a: 1 })).toBe('{"a":1}');
        expect(encode(undefined)).toBe("");
    });
});
