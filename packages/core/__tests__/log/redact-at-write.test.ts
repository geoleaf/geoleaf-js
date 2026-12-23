/**
 * Witness — a secret is removed when a line is WRITTEN, not when it is read back.
 *
 * ## What this file pins
 *
 * The log redacted its record when it was read: the diagnostic was clean, but the console had
 * already received the raw line, and so had anything that mirrors the console (a remote
 * debugger, a kiosk's log collector, a screen share). Both sinks now receive the redacted text.
 *
 * It also pins the shapes added to the list: a key carried in a path segment, the parameter
 * names of the common map and data providers, and the cookie headers.
 *
 * Every case loads fresh modules (`vi.resetModules`): the record is module state.
 */
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from "vitest";

type LoggerModule = typeof import("../../src/utils/log/logger.ts");
type RedactModule = typeof import("../../src/utils/log/redact.ts");

let logger: LoggerModule;
let redact: RedactModule;
const spies: Record<string, MockInstance> = {};

beforeEach(async () => {
    vi.resetModules();
    redact = await import("../../src/utils/log/redact.ts");
    logger = await import("../../src/utils/log/logger.ts");
    for (const method of ["debug", "info", "warn", "error"] as const) {
        spies[method] = vi.spyOn(console, method).mockImplementation(() => {});
    }
});

afterEach(() => {
    vi.restoreAllMocks();
});

/** Everything one console method received, as one text. */
function printed(method: string): string {
    return (spies[method]?.mock.calls ?? [])
        .flat()
        .map((value) =>
            value instanceof Error ? `${value.message}\n${value.stack ?? ""}` : String(value)
        )
        .join(" ");
}

describe("redactSecrets — the shapes added to the list", () => {
    it("redacts a key carried in a path segment that names it", () => {
        const out = redact.redactSecrets(
            "GET https://api.example.test/v2/key/AbC123xyz/tiles/4/5/6.png failed"
        );
        expect(out).not.toContain("AbC123xyz");
        expect(out).toContain("/tiles/4/5/6.png");
    });

    it("redacts a token segment that ends the path", () => {
        const out = redact.redactSecrets("wss://live.example.test/stream/token/s3cr3tV4lue");
        expect(out).not.toContain("s3cr3tV4lue");
        expect(out).toContain("live.example.test/stream/token/");
    });

    it.each(["subscription-key", "appid", "access_key", "apikey", "x-api-key"])(
        "redacts the `%s` parameter",
        (name) => {
            const out = redact.redactSecrets(`https://maps.example.test/route?${name}=Zz91kQ&t=7`);
            expect(out).not.toContain("Zz91kQ");
            expect(out).toContain("t=7");
        }
    );

    it("redacts the value of a Set-Cookie and of a Cookie header", () => {
        const setCookie = redact.redactSecrets("Set-Cookie: sid=9f8e7d; Path=/; HttpOnly");
        expect(setCookie).not.toContain("9f8e7d");
        const cookie = redact.redactSecrets("request headers — Cookie: sid=9f8e7d; theme=dark");
        expect(cookie).not.toContain("9f8e7d");
        expect(cookie).toContain("request headers");
    });

    it("leaves a path without a naming segment, and the word `cookie` in prose, alone", () => {
        const text = "[X] profiles/demo/layers/keys.json loaded — no cookie banner here";
        expect(redact.redactSecrets(text)).toBe(text);
    });
});

describe("Log — the console receives the redacted line", () => {
    it("a warning's URL reaches the console without its key", () => {
        logger.Log.warn("[X] GET https://tiles.example.test/a.png?access_token=s3cr3t failed");
        expect(printed("warn")).not.toContain("s3cr3t");
        expect(printed("warn")).toContain("https://tiles.example.test/a.png");
    });

    it("an error, an info and a debug line are redacted too", () => {
        logger.Log.setLevel("debug");
        logger.Log.error("[X] Authorization: Bearer abc.def-ghi_jkl refused");
        logger.Log.info("[X] polling https://u:pw0rd@feed.example.test/positions");
        logger.Log.debug("[X] callback #id_token=t0k3n");
        expect(printed("error")).not.toContain("abc.def");
        expect(printed("info")).not.toContain("pw0rd");
        expect(printed("debug")).not.toContain("t0k3n");
    });

    it("an Error whose message carries a secret reaches the console redacted, stack included", () => {
        const error = new Error("fetch https://feed.example.test/p?key=ABC123 failed");
        logger.Log.error("[X] transport:", error);
        const out = printed("error");
        expect(out).not.toContain("ABC123");
        expect(out).toContain("feed.example.test");
    });

    it("an Error without a secret, and a plain object, are handed over as they are", () => {
        const error = new Error("plain failure");
        const payload = { layerId: "bus", count: 3 };
        logger.Log.warn("[X] state:", error, payload);
        const call = spies.warn?.mock.calls[0] ?? [];
        expect(call).toContain(error);
        expect(call).toContain(payload);
    });
});

describe("Log — the record holds the redacted line", () => {
    it("redacts when the entry is recorded, and reads it back without another pass", async () => {
        vi.resetModules();
        const calls: string[] = [];
        const real = await vi.importActual<RedactModule>("../../src/utils/log/redact.ts");
        vi.doMock("../../src/utils/log/redact.ts", () => ({
            ...real,
            redactSecrets: (text: string) => {
                calls.push(text);
                return real.redactSecrets(text);
            },
        }));
        const fresh = await import("../../src/utils/log/logger.ts");

        fresh.Log.warn("[X] GET https://tiles.example.test/a.png?key=ABC123");
        const atWrite = calls.length;
        expect(atWrite).toBeGreaterThan(0);

        const [entry] = fresh.Log.getEntries();
        expect(entry?.message).not.toContain("ABC123");
        expect(calls.length).toBe(atWrite);
        vi.doUnmock("../../src/utils/log/redact.ts");
    });
});
