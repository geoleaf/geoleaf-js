/**
 * auth-renewal.test.ts — a refused token is renewed once per refusal, and no secret comes out:
 * every event and every line of the console is searched for it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPublicApi } from "../public-api.js";
import { registerTransport } from "../transports/transport-registry.js";
import { refusal } from "../transports/library-transport.js";
import { MockTransport } from "../../test-utils/mock-transport.js";
import type { TransportConfig } from "../transports/i-ws-transport.js";

const EVENTS = ["failed", "auth-required", "reconnecting", "disconnected", "connected"];
const api = buildPublicApi();
let out: string[] = [];
const keep = (e: Event): void =>
    void out.push(`${e.type} ${JSON.stringify(e instanceof CustomEvent ? e.detail : null)}`);

/** A server that takes one token, and repeats what it was sent in its refusal. */
class Gate extends MockTransport {
    readonly usesAuth = true;
    readonly seen: string[] = [];
    constructor(public accepted: string) {
        super();
    }
    override connect(config: TransportConfig): Promise<void> {
        const token = config.auth?.type === "jwt" ? config.auth.token : "";
        this.seen.push(token);
        if ([this.accepted].includes(token)) return super.connect(config);
        const error = refusal(config, {
            code: "AUTH_FAILED",
            message: `no to ${token}`,
            transport: "gate",
        });
        this.onError?.(error);
        return Promise.reject(error);
    }
}

function start(gate: Gate, refreshCallback?: () => Promise<string>): Promise<void> {
    registerTransport("gate", () => gate);
    return api.init({
        transport: "gate",
        url: "wss://x",
        auth: { type: "jwt", token: "old-secret", ...(refreshCallback && { refreshCallback }) },
    });
}

beforeEach(() => {
    out = [];
    for (const name of EVENTS) document.addEventListener(`geoleaf:ws:${name}`, keep);
    for (const level of ["log", "warn", "error", "info", "debug"] as const) {
        vi.spyOn(console, level).mockImplementation((...said) => void out.push(said.join(" ")));
    }
});
afterEach(() => {
    api.destroy();
    for (const name of EVENTS) document.removeEventListener(`geoleaf:ws:${name}`, keep);
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe("a refused token", () => {
    it("is renewed once, and the connection goes on", async () => {
        const gate = new Gate("new-secret");
        const renew = vi.fn(() => Promise.resolve("new-secret"));
        await start(gate, renew);
        await vi.waitFor(() => expect(api.state).toBe("connected"));
        expect(gate.seen).toEqual(["old-secret", "new-secret"]);
        expect(renew).toHaveBeenCalledTimes(1);
        expect(out.join()).not.toContain("auth-required");
    });

    it("refused again, fails without asking a third time", async () => {
        const gate = new Gate("another");
        const renew = vi.fn(() => Promise.resolve("new-secret"));
        await start(gate, renew);
        await vi.waitFor(() => expect(api.state).toBe("failed"));
        expect(gate.seen).toHaveLength(2);
        expect(renew).toHaveBeenCalledTimes(1);
        expect(out.join()).toContain("auth-required");
        expect(out.join()).toContain("no to ***");
    });

    it.each([
        ["fails", (): Promise<string> => Promise.reject(new Error("new-secret is down"))],
        ["gives nothing", (): Promise<string> => Promise.resolve("")],
    ])("fails when the renewal %s, without its error", async (_what, renew) => {
        await start(new Gate("another"), renew);
        await vi.waitFor(() => expect(api.state).toBe("failed"));
        expect(out.join()).toContain("could not be renewed");
    });

    it("is renewed again once a connection has held, not when it has just been taken", async () => {
        vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
        const gate = new Gate("t1");
        let n = 0;
        const renew = vi.fn(() => Promise.resolve(`t${++n}`));
        await start(gate, renew);
        await vi.waitFor(() => expect(api.state).toBe("connected"));
        vi.advanceTimersByTime(31_000);
        gate.accepted = "t2";
        gate.onError?.({ code: "AUTH_EXPIRED", message: "expired", transport: "gate" });
        await vi.waitFor(() => expect(api.state).toBe("connected"));
        gate.onError?.({ code: "AUTH_EXPIRED", message: "expired", transport: "gate" });
        await vi.waitFor(() => expect(api.state).toBe("failed"));
        expect(renew).toHaveBeenCalledTimes(2);
    });

    it("opens nothing when the plugin is stopped during the renewal", async () => {
        const gate = new Gate("new-secret");
        let arrive: (token: string) => void = () => undefined;
        await start(gate, () => new Promise<string>((r) => (arrive = r)));
        await vi.waitFor(() => expect(gate.seen).toHaveLength(1));
        api.reconnect();
        expect(gate.seen).toHaveLength(1);
        api.destroy();
        arrive("new-secret");
        await Promise.resolve();
        expect(gate.seen).toHaveLength(1);
    });

    afterEach(() => {
        for (const line of out) expect(line).not.toMatch(/(old|new)-secret/);
    });
});

describe("`native-ws`", () => {
    it("says that it does not use `auth`, without repeating it", async () => {
        vi.stubGlobal("WebSocket", vi.fn(class {}));
        vi.stubGlobal("GeoLeaf", { Log: { warn: (text: string) => void out.push(text) } });
        void api.init({
            transport: "native-ws",
            url: "wss://x",
            auth: { type: "credentials", username: "u", password: "old-secret" },
        });
        await vi.waitFor(() => expect(out.join()).toContain("does not use `auth`"));
        expect(out.join()).not.toContain("old-secret");
        vi.unstubAllGlobals();
    });
});

describe("refusal()", () => {
    it("strikes the name and the password out of what the server answers", () => {
        const auth = { type: "credentials", username: "ada", password: "ada-42" } as const;
        const said = refusal(
            { url: "", auth },
            { code: "AUTH_FAILED", message: "ada/ada-42 refused", transport: "x" }
        ).message;
        expect(said).toBe("***/*** refused");
    });
});
