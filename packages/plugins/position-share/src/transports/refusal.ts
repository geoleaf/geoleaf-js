/*!
 * @geoleaf-plugins/position-share — A refused sample
 *
 * What the HTTP transport throws when the server answers non-2xx: the status, and the refusal
 * code its body declares — at a path the profile may name, or at its first level — read so that the emitter can stop on the codes the profile names
 * (`stopOnRefusal`), such as « sharing turned off ».
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { HttpFetchError } from "@geoleaf/host-runtime";

/** Past this many characters a body is not read as a refusal: a refusal names a motive. */
const BODY_MAX_CHARS = 16_384;

/** How long the body of a refusal may take to arrive. */
const BODY_TIMEOUT_MS = 3000;

/**
 * A sample the server refused: an `Error` carrying the HTTP status, and the refusal code its body
 * declared — its `code`, or its `error` — when it declared one.
 *
 * Declared here rather than as the class below: the class extends a private workspace's
 * `HttpFetchError`, which a published declaration must not name.
 */
export type PositionRefusal = Error & { readonly status: number; readonly code?: string };

/** Extends `HttpFetchError` (kind `"network"`), as the transport threw before 1.1.0. */
class PositionRefusedError extends HttpFetchError {
    readonly status: number;
    readonly code?: string;

    constructor(status: number, statusText: string, code?: string) {
        super("network", `position-share: endpoint answered ${status} ${statusText}`);
        this.name = "PositionRefusedError";
        this.status = status;
        if (code !== undefined) this.code = code;
    }
}

/**
 * The error the HTTP transport rejects with on a non-2xx answer. Named `PositionRefusedError`, and
 * still an `HttpFetchError` at run time, so a caller testing for that class still matches.
 *
 * @param status - HTTP status of the answer.
 * @param statusText - Its status text, for the message.
 * @param code - The refusal code the body declared, if any.
 * @returns The error, never thrown here.
 */
export function positionRefused(
    status: number,
    statusText: string,
    code?: string
): PositionRefusal {
    return new PositionRefusedError(status, statusText, code);
}

/** The text of a body, or `null` when it does not arrive in time or is too long. */
async function _text(res: Response): Promise<string | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), BODY_TIMEOUT_MS);
    });
    try {
        const text = await Promise.race([res.text(), late]);
        return text !== null && text.length <= BODY_MAX_CHARS ? text : null;
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

/** Past this many segments a refusal path is not followed: a refusal nests a code, not a tree. */
const PATH_MAX_SEGMENTS = 8;

/** The non-empty string at a dotted `path` of `body`, or `undefined`. */
function _at(body: unknown, path: string): string | undefined {
    const segments = path.split(".");
    if (segments.length > PATH_MAX_SEGMENTS || segments.some((s) => s === "")) return undefined;
    let node: unknown = body;
    for (const segment of segments) {
        if (typeof node !== "object" || node === null || Array.isArray(node)) return undefined;
        if (!Object.prototype.hasOwnProperty.call(node, segment)) return undefined;
        node = (node as Record<string, unknown>)[segment];
    }
    return typeof node === "string" && node !== "" ? node : undefined;
}

/**
 * The refusal code a non-2xx answer declares: the string at `path` when one is given (a server
 * that nests its refusal, `{"error": {"code": "…"}}`, is read with `"error.code"`), else the
 * `code`, else the `error` member of its JSON body — problem details (RFC 9457) or plain JSON —,
 * when it is a non-empty string.
 *
 * The body is read under the same bounds whatever the path: 16 384 characters and 3 seconds at
 * most; a path of more than 8 segments, or with an empty one, is not followed.
 *
 * @param res - The answer, its body not yet read.
 * @param path - A dotted path to the code inside the body, tried before `code` and `error`.
 * @returns The code, or `undefined` when the body declares none, is not JSON, or does not arrive.
 *
 * @example
 * ```ts
 * // body: {"error": {"code": "sharing_disabled", "message": "…"}}
 * await refusalCodeOf(res, "error.code"); // → "sharing_disabled"
 * ```
 */
export async function refusalCodeOf(res: Response, path?: string): Promise<string | undefined> {
    const text = await _text(res);
    if (text === null) return undefined;
    let body: unknown;
    try {
        body = JSON.parse(text);
    } catch {
        return undefined;
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
    const nested = path === undefined ? undefined : _at(body, path);
    if (nested !== undefined) return nested;
    for (const key of ["code", "error"]) {
        const value = (body as Record<string, unknown>)[key];
        if (typeof value === "string" && value !== "") return value;
    }
    return undefined;
}
