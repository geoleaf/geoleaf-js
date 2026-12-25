/**
 * Network read of a join table — the URL check, the credentials, the byte limit, the failures.
 *
 * `fetch` is stubbed: no test reaches a real source.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchTableText, tableAddress } from "../../../src/capabilities/join/table-fetch.js";
import { JoinTableError } from "../../../src/capabilities/join/table-limits.js";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

async function failure(promise: Promise<unknown>): Promise<string | null> {
    try {
        await promise;
    } catch (err) {
        if (err instanceof JoinTableError) return err.failure;
        throw err;
    }
    return null;
}

/** A response whose body streams in chunks, with no `Content-Length`. */
function streamed(chunks: string[]): Response {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
        start(controller) {
            for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
            controller.close();
        },
    });
    return new Response(body, { status: 200 });
}

describe("the table URL", () => {
    it("requests an https URL as given", async () => {
        fetchMock.mockResolvedValue(new Response("x"));
        await fetchTableText("https://example.test/t.csv", 1000);
        expect(fetchMock.mock.calls[0]?.[0]).toBe("https://example.test/t.csv");
    });

    it("requests a relative path on the page's origin", async () => {
        fetchMock.mockResolvedValue(new Response("x"));
        await fetchTableText("data/t.csv", 1000);
        expect(String(fetchMock.mock.calls[0]?.[0]).startsWith(window.location.origin)).toBe(true);
    });

    describe("under an active profile", () => {
        const holder = globalThis as { GeoLeaf?: unknown };
        let before: unknown;

        beforeEach(() => {
            before = holder.GeoLeaf;
            const data = { profilesBasePath: "served/profiles/", activeProfile: "monde" };
            holder.GeoLeaf = {
                Config: { get: (key: string) => (key === "data" ? data : undefined) },
            };
        });

        afterEach(() => {
            holder.GeoLeaf = before;
        });

        it("🛑 reads a relative path from the profile folder, not from the page", async () => {
            fetchMock.mockResolvedValue(new Response("x"));
            await fetchTableText("layers/pays/data/t.csv", 1000);
            expect(fetchMock.mock.calls[0]?.[0]).toBe(
                `${window.location.origin}/served/profiles/monde/layers/pays/data/t.csv`
            );
        });

        it("🛑 the writing of before, `profiles/<this profile>/…`, follows the profile", async () => {
            fetchMock.mockResolvedValue(new Response("x"));
            await fetchTableText("profiles/monde/layers/pays/data/t.csv", 1000);
            expect(fetchMock.mock.calls[0]?.[0]).toBe(
                `${window.location.origin}/served/profiles/monde/layers/pays/data/t.csv`
            );
        });

        it("still reads `profiles/` and another folder from the page", async () => {
            fetchMock.mockResolvedValue(new Response("x"));
            await fetchTableText("profiles/shared/t.csv", 1000);
            expect(fetchMock.mock.calls[0]?.[0]).toBe(
                `${window.location.origin}/profiles/shared/t.csv`
            );
        });

        it("the address a table is kept under names its profile", () => {
            expect(tableAddress("layers/pays/data/t.csv")).toBe(
                "served/profiles/monde/layers/pays/data/t.csv"
            );
            expect(tableAddress("https://example.test/t.csv")).toBe("https://example.test/t.csv");
        });
    });

    it("🛑 refuses javascript:, data:, file:, http:, a protocol-relative host — `url`, no request", async () => {
        for (const url of [
            "javascript:alert(1)",
            "data:text/csv,GEO%0A1",
            "data:image/png;base64,iVBORw0KGgo=",
            "file:///etc/passwd",
            "http://example.test/t.csv",
            "//evil.test/t.csv",
            "",
        ]) {
            expect(await failure(fetchTableText(url, 1000)), url).toBe("url");
        }
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("makes no request for a refused URL", async () => {
        expect(await failure(fetchTableText("javascript:alert(1)", 1000))).toBe("url");
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe("fetchTableText", () => {
    it("🛑 requests without credentials, and with a cancellation signal", async () => {
        fetchMock.mockResolvedValue(new Response("GEO,VAL\n1,2\n"));
        await fetchTableText("https://example.test/t.csv", 1000);
        const [, init] = fetchMock.mock.calls[0]!;
        expect(init?.credentials).toBe("omit");
        expect(init?.signal).toBeInstanceOf(AbortSignal);
        expect(init?.headers).toBeUndefined();
    });

    it("returns the text, a UTF-8 BOM dropped", async () => {
        fetchMock.mockResolvedValue(new Response("\uFEFFGEO;VAL\nÎle;2\n"));
        expect(await fetchTableText("https://example.test/t.csv", 1000)).toBe("GEO;VAL\nÎle;2\n");
    });

    it("refuses a declared Content-Length over the limit before reading — `limit`", async () => {
        const response = new Response("x", { headers: { "content-length": "5000" } });
        const read = vi.spyOn(response, "arrayBuffer");
        fetchMock.mockResolvedValue(response);
        expect(await failure(fetchTableText("https://example.test/t.csv", 1000))).toBe("limit");
        expect(read).not.toHaveBeenCalled();
    });

    it("🛑 cuts a stream with no Content-Length once past the limit — `limit`", async () => {
        fetchMock.mockResolvedValue(streamed(["a".repeat(600), "b".repeat(600), "c".repeat(600)]));
        expect(await failure(fetchTableText("https://example.test/t.csv", 1000))).toBe("limit");
    });

    it("🛑 a lying Content-Length does not get around the limit", async () => {
        const response = streamed(["a".repeat(800), "b".repeat(800)]);
        response.headers.set("content-length", "10");
        fetchMock.mockResolvedValue(response);
        expect(await failure(fetchTableText("https://example.test/t.csv", 1000))).toBe("limit");
    });

    it("accepts a stream exactly at the limit", async () => {
        fetchMock.mockResolvedValue(streamed(["a".repeat(500), "b".repeat(500)]));
        expect((await fetchTableText("https://example.test/t.csv", 1000)).length).toBe(1000);
    });

    it("names a non-success status — `http-status`", async () => {
        fetchMock.mockResolvedValue(new Response("nope", { status: 404 }));
        expect(await failure(fetchTableText("https://example.test/t.csv", 1000))).toBe(
            "http-status"
        );
    });

    it("names a refused request — `network` (a missing CORS header lands here too)", async () => {
        fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
        expect(await failure(fetchTableText("https://example.test/t.csv", 1000))).toBe("network");
    });

    it("aborts a table that does not arrive — `network`", async () => {
        vi.useFakeTimers();
        fetchMock.mockImplementation(
            (_url, init) =>
                new Promise((_resolve, reject) => {
                    init?.signal?.addEventListener("abort", () =>
                        reject(new DOMException("aborted", "AbortError"))
                    );
                })
        );
        const pending = failure(fetchTableText("https://example.test/t.csv", 1000, 5000));
        await vi.advanceTimersByTimeAsync(5000);
        expect(await pending).toBe("network");
    });
});
