/*!
 * GeoLeaf FlatGeobuf Plugin — Guards on the bytes read
 *
 * What stands between a remote file and the FlatGeobuf library: a ceiling on the bytes read, and
 * a check of the header made on the very bytes the library is then given.
 * @internal Not part of the public API, except {@link FgbRefusedError}.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { watchSilence, type SilenceWatch } from "./silence.js";
import { checkFgbHeader, type FgbHeaderRefusal } from "./fgb-header-check.js";

/**
 * Bytes a load may read when the caller sets no `maxBytes`: 50 MiB. Written out — the
 * configuration guide is checked against this literal.
 */
export const DEFAULT_MAX_BYTES = 52428800;

/** Why a FlatGeobuf file was refused. */
export type FgbRefusalCode =
    FgbHeaderRefusal | "too-large" | "range-ignored" | "malformed-geometry" | "too-many-vertices";

/**
 * Thrown when a FlatGeobuf file is refused before or while it is read: a header no reader
 * survives, more bytes than the load allows, a host that does not serve byte ranges, or a geometry
 * that is malformed or unfolds past the vertices a load may hold.
 */
export class FgbRefusedError extends Error {
    /** What was wrong. */
    readonly code: FgbRefusalCode;

    constructor(code: FgbRefusalCode, detail: string) {
        super(`[GeoLeaf.FlatGeobuf] File refused (${code}): ${detail}`);
        this.name = "FgbRefusedError";
        this.code = code;
    }
}

const HEADER_DETAIL: Record<FgbHeaderRefusal, string> = {
    "not-flatgeobuf": "the first bytes are not those of a FlatGeobuf file.",
    "header-size": "the header announces a length no real file has.",
    "malformed-header": "the header cannot be read.",
    "empty-index": "the header announces a spatial index over zero features.",
};

/** The error of a refused header. */
function headerError(reason: FgbHeaderRefusal): FgbRefusedError {
    return new FgbRefusedError(reason, HEADER_DETAIL[reason]);
}

function tooLarge(maxBytes: number): FgbRefusedError {
    return new FgbRefusedError("too-large", `more than ${maxBytes} bytes; raise \`maxBytes\`.`);
}

/**
 * Refuses a response whose announced length already passes the ceiling.
 *
 * @throws {FgbRefusedError} `too-large`.
 */
export function assertAnnouncedLength(response: Response, maxBytes: number): void {
    const announced = Number(response.headers?.get("content-length") ?? NaN);
    if (Number.isFinite(announced) && announced > maxBytes) throw tooLarge(maxBytes);
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
    const joined = new Uint8Array(a.length + b.length);
    joined.set(a);
    joined.set(b, a.length);
    return joined;
}

/**
 * Wraps the body of a whole-file download: the header is judged before a byte reaches the
 * library, and the stream fails once it has carried more than `maxBytes`.
 *
 * @param body The response body.
 * @param maxBytes Most bytes the stream may carry.
 * @param onBytes Told each time bytes come.
 * @returns A stream of the same bytes, which errors with a {@link FgbRefusedError} on refusal.
 */
export function guardFgbStream(
    body: ReadableStream<Uint8Array>,
    maxBytes: number,
    onBytes?: () => void
): ReadableStream<Uint8Array> {
    const reader = body.getReader();
    let carried = 0;
    // Bytes held until the header is judged; `null` once it is.
    let held: Uint8Array | null = new Uint8Array(0);

    return new ReadableStream<Uint8Array>({
        async pull(controller) {
            const fail = (error: FgbRefusedError): void => {
                void reader.cancel(error).catch(() => undefined);
                controller.error(error);
            };
            // A pull that enqueues nothing is not called again: read until something moves.
            for (;;) {
                const { done, value } = await reader.read();
                if (done) {
                    if (held) fail(headerError("malformed-header"));
                    else controller.close();
                    return;
                }
                onBytes?.();
                carried += value.byteLength;
                if (carried > maxBytes) return fail(tooLarge(maxBytes));
                if (!held) return controller.enqueue(value);

                held = concat(held, value);
                const check = checkFgbHeader(held);
                if (check.status === "refused") return fail(headerError(check.reason));
                if (check.status === "ok") {
                    controller.enqueue(held);
                    held = null;
                    return;
                }
            }
        },
        cancel(reason) {
            return reader.cancel(reason);
        },
    });
}

/** Reads at most `length` bytes of a response, then lets go of the rest. */
async function readAtMost(
    response: Response,
    length: number,
    onBytes: () => void
): Promise<Uint8Array> {
    if (!response.body) return new Uint8Array(await response.arrayBuffer()).subarray(0, length);
    const reader = response.body.getReader();
    const out = new Uint8Array(length);
    let filled = 0;
    while (filled < length) {
        const { done, value } = await reader.read();
        if (done) break;
        onBytes();
        const part = value.subarray(0, length - filled);
        out.set(part, filled);
        filled += part.length;
    }
    void reader.cancel().catch(() => undefined);
    return out.subarray(0, filled);
}

/**
 * The byte-range client handed to the FlatGeobuf reader in place of its own: every range is
 * taken out of one budget before it is asked for, a host that ignores `Range` is refused, and the
 * header is judged on the bytes the reader is about to parse.
 */
export class GuardedRangeClient {
    private remaining: number;

    /**
     * @param url Address of the file.
     * @param maxBytes Most bytes all the ranges of one load may add up to.
     * @param signal Gives up the requests.
     */
    constructor(
        private readonly url: string,
        private readonly maxBytes: number,
        private readonly signal?: AbortSignal
    ) {
        this.remaining = maxBytes;
    }

    /**
     * Fetches one range.
     *
     * @param begin First byte.
     * @param length Bytes asked, read-ahead included.
     * @param _purpose What the reader wants them for; unused.
     * @param requiredLength Bytes the reader cannot do without.
     * @returns The bytes served, possibly fewer than `length` at the end of the file.
     * @throws {FgbRefusedError} Budget passed, `Range` ignored, or a header refused.
     */
    async getRange(
        begin: number,
        length: number,
        _purpose: string,
        requiredLength: number = length
    ): Promise<ArrayBuffer> {
        // The read-ahead is the first thing given up when the budget runs short.
        const asked = length <= this.remaining ? length : requiredLength;
        if (asked > this.remaining) throw tooLarge(this.maxBytes);

        // Taken before the request: the reader asks for several ranges at once.
        this.remaining -= asked;
        let read: ArrayBuffer | null;
        const watch = watchSilence(this.url, this.signal);
        try {
            read = await this.readRange({ begin, asked, requiredLength }, watch);
        } finally {
            watch.end();
        }
        this.remaining += asked - (read?.byteLength ?? 0);
        return read ?? this.getRange(begin, requiredLength, "");
    }

    /**
     * Asks for one range and reads it, as long as the server sends something.
     *
     * @returns The bytes, or `null` when the read-ahead alone ran past the end of the file.
     */
    private async readRange(
        { begin, asked, requiredLength }: Record<"begin" | "asked" | "requiredLength", number>,
        watch: SilenceWatch
    ): Promise<ArrayBuffer | null> {
        const response = await fetch(this.url, {
            headers: { Range: `bytes=${begin}-${begin + asked - 1}` },
            signal: watch.signal,
        });
        watch.heard();
        if (response.status === 416 && requiredLength > 0 && requiredLength < asked) {
            await response.body?.cancel();
            return null;
        }
        if (!response.ok) {
            throw new Error(`[GeoLeaf.FlatGeobuf] HTTP ${response.status} from "${this.url}"`);
        }
        // A whole file answered to a range that does not start it would be parsed as that range.
        if (response.status !== 206 && begin > 0) {
            await response.body?.cancel();
            throw new FgbRefusedError("range-ignored", "the host does not serve byte ranges.");
        }

        const bytes = await readAtMost(response, asked, watch.heard);
        if (begin === 0) {
            const check = checkFgbHeader(bytes);
            if (check.status === "refused") throw headerError(check.reason);
        }
        const copy = new Uint8Array(bytes.length);
        copy.set(bytes);
        return copy.buffer;
    }
}
