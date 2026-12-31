/**
 * Shared fixtures of the server's suites: a temporary root, a minimal valid profile written by
 * the kit itself, and a fake network.
 */

import type { LookupAddress, lookup as dnsLookup } from "node:dns";
import { mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import {
    addLayer,
    addModule,
    createEmptyDraft,
    declareSource,
    layerConfigPath,
    setValue,
    sourceText,
    themeIds,
    writeOut,
} from "@geoleaf/profile-kit";

import {
    guardedFetcher,
    type FetchReply,
    type FetchRequest,
    type Fetcher,
} from "../net/guarded-fetch.js";
import { Preview } from "../preview/preview.js";
import { openOrCreate } from "../profile/open-profile.js";
import { saveProfile } from "../profile/save-profile.js";
import type { ToolContext } from "../tool.js";

/** A fresh, resolved temporary root, removed by the returned function. */
export async function tempRoot(): Promise<{ root: string; cleanup: () => Promise<void> }> {
    const dir = await realpath(await mkdtemp(join(tmpdir(), "geoleaf-mcp-")));
    return { root: dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

/** Writes the kit's empty profile under `<root>/<id>` and returns its files, by path. */
export async function writeEmptyProfile(root: string, id: string): Promise<Map<string, string>> {
    const files = writeOut(createEmptyDraft(id), () => () => undefined);
    const texts = new Map<string, string>();
    for (const [path, json] of files) {
        const full = join(root, id, path);
        await mkdir(dirname(full), { recursive: true });
        const text = sourceText(json);
        await writeFile(full, text, "utf8");
        texts.set(path, text);
    }
    return texts;
}

/** The layer the routing plugin draws a computed route in, when the profile names none. */
export const ROUTE_LAYER = "routing-route";

/** Declares the routing module and its empty layer, as a profile written by hand does. */
export async function addRouteLayer(root: string, id: string): Promise<void> {
    const opened = await openOrCreate(root, id);
    const draft = [
        addModule("routing"),
        addLayer(ROUTE_LAYER, { label: "Route", themes: themeIds(opened.draft) }),
        declareSource(ROUTE_LAYER, { kind: "inline" }),
        setValue(layerConfigPath(ROUTE_LAYER), "/geometryType", "polyline"),
    ].reduce((d, command) => command.apply(d), opened.draft);
    const saved = await saveProfile(root, opened, draft);
    if (saved.kind === "blocked") throw new Error(JSON.stringify(saved.validation));
}

/** A canned answer of the fake network. */
export type Canned = Partial<Omit<FetchReply, "body">> & { body?: Uint8Array | string };

/**
 * A fetcher that answers from a table, keyed by `METHOD url` or `url`, and records each request.
 */
export function fakeFetcher(
    answers: Record<string, Canned | ((req: FetchRequest) => Canned) | Error>
): Fetcher & { calls: FetchRequest[] } {
    const calls: FetchRequest[] = [];
    const fetcher = async (req: FetchRequest): Promise<FetchReply> => {
        calls.push(req);
        const entry =
            answers[`${req.headers?.["Range"] ?? ""} ${req.url}`.trim()] ?? answers[req.url];
        if (entry === undefined)
            return {
                status: 404,
                headers: {},
                body: new Uint8Array(),
                truncated: false,
                finalUrl: req.url,
            };
        if (entry instanceof Error) throw entry;
        const canned = typeof entry === "function" ? entry(req) : entry;
        const body =
            typeof canned.body === "string"
                ? new TextEncoder().encode(canned.body)
                : (canned.body ?? new Uint8Array());
        const cut = body.byteLength > req.maxBytes;
        return {
            status: canned.status ?? 200,
            headers: canned.headers ?? {},
            body: cut ? body.subarray(0, req.maxBytes) : body,
            truncated: canned.truncated ?? cut,
            finalUrl: canned.finalUrl ?? req.url,
        };
    };
    return Object.assign(fetcher, { calls });
}

/** A resolver for which every name is the machine itself, as a local name is. */
const resolveInside = ((
    _host: string,
    _options: unknown,
    callback: (err: Error | null, addresses: LookupAddress[]) => void
): void => callback(null, [{ address: "127.0.0.1", family: 4 }])) as unknown as typeof dnsLookup;

/**
 * The real network guard on a machine where every name leads inside, and no socket: an address it
 * lets through is recorded in `connected` rather than reached. As in a real socket, a name goes
 * through the guard's lookup and an address written as an IP does not: that one is stopped before
 * the exchange, or never.
 */
export function insideFetcher(connected: string[]): Fetcher {
    return guardedFetcher(
        resolveInside,
        (url, _req, lookup) =>
            new Promise((resolve, reject) => {
                const reached = (): void => {
                    connected.push(url.hostname);
                    resolve({ status: 200, headers: {}, body: new Uint8Array(), truncated: false });
                };
                if (isIP(url.hostname.replace(/^\[|\]$/g, "")) !== 0) return reached();
                lookup(url.hostname, { all: false }, (err) => (err ? reject(err) : reached()));
            })
    );
}

/**
 * A tool context on a root, with a network that answers nothing. Its preview starts only if a
 * test shows a profile — that test closes it.
 */
export function contextOn(
    root: string,
    fetch: Fetcher = fakeFetcher({}),
    preview: Preview = new Preview(root)
): ToolContext {
    return { root, fetch, preview };
}

/** A PMTiles v3 header: metadata at 127, gzip, MVT, zooms 2-14, bounds of a small box. */
export function pmtilesHeader(metadataLength: number): Uint8Array {
    const head = new Uint8Array(127);
    head.set(new TextEncoder().encode("PMTiles"), 0);
    head[7] = 3;
    const view = new DataView(head.buffer);
    view.setBigUint64(24, 127n, true);
    view.setBigUint64(32, BigInt(metadataLength), true);
    head[97] = 2;
    head[99] = 1;
    head[100] = 2;
    head[101] = 14;
    view.setInt32(102, -10_000_000, true);
    view.setInt32(106, 40_000_000, true);
    view.setInt32(110, 10_000_000, true);
    view.setInt32(114, 50_000_000, true);
    return head;
}
