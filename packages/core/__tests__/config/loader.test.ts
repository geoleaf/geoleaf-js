/**
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../../src/utils/log/index.js", () => ({
    Log: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

// B.12 — complet par construction (voir coverage-modules-config.test.ts).
vi.mock("../../src/kernel/security/index.js", async (importActual) => ({
    ...(await importActual()),
    Security: {
        validateUrl: vi.fn((url) => url),
    },
}));

import { ConfigLoader } from "../../src/kernel/config/loader.js";
import { httpStatusOf } from "../../src/utils/errors/errors.js";

// Local view: the fakes below are partial Response objects.
const G = global as { fetch?: unknown };

describe("config/loader", () => {
    beforeEach(() => {
        G.fetch = vi.fn();
    });

    afterEach(() => {
        delete G.fetch;
    });

    describe("loadUrl", () => {
        it("returns empty object when url is empty", async () => {
            const result = await ConfigLoader.loadUrl("");
            expect(result).toEqual({});
        });

        it("rejects when fetch fails", async () => {
            G.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 404 }));
            await expect(ConfigLoader.loadUrl("https://example.com/config.json")).rejects.toThrow();
        });

        it("🛑 a refused answer carries its status, and says it in English", async () => {
            G.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 403 }));
            const error = await ConfigLoader.loadUrl("https://example.com/config.json").catch(
                (e) => e
            );
            expect(error.message).toBe("HTTP 403 for https://example.com/config.json");
            expect(error.code).toBe("NETWORK_ERROR");
            expect(error.context).toEqual({ status: 403 });
            expect(httpStatusOf(error)).toBe(403);
        });

        it("an answer that is not JSON has no status — the server did answer 200", async () => {
            G.fetch = vi.fn(() =>
                Promise.resolve({
                    ok: true,
                    status: 200,
                    headers: { get: () => "application/json" },
                    json: () => Promise.reject(new SyntaxError("Unexpected token <")),
                })
            );
            const error = await ConfigLoader.loadUrl("/config.json").catch((e) => e);
            expect(error.message).toBe(
                "[GeoLeaf.Config.Loader] JSON parsing error for /config.json: Unexpected token <"
            );
            expect(httpStatusOf(error)).toBeUndefined();
        });

        it("rejects when response ok but content-type is not application/json (strictContentType)", async () => {
            G.fetch = vi.fn(() =>
                Promise.resolve({
                    ok: true,
                    headers: { get: () => "text/html" },
                    json: () => Promise.resolve({}),
                })
            );
            await expect(ConfigLoader.loadUrl("/config.json")).rejects.toThrow(
                /Invalid Content-Type: expected 'application\/json', received 'text\/html'/
            );
        });

        it("resolves with json when fetch returns application/json", async () => {
            const cfg = { map: { zoom: 10 } };
            G.fetch = vi.fn(() =>
                Promise.resolve({
                    ok: true,
                    headers: { get: () => "application/json" },
                    json: () => Promise.resolve(cfg),
                })
            );
            const result = await ConfigLoader.loadUrl("/config.json");
            expect(result).toEqual(cfg);
        });
    });

    describe("fetchJson", () => {
        it("returns null when url is empty", async () => {
            const result = await ConfigLoader.fetchJson("");
            expect(result).toBeNull();
        });

        it("resolves with json when fetch returns application/json", async () => {
            const data = { key: "value" };
            G.fetch = vi.fn(() =>
                Promise.resolve({
                    ok: true,
                    headers: { get: () => "application/json" },
                    json: () => Promise.resolve(data),
                })
            );
            const result = await ConfigLoader.fetchJson("/data.json");
            expect(result).toEqual(data);
        });
    });
});
