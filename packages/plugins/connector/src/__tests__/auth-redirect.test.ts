/**
 * @security An exchange with the authentication server never follows a redirection: a `307` or a
 * `308` would hand the password, the code or the refresh token to the address it names.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthClient, AuthError } from "../auth-client.js";
import { PairAuthClient } from "../auth-pair-client.js";

const URL_LOGIN = "https://auth.host.example/login";
const SECOND_FACTOR = { refusalCode: "second_factor_required" };

let fetchMock: ReturnType<typeof vi.fn>;

/** What `fetch` gives for a redirection it was told not to follow: nothing of it is readable. */
const opaque = () => ({
    ok: false,
    status: 0,
    type: "opaqueredirect",
    headers: new Headers(),
    text: () => Promise.resolve(""),
});

/** The same answer outside a browser, where the status stays readable. */
const plain = () => new Response(null, { status: 307, headers: { location: "https://x.example" } });

beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

/** The mode every request was sent with. */
const modes = () => fetchMock.mock.calls.map((call) => (call[1] as RequestInit).redirect);

describe.each([
    ["as a browser gives it", opaque],
    ["with its status", plain],
])("a redirection, %s", (_name, answer) => {
    beforeEach(() => fetchMock.mockImplementation(async () => answer()));

    it.each([
        ["sign-in", () => AuthClient.login(URL_LOGIN, "alice", "pw-typed")],
        ["pair sign-in", () => PairAuthClient.login(URL_LOGIN, "alice", "pw-typed")],
        [
            "second step",
            () => PairAuthClient.confirm(URL_LOGIN, "challenge", "123456", SECOND_FACTOR as never),
        ],
    ])("%s: fails with a message that names it", async (_step, run) => {
        const err = await (run as () => Promise<unknown>)().then(
            () => null,
            (e: unknown) => e
        );
        expect(err).toBeInstanceOf(AuthError);
        expect((err as AuthError).message).toBe("Redirection refused");
        expect(modes()).toEqual(["manual"]);
        const said = vi.mocked(console.warn).mock.calls.flat().join(" ");
        expect(said).toContain("redirect");
        expect(said).not.toContain("pw-typed");
        expect(said).not.toContain("123456");
    });

    it("a renewal keeps the session: nothing was refused, and nothing was presented elsewhere", async () => {
        expect(await AuthClient.refresh(URL_LOGIN, "token-1")).toEqual({
            verdict: "unavailable",
            reason: "redirect",
        });
        expect(await PairAuthClient.refresh(URL_LOGIN, "refresh-1")).toEqual({
            verdict: "notProcessed",
            reason: "redirect",
        });
        expect(modes()).toEqual(["manual", "manual"]);
    });

    it("a revocation is not confirmed", async () => {
        expect(await PairAuthClient.revoke(URL_LOGIN, "refresh-1")).toBe(false);
        expect(modes()).toEqual(["manual"]);
    });
});

it("an ordinary answer is read as before", async () => {
    fetchMock.mockImplementation(async () =>
        Response.json({
            token: "t",
            expiresIn: 60,
            access_token: "a",
            refresh_token: "r",
            expires_in: 60,
        })
    );
    await expect(AuthClient.login(URL_LOGIN, "u", "p")).resolves.toEqual({
        token: "t",
        expiresIn: 60,
    });
    await expect(PairAuthClient.login(URL_LOGIN, "u", "p")).resolves.toMatchObject({
        kind: "signed-in",
    });
    expect(console.warn).not.toHaveBeenCalled();
});
