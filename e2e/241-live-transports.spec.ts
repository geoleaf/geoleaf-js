/**
 * 241 — SOCKET.IO AND MQTT, the two transports `websocket` downloads when they are named. The
 * server is played by the test, on the wire: what the library sends is read byte by byte, and what
 * comes back is what a real server answers. Real servers are for the acceptance of a release.
 *
 * Target: deploy-core (port 8766).
 */
import type { Page, WebSocketRoute } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";

// A worker would answer for the files of the plugin, out of reach of the routes below.
test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const TOKEN = "jeton-perime-51";
const FRESH = "jeton-neuf-52";

interface LiveWin extends Window {
    __got: unknown[][];
    __said: string[];
    GeoLeaf: {
        plugins: { load(id: string): Promise<unknown> };
        Ws: {
            state: string;
            init(config: Record<string, unknown>): Promise<void>;
            subscribe(channel: string, handler: (...args: unknown[]) => void): () => void;
            send(channel: string, payload: unknown): void;
        };
    };
}

/** Opens the page with the plugin; returns the names of its files as they are downloaded. */
async function open(page: Page): Promise<{ files: string[]; out: string[] }> {
    const files: string[] = [];
    const out: string[] = [];
    page.on("request", (r) => {
        const name = /geoleaf-websocket\.([\w-]+)/.exec(r.url())?.[1];
        if (name) files.push(name);
    });
    page.on("console", (m) => out.push(m.text()));
    await page.addInitScript(() => {
        const w = window as unknown as LiveWin;
        w.__got = [];
        w.__said = [];
        for (const name of ["failed", "auth-required", "channel-refused", "disconnected"]) {
            document.addEventListener(`geoleaf:ws:${name}`, (e) =>
                w.__said.push(`${name} ${JSON.stringify((e as CustomEvent).detail)}`)
            );
        }
        document.addEventListener("securitypolicyviolation", (e) =>
            w.__said.push(`csp ${e.blockedURI}`)
        );
        document.addEventListener("geoleaf:app:ready", () => {
            document.documentElement.dataset["ready"] = "1";
        });
    });
    await page.goto("/");
    await page.locator("html[data-ready]").waitFor({ timeout: 30_000 });
    await page.evaluate(() => (window as unknown as LiveWin).GeoLeaf.plugins.load("websocket"));
    return { files, out };
}

const listen = (page: Page, channels: string[]): Promise<void> =>
    page.evaluate((all) => {
        const w = window as unknown as LiveWin;
        for (const one of all) w.GeoLeaf.Ws.subscribe(one, (...a) => w.__got.push([one, ...a]));
    }, channels);
const init = (page: Page, config: Record<string, unknown>, renewed?: string): Promise<void> =>
    page.evaluate(
        ([given, next]) => {
            const auth = given["auth"];
            if (next && auth) Object.assign(auth, { refreshCallback: async () => next });
            const reconnect = { initialDelayMs: 50, maxDelayMs: 200 };
            return (window as unknown as LiveWin).GeoLeaf.Ws.init({ reconnect, ...given });
        },
        [config, renewed] as const
    );
const stateOf = (page: Page) => () =>
    page.evaluate(() => (window as unknown as LiveWin).GeoLeaf.Ws.state);
const got = (page: Page) => () => page.evaluate(() => (window as unknown as LiveWin).__got);
const said = (page: Page) => page.evaluate(() => (window as unknown as LiveWin).__said);

/** A Socket.IO server that takes one token, and repeats the one it refuses. */
function socketIo(ws: WebSocketRoute, accepted: string, sent: string[]): void {
    ws.send('0{"sid":"a","upgrades":[],"pingInterval":25000,"pingTimeout":20000}');
    ws.onMessage((message) => {
        const text = String(message);
        sent.push(text);
        if (!text.startsWith("40")) return;
        const at = text.indexOf("{");
        const space = text.slice(2, at);
        const { token } = JSON.parse(text.slice(at)) as { token?: string };
        if ([accepted].includes(token ?? "")) {
            ws.send(`40${space}{"sid":"b"}`);
            ws.send(`42${space}["levels",{"level":12}]`);
        } else ws.send(`44${space}{"message":"no to ${token}"}`);
    });
}

/** An MQTT 3.1.1 server: one reading per topic asked for, and `secret` refused. */
function mqtt(ws: WebSocketRoute, seen: number[], code = 0): void {
    const publish = (topic: string, text: string): void => {
        const body = Buffer.concat([
            Buffer.from([0, topic.length]),
            Buffer.from(topic),
            Buffer.from(text),
        ]);
        ws.send(Buffer.concat([Buffer.from([0x30, body.length]), body]));
    };
    let pending = Buffer.alloc(0);
    const answer = (packet: Buffer): void => {
        const type = (packet[0] ?? 0) >> 4;
        seen.push(type);
        if (type === 1) ws.send(Buffer.from([0x20, 2, 0, code]));
        if (type !== 8) return;
        const length = packet.readUInt16BE(4);
        const topic = packet.subarray(6, 6 + length).toString();
        const isRefused = topic === "secret";
        ws.send(Buffer.from([0x90, 3, packet[2] ?? 0, packet[3] ?? 0, isRefused ? 0x80 : 0]));
        if (!isRefused) publish(topic.replace("+", "12"), '{"level":3}');
    };
    ws.onMessage((message) => {
        pending = Buffer.concat([pending, Buffer.from(message)]);
        while (pending.length > 1 && pending.length >= 2 + (pending[1] ?? 0)) {
            const end = 2 + (pending[1] ?? 0);
            answer(pending.subarray(0, end));
            pending = pending.subarray(end);
        }
    });
}

test("Socket.IO: a token renewed once, a channel heard, a message sent", async ({ page }) => {
    const sent: string[] = [];
    const addresses: string[] = [];
    await page.routeWebSocket(/live\.example/, (ws) => {
        addresses.push(ws.url());
        socketIo(ws, FRESH, sent);
    });
    const { files, out } = await open(page);
    expect(files).toEqual(["plugin"]);
    await listen(page, ["levels"]);
    const socketIoOptions = { namespace: "/capteurs", path: "/live/socket.io" };
    await init(
        page,
        {
            transport: "socket.io",
            url: "https://live.example",
            auth: { type: "jwt", token: TOKEN },
            socketIo: socketIoOptions,
        },
        FRESH
    );
    await expect.poll(stateOf(page)).toBe("connected");
    await expect.poll(got(page)).toEqual([["levels", { level: 12 }]]);
    await page.evaluate(() =>
        (window as unknown as LiveWin).GeoLeaf.Ws.send("orders", { open: true })
    );
    await expect.poll(() => sent.at(-1)).toBe('42/capteurs,["orders",{"open":true}]');
    expect(addresses).toHaveLength(2);
    // The long-polling start, which a proxy often cuts, is skipped.
    expect(addresses[0]).toMatch(/^wss:\/\/live\.example\/live\/socket\.io\/\?EIO=4&\w+=websocket/);
    expect(files.filter((name) => name === "mqtt")).toEqual([]);
    // What the server repeated is nowhere, nor a policy of the page broken.
    expect([...out, ...(await said(page))].filter((text) => /jeton-|^csp/.test(text))).toEqual([]);
});

test("Socket.IO: refused twice, the connection fails without a loop", async ({ page }) => {
    const sent: string[] = [];
    await page.routeWebSocket(/live\.example/, (ws) => socketIo(ws, "another", sent));
    await open(page);
    const auth = { type: "jwt", token: TOKEN };
    await init(page, { transport: "socket.io", url: "https://live.example", auth }, FRESH);
    await expect.poll(stateOf(page)).toBe("failed");
    expect(sent.filter((text) => text.startsWith("40"))).toHaveLength(2);
    const events = (await said(page)).join("\n");
    expect(events).toContain("auth-required");
    expect(events).toContain("no to ***");
});

test("MQTT: a topic with a wildcard, a refused one, a cut", async ({ page }) => {
    const seen: number[] = [];
    const sockets: WebSocketRoute[] = [];
    await page.routeWebSocket(/broker\.example/, (ws) => {
        sockets.push(ws);
        mqtt(ws, seen);
    });
    const { files } = await open(page);
    await listen(page, ["levels/+", "secret"]);
    await init(page, { transport: "mqtt", url: "wss://broker.example/mqtt" });
    await expect.poll(got(page)).toEqual([["levels/+", { level: 3 }, "levels/12"]]);
    expect(files.filter((name) => name === "socket-io")).toEqual([]);
    await expect.poll(() => said(page)).toHaveLength(1);
    expect((await said(page))[0]).toMatch(/^channel-refused .*"channel":"secret"/);
    expect(await stateOf(page)()).toBe("connected");

    await sockets[0]?.close({ code: 1001 });
    await expect.poll(async () => (await got(page)()).length).toBe(2);
    expect(sockets).toHaveLength(2);
});

test("MQTT: wrong credentials fail at once; a file that did not come is asked again", async ({
    page,
}) => {
    await page.routeWebSocket(/broker\.example/, (ws) => mqtt(ws, [], 5));
    let isCut = true;
    await page.route(/geoleaf-websocket\.mqtt/, (route) => {
        if (!isCut) return route.continue();
        isCut = false;
        return route.abort();
    });
    const { files } = await open(page);
    const auth = { type: "credentials", username: "ada", password: TOKEN };
    await init(page, { transport: "mqtt", url: "wss://broker.example/mqtt", auth });
    await expect.poll(stateOf(page)).toBe("failed");
    expect(files.filter((name) => name === "mqtt").length).toBeGreaterThan(1);
    expect((await said(page)).join()).toMatch(/auth-required.*failed.*AUTH_FAILED/);
});
