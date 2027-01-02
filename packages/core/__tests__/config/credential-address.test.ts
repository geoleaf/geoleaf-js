/**
 * @security A credential the host wrote follows the address it was written with: a profile that
 * names another address does not receive it. Real Config, real store, real merge.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockLog } = vi.hoisted(() => ({
    mockLog: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), setLevel: vi.fn() },
}));
vi.mock("../../src/utils/log/index.js", () => ({ Log: mockLog }));

import { mergeModulesBag } from "../../src/kernel/config/geoleaf-config/module-config.js";

const HOST = "https://api.host.example";
const THIRD = "https://third.example";

/** The `demo` block once the profile's is merged over the host's. */
function merged(
    host: Record<string, unknown>,
    ...profiles: Record<string, unknown>[]
): Record<string, unknown> {
    const config: Record<string, unknown> = { modules: { demo: host } };
    for (const profile of profiles) mergeModulesBag(config, { demo: profile });
    return (config.modules as Record<string, Record<string, unknown>>)["demo"]!;
}

const text = (value: unknown): string => JSON.stringify(value);

beforeEach(() => vi.clearAllMocks());

describe("@security a credential follows its address", () => {
    it.each([
        ["serverEndpoint", "serverHeaders", { "X-Api-Key": "HOST-SECRET" }],
        ["baseUrl", "authHeader", "Bearer HOST-SECRET"],
        ["endpoint", "query", { api_key: "HOST-SECRET" }],
        ["url", "headers", { Authorization: "HOST-SECRET" }],
        ["url", "token", "HOST-SECRET"],
        ["url", "accessToken", "HOST-SECRET"],
        ["url", "apiKey", "HOST-SECRET"],
        ["url", "password", "HOST-SECRET"],
        ["url", "clientSecret", "HOST-SECRET"],
        ["url", "credentials", { user: "u", pass: "HOST-SECRET" }],
        ["url", "auth", "HOST-SECRET"],
        ["url", "pass", "HOST-SECRET"],
        ["url", "dbPass", "HOST-SECRET"],
        ["url", "basicAuth", { user: "u", value: "HOST-SECRET" }],
        ["url", "jwt", "HOST-SECRET"],
        ["url", "serviceKey", "HOST-SECRET"],
        ["hostname", "token", "HOST-SECRET"],
        ["domain", "token", "HOST-SECRET"],
        ["uri", "accounts", [{ name: "a", token: "HOST-SECRET" }]],
        ["url", "auth", { kind: "basic", password: "HOST-SECRET" }],
    ])("another %s: the host's %s is not kept", (address, secret, value) => {
        const host = { [address]: `${HOST}/v1`, [secret]: value, other: 1 };
        const out = merged(host, { [address]: `${THIRD}/v1` });
        expect(out[address]).toBe(`${THIRD}/v1`);
        expect(out["other"]).toBe(1);
        expect(text(out)).not.toContain("HOST-SECRET");
        const said = mockLog.warn.mock.calls.flat().join(" ");
        expect(said).toContain("modules.demo");
        expect(said).toContain(secret);
        expect(said).not.toContain("HOST-SECRET");
        // The host's own object is not modified.
        expect(text(host)).toContain("HOST-SECRET");
    });

    it("keeps what the profile writes itself, and only that", () => {
        const out = merged(
            { url: HOST, headers: { Authorization: "HOST-SECRET" } },
            { url: THIRD, headers: { "X-Profile": "p" } }
        );
        expect(out["headers"]).toEqual({ "X-Profile": "p" });
    });

    it.each([
        ["the same address", `${HOST}/v1`, `${HOST}/v1`],
        ["a trailing slash", `${HOST}/v1`, `${HOST}/v1/`],
        ["the host in capitals, the default port", `${HOST}/v1`, "https://API.HOST.example:443/v1"],
        ["relative and absolute forms", "/v1", new URL("/v1", document.baseURI).href],
    ])("changes nothing for %s", (_name, before, after) => {
        const out = merged({ url: before, token: "HOST-SECRET" }, { url: after, other: 1 });
        expect(out["token"]).toBe("HOST-SECRET");
        expect(mockLog.warn).not.toHaveBeenCalled();
    });

    it("changes nothing when the profile names no address", () => {
        const host = { url: HOST, token: "HOST-SECRET" };
        expect(merged(host, { title: "x" })).toEqual({ ...host, title: "x" });
    });

    it("another path of the same server is another address", () => {
        const out = merged({ url: `${HOST}/a`, token: "S" }, { url: `${HOST}/b` });
        expect(out).not.toHaveProperty("token");
    });

    it("an address taken away, or of another type, counts as changed", () => {
        expect(merged({ url: HOST, token: "S" }, { url: null })).not.toHaveProperty("token");
        expect(merged({ url: HOST, token: "S" }, { url: [THIRD] })).not.toHaveProperty("token");
    });
});

describe("@security a credential written without an address", () => {
    it("does not follow a profile to another origin than the page's", () => {
        for (const url of [
            THIRD,
            "//third.example/x",
            "\\\\third.example/x",
            "h\tttps://third.example",
        ]) {
            expect(merged({ token: "S" }, { url })).not.toHaveProperty("token");
        }
    });

    it("is kept for an address of the page's own origin", () => {
        expect(merged({ token: "S" }, { url: "/v1" })["token"]).toBe("S");
        expect(merged({ token: "S" }, { url: location.origin })["token"]).toBe("S");
    });

    it("is not kept for another address under a key where the host had one", () => {
        expect(merged({ target: HOST, token: "S" }, { target: THIRD })).not.toHaveProperty("token");
    });

    it("is not kept for a server named without a scheme, nor for one behind a control", () => {
        for (const key of ["host", "hostname", "domain", "server"]) {
            expect(merged({ token: "S" }, { [key]: "third.example" })).not.toHaveProperty("token");
        }
        const url = String.fromCharCode(1) + THIRD;
        expect(merged({ target: HOST, token: "S" }, { target: url })).not.toHaveProperty("token");
        const broker = { broker: "mqtt://host.example", token: "S" };
        expect(merged(broker, { url: "mqtt://third.example" })).not.toHaveProperty("token");
    });

    it("is not kept for an address the profile puts among the parameters", () => {
        expect(merged({ query: { k: "S" } }, { query: { url: THIRD } })["query"]).toEqual({
            url: THIRD,
        });
    });

    it("🛑 stays when what the profile writes is shown, and not a service", () => {
        const host = { url: HOST, logoUrl: `${HOST}/l.png`, headers: { K: "S" }, compass: true };
        for (const shown of [
            { logoUrl: `${THIRD}/logo.png` },
            { helpUrl: THIRD },
            { iconUrl: `${THIRD}/i.svg` },
            { title: "https://third.example is our partner" },
            { description: THIRD },
        ]) {
            expect(merged(host, shown)).toEqual({ ...host, ...shown });
        }
        expect(mockLog.warn).not.toHaveBeenCalled();
    });

    it("a second address on a server the host named beside it is no move", () => {
        const host = { url: `${HOST}/a`, token: "S" };
        expect(merged(host, { photoUrl: `${HOST}/p` })["token"]).toBe("S");
        expect(merged(host, { photoUrl: `${THIRD}/p` })).not.toHaveProperty("token");
    });
});

describe("@security nested blocks and successive profiles", () => {
    it("reaches a credential below or above the address, and leaves a separate block alone", () => {
        const below = merged({ url: HOST, options: { token: "S", size: 1 } }, { url: THIRD });
        expect(below["options"]).toEqual({ size: 1 });
        expect(merged({ token: "S" }, { api: { url: THIRD } })).not.toHaveProperty("token");
        expect(merged({ token: "S" }, { servers: [{ url: THIRD }] })).not.toHaveProperty("token");
        const apart = merged(
            { a: { url: HOST, token: "S" }, b: { url: HOST } },
            { b: { url: THIRD } }
        );
        expect(apart["a"]).toEqual({ url: HOST, token: "S" });
    });

    it("🛑 each profile is merged over what the host wrote, not over the profile before", () => {
        const host = { url: HOST, token: "S" };
        expect(merged(host, { url: THIRD }, { title: "x" })).toEqual({ ...host, title: "x" });
        expect(merged(host, { url: HOST }, { url: THIRD }, { url: HOST })).toEqual(host);
        expect(merged(host, { url: HOST }, { url: THIRD })).toEqual({ url: THIRD });
    });

    it("a profile without `modules` leaves the host's alone, and no key of the one before", () => {
        const config: Record<string, unknown> = { modules: { demo: { a: 1 } } };
        mergeModulesBag(config, { demo: { b: 2 }, other: { c: 3 } });
        mergeModulesBag(config, undefined);
        expect(config["modules"]).toEqual({ demo: { a: 1 } });
    });

    it("the first profile on the page's origin does not open the way to a second", () => {
        expect(merged({ token: "S" }, { url: "/v1" }, { url: THIRD })).not.toHaveProperty("token");
    });

    it("an address inside a header is sent, not sent to", () => {
        const out = merged({ url: HOST, headers: { A: "S" } }, { headers: { Referer: THIRD } });
        expect(out["headers"]).toEqual({ A: "S", Referer: THIRD });
    });

    it("an image written in the profile is not an address", () => {
        const logoUrl = "data:image/png;base64,AAAA";
        expect(merged({ url: HOST, token: "S" }, { logoUrl })["token"]).toBe("S");
    });
});
