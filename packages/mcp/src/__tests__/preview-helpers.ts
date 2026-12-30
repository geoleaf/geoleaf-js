/**
 * Fixtures of the preview suites: packages to serve, written in a temporary folder, a raw HTTP
 * request that can forge its `Host`, and a fake page that opens a session, listens to the
 * server's stream and answers it.
 */

import { request as httpRequest } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { ServedPackages } from "../preview/assets.js";
import type { Outcome } from "../tool.js";

/** Writes a minimal set of served packages under `dir` and describes them. */
export async function fakeServed(dir: string): Promise<ServedPackages> {
    const files: Record<string, string> = {
        "page/index.html": "<!doctype html><title>preview</title>",
        "page/page.js": "export {};",
        "page/page.css": "body{}",
        "core/geoleaf.esm.js": "export const core = 1;",
        "core/chunks/geoleaf-chunk-a.js": "export const a = 1;",
        "core/package.json": "{}",
        "engine/maplibre-gl.mjs": "export const engine = 1;",
        "engine/maplibre-gl-dev.mjs": "export const dev = 1;",
        "plugins/table/geoleaf-table.plugin.js": "export const table = 1;",
        // Every new profile needs it: the map's export button.
        "plugins/print/geoleaf-print.plugin.js": "export const print = 1;",
    };
    for (const [path, text] of Object.entries(files)) {
        await mkdir(join(dir, path, ".."), { recursive: true });
        await writeFile(join(dir, path), text, "utf8");
    }
    return {
        core: join(dir, "core"),
        coreVersion: "3.0.0-test",
        engine: join(dir, "engine"),
        plugins: new Map([
            ["print", join(dir, "plugins/print")],
            ["table", join(dir, "plugins/table")],
        ]),
        page: join(dir, "page"),
    };
}

/** A raw answer. */
export interface RawAnswer {
    readonly status: number;
    readonly headers: Record<string, string | string[] | undefined>;
    readonly body: string;
}

/**
 * Sends a request with exactly the headers given — `Host` included, which `fetch` would not let
 * a test forge.
 */
export function raw(
    origin: string,
    path: string,
    init: { method?: string; headers?: Record<string, string>; body?: string } = {}
): Promise<RawAnswer> {
    const url = new URL(path, origin);
    return new Promise((resolve, reject) => {
        const req = httpRequest(
            {
                host: url.hostname,
                port: url.port,
                path: url.pathname + url.search,
                method: init.method ?? "GET",
                headers: { host: url.host, ...init.headers },
            },
            (res) => {
                const chunks: Buffer[] = [];
                res.on("data", (c: Buffer) => chunks.push(c));
                res.on("end", () =>
                    resolve({
                        status: res.statusCode ?? 0,
                        headers: res.headers,
                        body: Buffer.concat(chunks).toString("utf8"),
                    })
                );
            }
        );
        req.on("error", reject);
        if (init.body !== undefined) req.write(init.body);
        req.end();
    });
}

/** The opening code of a URL a tool handed back. */
export function codeOf(openUrl: string): string {
    return new URL(openUrl).hash.replace(/^#open=/, "");
}

/** Trades a code for the session secret; `null` when refused. */
export async function openSession(origin: string, code: string): Promise<string | null> {
    const res = await raw(origin, "/_preview/open", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ code }),
    });
    if (res.status !== 200) return null;
    const body = JSON.parse(res.body) as { session?: unknown };
    return typeof body.session === "string" ? body.session : null;
}

/** The header that carries a session secret. */
export function auth(secret: string): Record<string, string> {
    return { authorization: `Bearer ${secret}` };
}

/** What a fake page answers to a request: a result, or `undefined` to stay silent. */
type Answerer = (message: Record<string, unknown>) => unknown;

/** A page that listens to the server's stream and answers through `/_preview/reply`. */
export interface FakePage {
    /** Every message received, in order. */
    readonly received: Record<string, unknown>[];
    /** Posts a message as the page. */
    post(message: unknown): Promise<number>;
    /** The status of the event stream's answer: 200 when the page attached. */
    readonly streamStatus: number;
    close(): void;
}

/**
 * Opens a fake page on a session: it reads the event stream and answers requests with `answer`.
 * An `apply-profile` is answered by a `status` of that revision, `ready` unless `boot` says
 * otherwise.
 */
export async function fakePage(
    origin: string,
    secret: string,
    answer: Answerer,
    boot: (revision: number) => Record<string, unknown> = (revision) => ({
        type: "status",
        revision,
        state: "ready",
    })
): Promise<FakePage> {
    const controller = new AbortController();
    const received: Record<string, unknown>[] = [];
    const post = async (message: unknown): Promise<number> =>
        (
            await fetch(`${origin}/_preview/reply`, {
                method: "POST",
                headers: { ...auth(secret), origin, "content-type": "application/json" },
                body: JSON.stringify(message),
            })
        ).status;
    const res = await fetch(`${origin}/_preview/events`, {
        headers: { ...auth(secret), origin },
        signal: controller.signal,
    });
    if (res.status !== 200) {
        await res.body?.cancel();
        return { received, post, streamStatus: res.status, close: () => controller.abort() };
    }
    if (res.body === null) throw new Error("no stream");
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    void (async () => {
        let buffer = "";
        try {
            for (;;) {
                const { done, value } = await reader.read();
                if (done) return;
                buffer += value;
                let cut = buffer.indexOf("\n\n");
                while (cut >= 0) {
                    const block = buffer.slice(0, cut);
                    buffer = buffer.slice(cut + 2);
                    cut = buffer.indexOf("\n\n");
                    if (!block.startsWith("data: ")) continue;
                    const message = JSON.parse(block.slice(6)) as Record<string, unknown>;
                    received.push(message);
                    if (message["type"] === "apply-profile") {
                        await post(boot(Number(message["revision"])));
                        continue;
                    }
                    const result = answer(message);
                    if (result !== undefined) {
                        await post({
                            type: "reply",
                            requestId: message["requestId"],
                            ok: true,
                            result,
                        });
                    }
                }
            }
        } catch {
            // Aborted by close().
        }
    })();
    // Let the server attach the stream before the test talks to it.
    await new Promise((r) => setTimeout(r, 50));
    return { received, post, streamStatus: res.status, close: () => controller.abort() };
}

/** The `url` of a tool's answer; throws on a refusal. */
export function urlOf(outcome: Outcome): string {
    if (!outcome.ok) throw new Error(JSON.stringify(outcome));
    const data = outcome.data;
    if (data === null || typeof data !== "object" || Array.isArray(data))
        throw new Error("no data");
    return String((data as Readonly<Record<string, unknown>>)["url"]);
}
