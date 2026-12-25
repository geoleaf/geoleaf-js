/**
 * A read that carries headers a profile declared does not follow a redirection.
 *
 * The defect: the browser follows a redirection on its own, and replays the request's custom
 * headers at the address it is sent to — another origin included. A source answering `302` to a
 * host nobody named received the key the profile declared for the first one.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    RedirectRefusedError,
    fetchWithDeclaredHeaders,
} from "../../src/kernel/geojson/loader/declared-headers-fetch.js";

const URL_ = "https://api.example/items";
const original = global.fetch;

afterEach(() => {
    global.fetch = original;
});

function answer(partial: Partial<Response>): void {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, type: "basic", ...partial });
}

describe("fetchWithDeclaredHeaders", () => {
    it("🛑 asks the browser not to follow a redirection when headers are declared", async () => {
        answer({});
        await fetchWithDeclaredHeaders(URL_, { "X-Api-Key": "k" });
        expect(global.fetch).toHaveBeenCalledWith(
            URL_,
            expect.objectContaining({ headers: { "X-Api-Key": "k" }, redirect: "manual" })
        );
    });

    it("🛑 refuses a redirected answer, and names the address — never the headers", async () => {
        answer({ ok: false, status: 0, type: "opaqueredirect" });
        const failure = await fetchWithDeclaredHeaders(URL_, { "X-Api-Key": "s3cret" }).catch(
            (err: unknown) => err
        );
        expect(failure).toBeInstanceOf(RedirectRefusedError);
        expect((failure as Error).message).toContain(URL_);
        expect((failure as Error).message).not.toContain("s3cret");
    });

    it("refuses a 3xx answer handed back as such", async () => {
        answer({ ok: false, status: 302 });
        await expect(fetchWithDeclaredHeaders(URL_, { A: "b" })).rejects.toBeInstanceOf(
            RedirectRefusedError
        );
    });

    it("leaves a read without declared headers as it was: redirections are followed", async () => {
        answer({});
        await fetchWithDeclaredHeaders(URL_, {});
        await fetchWithDeclaredHeaders(URL_, undefined);
        for (const call of vi.mocked(global.fetch).mock.calls) {
            expect(call[1] ?? {}).not.toHaveProperty("redirect");
            expect(call[1] ?? {}).not.toHaveProperty("headers");
        }
    });

    it("passes the caller's own options through", async () => {
        answer({});
        const signal = new AbortController().signal;
        await fetchWithDeclaredHeaders(URL_, { A: "b" }, { signal, cache: "no-store" });
        expect(global.fetch).toHaveBeenCalledWith(
            URL_,
            expect.objectContaining({ signal, cache: "no-store", redirect: "manual" })
        );
    });
});
