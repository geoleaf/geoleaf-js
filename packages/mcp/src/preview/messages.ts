/*!
 * @geoleaf/mcp — the messages of the preview channel
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What travels between the server and the preview page, and the schema each message must pass
 * before anything reads it. The page checks the server's messages with its own guards; the
 * server checks the page's with these schemas. A message over {@link MAX_MESSAGE_BYTES}, one
 * that does not parse, one that carries a `__proto__`, `constructor` or `prototype` key, or one
 * that matches no schema is refused, and nothing changes. A text or a list that is merely too long
 * is cut, not refused: the page quotes third parties — a join key, an error that cites the data —
 * and a crafted long one must not make the whole answer vanish.
 *
 * Server to page: `apply-profile` (reload on the current profile, with a fresh opening code for
 * the reloaded page, which holds its session in memory only), `unlinked` (the server lets go of the
 * page, and says why, just before its stream closes), and the requests
 * `introspect`, `diagnose`, `capture` and `patch-layer`, each with a `requestId` its reply echoes.
 * Page to server: `status` once a boot ends, `reply`, and `leaving` when the page unloads — a
 * reloaded page cannot take the link back, so the server is told at once that it is gone.
 */

import { z } from "zod";

/** The largest message the page may post: a capture, base64-encoded, fits well under it. */
export const MAX_MESSAGE_BYTES = 4 * 1024 * 1024;

/** The kinds of request the server sends the page. */
export type RequestKind = "introspect" | "diagnose" | "capture" | "patch-layer";

/** A request to the page, before the channel numbers it. */
export type PageRequest =
    | { readonly type: "introspect" }
    | { readonly type: "diagnose" }
    | { readonly type: "capture"; readonly maxWidth: number }
    | {
          readonly type: "patch-layer";
          readonly layerId: string;
          readonly style: Readonly<Record<string, unknown>>;
      };

/**
 * Why the server lets go of a page: a page of a newer session took the link (`replaced`), or the
 * page did not answer a request in time (`timeout`).
 */
export type DetachReason = "replaced" | "timeout";

/** What the server sends the page. */
export type ServerMessage =
    | { readonly type: "apply-profile"; readonly revision: number; readonly open: string }
    | { readonly type: "unlinked"; readonly reason: DetachReason }
    | (PageRequest & { readonly requestId: number });

/** A text the page reports, cut to `max` characters. */
const text = (max: number) => z.string().transform((value) => value.slice(0, max));

/** A list the page reports, cut to `max` items before each is read by `item`. */
const list = <T extends z.ZodType>(item: T, max: number) =>
    z
        .array(z.unknown())
        .transform((items) => items.slice(0, max))
        .pipe(z.array(item));

/** How a boot ended, as the page reports it. */
const statusSchema = z.strictObject({
    type: z.literal("status"),
    revision: z.number().int().nonnegative(),
    state: z.enum(["ready", "failed"]),
    reason: text(64).optional(),
    message: text(2000).optional(),
});

/** The page unloads: the server stops waiting on it. */
const leavingSchema = z.strictObject({ type: z.literal("leaving") });

/** One layer of the running map. */
const layerSchema = z.strictObject({
    id: text(200),
    features: z.number().int().nonnegative().nullable(),
    // The features whose extent meets the map's view; absent when they could not be counted.
    inView: z.number().int().nonnegative().optional(),
    visible: z.boolean(),
});

/** What a join did, as the page reports it: the core's report, cut to what corrects a profile. */
const joinSchema = z.strictObject({
    layerId: text(200),
    status: z.enum(["complete", "partial", "empty", "table-unavailable"]),
    cause: text(64).optional(),
    joined: z.number().int().nonnegative(),
    featuresWithoutRow: z.number().int().nonnegative(),
    sampleWithoutRow: list(text(200), 10),
});

/** The result of each request kind. */
export const RESULT_SCHEMAS = {
    introspect: z.strictObject({
        version: text(64),
        modules: list(text(100), 200),
    }),
    diagnose: z.strictObject({
        revision: z.number().int().nonnegative(),
        state: z.enum(["booting", "ready", "failed"]),
        failure: z.strictObject({ reason: text(64), message: text(2000) }).optional(),
        layers: list(layerSchema, 500),
        joins: list(joinSchema, 500),
        errors: list(text(2000), 50),
        // The tab is hidden: the map's style cannot load until the user shows it.
        hidden: z.boolean(),
        basemap: z.strictObject({
            active: text(200).nullable(),
            styleLayers: z.number().int().nonnegative().max(100_000).nullable(),
        }),
        // The hosts the page's policy refused a request to; absent from a page that reports none.
        blocked: list(text(300), 20).optional(),
    }),
    capture: z.strictObject({
        image: z
            .string()
            .max(MAX_MESSAGE_BYTES)
            .regex(/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/),
        width: z.number().int().positive().max(8192),
        height: z.number().int().positive().max(8192),
        // false: taken before every tile had arrived — an empty background is not a missing one.
        settled: z.boolean(),
    }),
    "patch-layer": z.strictObject({ applied: z.boolean() }),
} as const satisfies Record<RequestKind, z.ZodType>;

/** The result of a request of kind `K`. */
export type ResultOf<K extends RequestKind> = z.infer<(typeof RESULT_SCHEMAS)[K]>;

/** A reply to a request: its result, or the error the page met. */
const replySchema = z.discriminatedUnion("ok", [
    z.strictObject({
        type: z.literal("reply"),
        requestId: z.number().int().nonnegative(),
        ok: z.literal(true),
        result: z.unknown(),
    }),
    z.strictObject({
        type: z.literal("reply"),
        requestId: z.number().int().nonnegative(),
        ok: z.literal(false),
        error: text(2000),
    }),
]);

/** What the page sends the server, checked. */
export type PageMessage =
    z.infer<typeof statusSchema> | z.infer<typeof replySchema> | z.infer<typeof leavingSchema>;

/** The keys a message may not carry, at any depth. */
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** Nesting deeper than this is refused: no message of the channel needs it. */
const MAX_DEPTH = 32;

/**
 * True when a parsed value carries a forbidden key at any depth, or nests too deep.
 *
 * @param value - A value `JSON.parse` returned.
 * @param depth - The current depth.
 * @returns Whether the value must be refused.
 */
function hasForbiddenKey(value: unknown, depth = 0): boolean {
    if (depth > MAX_DEPTH) return true;
    if (Array.isArray(value)) return value.some((v) => hasForbiddenKey(v, depth + 1));
    if (value === null || typeof value !== "object") return false;
    for (const key of Object.keys(value)) {
        if (FORBIDDEN_KEYS.has(key)) return true;
        if (hasForbiddenKey((value as Record<string, unknown>)[key], depth + 1)) return true;
    }
    return false;
}

/** Why a message was refused. */
export type MessageRefusal = "too-large" | "not-json" | "forbidden-key" | "schema";

/**
 * Reads a message the page posted.
 *
 * @param body - The raw body, already bounded by its reader.
 * @returns The message, or why it is refused.
 */
export function parsePageMessage(
    body: string
):
    | { readonly ok: true; readonly message: PageMessage }
    | { readonly ok: false; readonly refusal: MessageRefusal } {
    if (Buffer.byteLength(body, "utf8") > MAX_MESSAGE_BYTES)
        return { ok: false, refusal: "too-large" };
    let raw: unknown;
    try {
        raw = JSON.parse(body);
    } catch {
        return { ok: false, refusal: "not-json" };
    }
    if (hasForbiddenKey(raw)) return { ok: false, refusal: "forbidden-key" };
    const status = statusSchema.safeParse(raw);
    if (status.success) return { ok: true, message: status.data };
    const reply = replySchema.safeParse(raw);
    if (reply.success) return { ok: true, message: reply.data };
    const leaving = leavingSchema.safeParse(raw);
    if (leaving.success) return { ok: true, message: leaving.data };
    return { ok: false, refusal: "schema" };
}
