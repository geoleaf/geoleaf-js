/*!
 * @geoleaf-plugins/position-share — A refused sample
 *
 * What the HTTP transport throws when the server answers non-2xx: the status, and the refusal
 * code its body declares — read so that the emitter can stop on the codes the profile names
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

/**
 * The refusal code a non-2xx answer declares: the `code`, else the `error` member of its JSON
 * body — problem details (RFC 9457) or plain JSON —, when it is a non-empty string.
 *
 * @param res - The answer, its body not yet read.
 * @returns The code, or `undefined` when the body declares none, is not JSON, or does not arrive.
 */
export async function refusalCodeOf(res: Response): Promise<string | undefined> {
    const text = await _text(res);
    if (text === null) return undefined;
    let body: unknown;
    try {
        body = JSON.parse(text);
    } catch {
        return undefined;
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
    for (const key of ["code", "error"]) {
        const value = (body as Record<string, unknown>)[key];
        if (typeof value === "string" && value !== "") return value;
    }
    return undefined;
}
