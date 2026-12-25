/**
 * `websocket` and `position-share`, played against a server that exists.
 *
 * ## What nothing showed
 *
 * `12-websocket.spec.ts` replaces `window.WebSocket` by a fake, and the position-share specs
 * answer the collector from a route: no socket is opened, no TLS is negotiated, the page's
 * Content-Security-Policy judges nothing (a routed request is answered before it leaves), and a
 * "server drop" is a method called on the fake. Three things were therefore never seen on the
 * shipped bundle: the `connect-src` of the deliverable letting a `wss:` and an `https:` address
 * through, a reconnection after the server really hung up, and a stop that the server can see.
 *
 * ## What the spec does
 *
 * Each test starts a throwaway receiver inside the test process — an `https` server on a free
 * port, with a certificate made at run time, that also speaks the WebSocket protocol on its
 * `upgrade` — and plays the `full` deliverable against it:
 *
 *   1. `websocket`: the live layer of the reference profile is re-declared as fed by a channel;
 *      the page connects in `wss://`, the server emits a feature and the layer holds it; the
 *      server hangs up, the page comes back alone and receives again; `destroy()` closes the
 *      connection on the server's side and nothing comes back.
 *   2. `position-share` over `http`: the emulated position reaches the server as the wire format
 *      promises; the server drops what it is sent, then answers again, and the sharing resumes;
 *      `stop()` ends it.
 *   3. `position-share` over the `websocket` transport: the same, carried by the real channel.
 *
 * The plugin `websocket` is not configured by a profile: its address is handed to
 * `GeoLeaf.Ws.init()` by the host, which the test stands for. Everything a profile CAN say is
 * laid on the served bundle, never in `profiles/`.
 *
 * Run after the deploy is rebuilt (`npm run build:deploy`).
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import https from "node:https";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import type { Duplex } from "node:stream";
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { LayersApi, PluginsApi, Win } from "./helpers/page-api.js";
import {
    bundleLayer,
    layerWith,
    positionInExtent,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";
import type { LayerConfig, ProfileBundle } from "./helpers/reference-profile.js";

/** The layer the profile reads live: the one a channel can feed. */
const LIVE = layerWith({ live: true }, "une couche lue en direct");
/** The property the live layer identifies its features by, as the profile declares it. */
const LIVE_ID = LIVE.data?.realtime?.idField;

/** Three places of the profile's extent, far enough apart to be told from one another. */
const FIRST = positionInExtent(0.4, 0.5);
const SECOND = positionInExtent(0.6, 0.5);
const THIRD = positionInExtent(0.5, 0.7);

/** The channel the live layer listens to, and the one the positions leave on. */
const SIGHTINGS = "e2e.sightings";
const POSITIONS = "e2e.positions";

/** Cadence of the sharing: short, so that a cut and a stop are seen within a test. */
const INTERVAL_MS = 300;
/**
 * The only fixed wait of the spec: how long « nothing comes any more » is watched. Several
 * emission intervals, and several times the longest reconnection delay handed to `init()`.
 */
const QUIET_MS = 1500;
/** The backoff handed to `init()`: `maxDelayMs` is well under {@link QUIET_MS}. */
const RECONNECT = { initialDelayMs: 100, maxDelayMs: 300, maxRetries: 5 };

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    permissions: ["geolocation"],
    geolocation: { latitude: FIRST.lat, longitude: FIRST.lng },
});

// ── The receiver ─────────────────────────────────────────────────────────────────────────

/** The value RFC 6455 has a server append to the client's key before hashing it. */
const WS_ACCEPT_SUFFIX = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const OP_TEXT = 0x1;
const OP_CLOSE = 0x8;

/** A frame the page sent on the socket, once unmasked. */
interface ClientFrame {
    opcode: number;
    payload: Buffer;
}

/** What the plugin writes on the wire: a channel and its payload. */
interface ChannelMessage {
    channel?: string;
    payload?: unknown;
}

/**
 * A certificate for `localhost`, made now and kept in memory: the key is written to a temporary
 * folder by `openssl`, read, and the folder removed. No key ever lives in the repository.
 */
function throwawayCertificate(): { key: Buffer; cert: Buffer } {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "geoleaf-e2e-tls-"));
    try {
        const key = path.join(dir, "key.pem");
        const cert = path.join(dir, "cert.pem");
        execFileSync(
            "openssl",
            [
                ...["req", "-x509", "-nodes", "-days", "1", "-subj", "/CN=localhost"],
                ...["-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1"],
                ...["-addext", "subjectAltName=DNS:localhost"],
                ...["-keyout", key, "-out", cert],
            ],
            { stdio: "ignore" }
        );
        return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/** Takes the complete frames out of what a socket has received so far. */
function takeFrames(pending: Buffer): { frames: ClientFrame[]; rest: Buffer } {
    const frames: ClientFrame[] = [];
    let at = 0;
    for (;;) {
        if (pending.length - at < 2) break;
        const opcode = pending.readUInt8(at) & 0x0f;
        const second = pending.readUInt8(at + 1);
        const masked = (second & 0x80) !== 0;
        let length = second & 0x7f;
        let head = 2;
        if (length === 126) {
            if (pending.length - at < 4) break;
            length = pending.readUInt16BE(at + 2);
            head = 4;
        } else if (length === 127) {
            if (pending.length - at < 10) break;
            length = Number(pending.readBigUInt64BE(at + 2));
            head = 10;
        }
        const maskAt = at + head;
        const bodyAt = maskAt + (masked ? 4 : 0);
        if (pending.length < bodyAt + length) break;
        const payload = Buffer.from(pending.subarray(bodyAt, bodyAt + length));
        if (masked) {
            for (let i = 0; i < payload.length; i++) {
                payload.writeUInt8(payload.readUInt8(i) ^ pending.readUInt8(maskAt + (i % 4)), i);
            }
        }
        frames.push({ opcode, payload });
        at = bodyAt + length;
    }
    return { frames, rest: pending.subarray(at) };
}

/** One unmasked frame, as a server writes it. */
function frame(opcode: number, payload: Buffer): Buffer {
    const first = 0x80 | opcode;
    if (payload.length < 126) {
        return Buffer.concat([Buffer.from([first, payload.length]), payload]);
    }
    const head = Buffer.alloc(4);
    head.writeUInt8(first, 0);
    head.writeUInt8(126, 1);
    head.writeUInt16BE(payload.length, 2);
    return Buffer.concat([head, payload]);
}

/**
 * The throwaway server of a test: it receives the positions posted to it, and holds the
 * WebSocket connections the page opens.
 */
class Receiver {
    /** WebSocket handshakes completed since the start. */
    connections = 0;
    /** Close codes the page sent: a connection the page closed itself says goodbye. */
    readonly goodbyes: number[] = [];
    /** Channel messages the page sent on a socket. */
    readonly messages: ChannelMessage[] = [];
    /** Bodies of the positions posted and answered. */
    readonly posts: unknown[] = [];
    /** Requests dropped without an answer while {@link cut} was set. */
    dropped = 0;
    /** While set, every HTTP request is hung up on before any answer. */
    cut = false;

    private readonly _sockets = new Set<Duplex>();

    private constructor(private readonly _server: https.Server) {
        _server.on("request", (req, res) => this._onRequest(req, res));
        _server.on("upgrade", (req, socket) => this._onUpgrade(req, socket));
    }

    /** Starts a receiver on a free port. */
    static async start(): Promise<Receiver> {
        const server = https.createServer(throwawayCertificate());
        const receiver = new Receiver(server);
        await new Promise<void>((resolve) => server.listen(0, "localhost", resolve));
        return receiver;
    }

    private get _port(): number {
        return (this._server.address() as AddressInfo).port;
    }

    /** Where a position is posted. */
    get endpoint(): string {
        return `https://localhost:${this._port}/positions`;
    }

    /** Where the channel is opened. */
    get channelUrl(): string {
        return `wss://localhost:${this._port}/live`;
    }

    /** Sockets open right now. */
    get open(): number {
        return this._sockets.size;
    }

    /** Sends a channel message to every open socket; returns how many received it. */
    emit(message: ChannelMessage): number {
        const bytes = frame(OP_TEXT, Buffer.from(JSON.stringify(message), "utf8"));
        for (const socket of this._sockets) socket.write(bytes);
        return this._sockets.size;
    }

    /** Hangs up on every socket, without a closing frame: what a server that falls does. */
    hangUp(): void {
        for (const socket of this._sockets) socket.destroy();
    }

    /** Stops the server and everything it holds. */
    async stop(): Promise<void> {
        this.hangUp();
        this._server.closeAllConnections();
        await new Promise<void>((resolve) => this._server.close(() => resolve()));
    }

    private _onRequest(req: IncomingMessage, res: ServerResponse): void {
        if (this.cut) {
            this.dropped += 1;
            req.socket.destroy();
            return;
        }
        // The page is another origin: without these a browser hides the answer from it.
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Headers", "*");
        if (req.method !== "POST") {
            res.writeHead(204).end();
            return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
            this.posts.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
            res.writeHead(204).end();
        });
    }

    private _onUpgrade(req: IncomingMessage, socket: Duplex): void {
        const accept = createHash("sha1")
            .update(`${req.headers["sec-websocket-key"]}${WS_ACCEPT_SUFFIX}`)
            .digest("base64");
        socket.write(
            "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
                `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
        );
        this.connections += 1;
        this._sockets.add(socket);
        let pending: Buffer = Buffer.alloc(0);
        socket.on("data", (chunk: Buffer) => {
            const taken = takeFrames(Buffer.concat([pending, chunk]));
            pending = taken.rest;
            for (const received of taken.frames) this._onFrame(socket, received);
        });
        socket.on("close", () => this._sockets.delete(socket));
        // A socket the page abandons resets: the close above is all there is to say.
        socket.on("error", () => undefined);
    }

    private _onFrame(socket: Duplex, received: ClientFrame): void {
        if (received.opcode === OP_TEXT) {
            this.messages.push(JSON.parse(received.payload.toString("utf8")) as ChannelMessage);
        } else if (received.opcode === OP_CLOSE) {
            this.goodbyes.push(received.payload.length >= 2 ? received.payload.readUInt16BE(0) : 0);
            socket.end(frame(OP_CLOSE, received.payload.subarray(0, 2)));
        }
    }
}

// ── The page ─────────────────────────────────────────────────────────────────────────────

/** A position as the built-in transports write it on the wire. */
interface WirePosition {
    clientId?: unknown;
    lat?: unknown;
    lng?: unknown;
    timestamp?: unknown;
}

/** The members of `GeoLeaf` this spec calls. */
interface Api extends PluginsApi, LayersApi {
    Ws: {
        state: string;
        init(config: {
            transport: string;
            url: string;
            reconnect: typeof RECONNECT;
            queueOnDisconnect: boolean;
        }): Promise<void>;
        destroy(): void;
        getSubscriptions(): string[];
    };
    PositionShare: { start(): boolean; stop(): void; isEmitting(): boolean };
}

/** `window`, with the namespace and what the probes lay on it. */
type ProbedWin = Win<Api> & {
    /** Names of the `geoleaf:ws:*` events heard, in order. */
    __wsHeard: string[];
    /** What the page's Content-Security-Policy refused: directive and address. */
    __cspRefused: string[];
};

/** Records the connection events and the refusals of the page's policy, before any script. */
async function installProbes(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const w = window as ProbedWin;
        w.__wsHeard = [];
        w.__cspRefused = [];
        for (const name of ["connected", "disconnected", "reconnecting", "failed"]) {
            document.addEventListener(`geoleaf:ws:${name}`, () => w.__wsHeard.push(name));
        }
        document.addEventListener("securitypolicyviolation", (e) => {
            w.__cspRefused.push(`${e.violatedDirective} ${e.blockedURI}`);
        });
    });
}

/** Boots the deliverable on the reference profile as `rewrite` leaves it. */
async function bootWith(
    page: Page,
    context: BrowserContext,
    rewrite: (bundle: ProfileBundle) => void
): Promise<void> {
    const witness = await rewriteBundle(context, rewrite);
    await installProbes(page);
    await installSignals(page);
    await bootPage(page);
    expect(witness.served, "la retouche du profil n'a pas mordu").toBeGreaterThan(0);
}

/** Loads plugins the way a host that uses them would. */
async function load(page: Page, ...ids: string[]): Promise<void> {
    await page.evaluate(
        (wanted) => Promise.all(wanted.map((id) => (window as ProbedWin).GeoLeaf.plugins.load(id))),
        ids
    );
}

/**
 * `GeoLeaf.Ws.init()` on the receiver's address, as the host would call it.
 *
 * `init()` settles without rejecting when the first attempt is refused — the reconnection takes
 * over — so the state is read after it, with what the page's policy refused: the assertion then
 * says why the page could not connect.
 */
async function connect(page: Page, receiver: Receiver): Promise<void> {
    const outcome = await page.evaluate(
        async ({ url, reconnect }) => {
            const w = window as ProbedWin;
            await w.GeoLeaf.Ws.init({
                transport: "native-ws",
                url,
                reconnect,
                // A position is perishable: nothing is replayed after a cut.
                queueOnDisconnect: false,
            });
            return [w.GeoLeaf.Ws.state, ...w.__cspRefused].join(" | ");
        },
        { url: receiver.channelUrl, reconnect: RECONNECT }
    );
    expect(outcome, "la page livrée n'a pas pu ouvrir le canal vers un serveur réel").toBe(
        "connected"
    );
    expect(receiver.connections, "le serveur n'a pas vu la connexion que la page annonce").toBe(1);
}

/** What the page's policy refused so far. */
function refusedByPolicy(page: Page): Promise<string[]> {
    return page.evaluate(() => (window as ProbedWin).__cspRefused);
}

/** A feature collection of one point, identified the way the live layer reads it. */
function sighting(id: string, at: { lat: number; lng: number }): object {
    return {
        type: "FeatureCollection",
        features: [
            {
                type: "Feature",
                id,
                properties: LIVE_ID ? { [LIVE_ID]: id } : {},
                geometry: { type: "Point", coordinates: [at.lng, at.lat] },
            },
        ],
    };
}

/** Whether the live layer holds the feature `id`. */
function layerHolds(page: Page, id: string): Promise<boolean> {
    return page.evaluate(
        ({ layerId, featureId }) =>
            (window as ProbedWin).GeoLeaf.Layers.getFeatureById(layerId, featureId) !== null,
        { layerId: LIVE.id, featureId: id }
    );
}

/** The positions among `bodies` that were taken at `at`. */
function takenAt(bodies: unknown[], at: { lat: number; lng: number }): WirePosition[] {
    return (bodies as WirePosition[]).filter(
        (p) =>
            typeof p.lat === "number" &&
            typeof p.lng === "number" &&
            Math.abs(p.lat - at.lat) < 1e-4 &&
            Math.abs(p.lng - at.lng) < 1e-4
    );
}

/** The positions the page sent on the channel. */
function sentOnChannel(receiver: Receiver): unknown[] {
    return receiver.messages.filter((m) => m.channel === POSITIONS).map((m) => m.payload);
}

/** The `position-share` block common to the two sharing tests. */
function sharing(block: Record<string, unknown>): Record<string, unknown> {
    return {
        enabled: true,
        // The plugin reads the browser's geolocation itself: no control to click.
        positionSource: "watch",
        intervalMs: INTERVAL_MS,
        // Every cycle emits: a stream that stops is then seen to stop.
        minDistanceM: 0,
        showMessages: false,
        ...block,
    };
}

let receiver: Receiver;

test.beforeEach(async () => {
    receiver = await Receiver.start();
});

test.afterEach(async () => {
    await receiver.stop();
});

test.describe("156-real-transport-round-trip", () => {
    test("websocket : le canal réel alimente la couche, se rétablit après une coupure et se ferme à l'arrêt", async ({
        page,
        context,
    }) => {
        await bootWith(page, context, (bundle) => {
            const config: LayerConfig = bundleLayer(bundle, LIVE);
            config.data = {
                ...config.data,
                realtime: {
                    ...config.data?.realtime,
                    enabled: true,
                    source: "websocket",
                    channel: SIGHTINGS,
                } as NonNullable<LayerConfig["data"]>["realtime"],
            };
            bundle.themes.defaultTheme = themeShowing(LIVE.id).id;
        });
        // The profile now declares a channel feed: the application preloaded the transport and
        // the layer subscribed, before any connection exists.
        await expect
            .poll(() => page.evaluate(() => (window as ProbedWin).GeoLeaf.Ws.getSubscriptions()), {
                message: "la couche en direct ne s'est pas abonnée au canal que le profil nomme",
            })
            .toContain(SIGHTINGS);

        await connect(page, receiver);
        expect(await refusedByPolicy(page), "la politique livrée a refusé une adresse").toEqual([]);

        // The server speaks, the layer holds what it said.
        expect(receiver.emit({ channel: SIGHTINGS, payload: sighting("first", FIRST) })).toBe(1);
        await expect
            .poll(() => layerHolds(page, "first"), {
                message: "le message du serveur n'est pas devenu une entité de la couche",
            })
            .toBe(true);

        // The server falls: the page comes back alone, and hears again.
        receiver.hangUp();
        await expect
            .poll(() => receiver.connections, {
                message: "la page ne s'est pas reconnectée après la coupure du serveur",
            })
            .toBe(2);
        await page.waitForFunction(() => (window as ProbedWin).GeoLeaf.Ws.state === "connected");
        const heard = await page.evaluate(() => (window as ProbedWin).__wsHeard);
        expect(heard).toEqual(["connected", "disconnected", "reconnecting", "connected"]);
        expect(receiver.emit({ channel: SIGHTINGS, payload: sighting("second", SECOND) })).toBe(1);
        await expect
            .poll(() => layerHolds(page, "second"), {
                message: "après la reconnexion, la couche n'entend plus le canal",
            })
            .toBe(true);

        // The stop: the server sees the connection closed by the page, and no other follows.
        await page.evaluate(() => (window as ProbedWin).GeoLeaf.Ws.destroy());
        await expect
            .poll(() => receiver.open, { message: "l'arrêt n'a pas fermé la connexion" })
            .toBe(0);
        expect(receiver.goodbyes, "la page n'a pas fermé la connexion elle-même").toEqual([1000]);
        // Fixed wait, on purpose: an absence is only seen by watching for it.
        await page.waitForTimeout(QUIET_MS);
        expect(receiver.connections, "une reconnexion a suivi l'arrêt").toBe(2);
    });

    test("position-share en http : la position émulée arrive au serveur, reprend après une coupure et cesse à l'arrêt", async ({
        page,
        context,
    }) => {
        await bootWith(page, context, (bundle) => {
            bundle.modules["position-share"] = sharing({
                mode: "auto",
                transport: "http",
                endpoint: receiver.endpoint,
            });
        });

        // The sharing starts with the boot, and the server receives what the wire promises.
        await expect
            .poll(() => takenAt(receiver.posts, FIRST).length, {
                message: "aucune position n'est arrivée au serveur réel",
                timeout: 20_000,
            })
            .toBeGreaterThan(0);
        expect(await refusedByPolicy(page), "la politique livrée a refusé une adresse").toEqual([]);
        const sample = takenAt(receiver.posts, FIRST)[0];
        expect(typeof sample?.timestamp).toBe("number");
        expect(String(sample?.clientId)).toMatch(/^loc:/);

        // The server hangs up on everything, then answers again: the sharing went on.
        receiver.cut = true;
        await expect
            .poll(() => receiver.dropped, { message: "aucun envoi n'a rencontré la coupure" })
            .toBeGreaterThan(0);
        receiver.cut = false;
        await context.setGeolocation({ latitude: SECOND.lat, longitude: SECOND.lng });
        await expect
            .poll(() => takenAt(receiver.posts, SECOND).length, {
                message: "après la coupure, la position suivante n'est pas arrivée",
            })
            .toBeGreaterThan(0);

        // The stop. A sample may be in flight when it falls: one request of the page's own,
        // answered, lets it land before the count is taken.
        await page.evaluate(async (url) => {
            (window as ProbedWin).GeoLeaf.PositionShare.stop();
            await fetch(url, { method: "OPTIONS" });
        }, receiver.endpoint);
        const before = receiver.posts.length;
        await context.setGeolocation({ latitude: THIRD.lat, longitude: THIRD.lng });
        // Fixed wait, on purpose: an absence is only seen by watching for it.
        await page.waitForTimeout(QUIET_MS);
        expect(receiver.posts.length, "une position est partie après l'arrêt").toBe(before);
    });

    test("position-share sur le canal : la position passe par la connexion réelle, reprend après une coupure et cesse à l'arrêt", async ({
        page,
        context,
    }) => {
        await bootWith(page, context, (bundle) => {
            bundle.modules["position-share"] = sharing({
                mode: "manual",
                transport: "websocket",
                channel: POSITIONS,
            });
        });
        await load(page, "websocket", "position-share");
        // The plugin never opens the channel: the host does, then starts the sharing.
        await connect(page, receiver);
        const started = await page.evaluate(() =>
            (window as ProbedWin).GeoLeaf.PositionShare.start()
        );
        expect(started, "le partage a refusé de démarrer sur un canal connecté").toBe(true);

        await expect
            .poll(() => takenAt(sentOnChannel(receiver), FIRST).length, {
                message: "aucune position n'est arrivée par le canal",
                timeout: 20_000,
            })
            .toBeGreaterThan(0);

        // The server falls: the channel comes back, and the positions with it.
        receiver.hangUp();
        await expect
            .poll(() => receiver.connections, {
                message: "le canal ne s'est pas rétabli après la coupure du serveur",
            })
            .toBe(2);
        await context.setGeolocation({ latitude: SECOND.lat, longitude: SECOND.lng });
        await expect
            .poll(() => takenAt(sentOnChannel(receiver), SECOND).length, {
                message: "après la coupure, la position suivante n'est pas arrivée",
            })
            .toBeGreaterThan(0);

        // The stop ends the sharing and leaves the host's connection alone.
        await page.evaluate(() => (window as ProbedWin).GeoLeaf.PositionShare.stop());
        const before = receiver.messages.length;
        await context.setGeolocation({ latitude: THIRD.lat, longitude: THIRD.lng });
        // Fixed wait, on purpose: an absence is only seen by watching for it.
        await page.waitForTimeout(QUIET_MS);
        expect(receiver.messages.length, "une position est partie après l'arrêt").toBe(before);
        expect(receiver.open, "l'arrêt du partage a fermé le canal de l'hôte").toBe(1);
    });
});
