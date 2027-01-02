/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * message-ceiling.ts — the largest message a transport reads.
 *
 * The browser has already received the message when it is measured: what this spares is its
 * parsing, and everything that is built from it.
 */

import type { DropReport } from "./drop-report.js";

/** The ceiling when the configuration sets none: 32 MiB, a snapshot of 100 000 points and more. */
const DEFAULT_MAX_MESSAGE_BYTES = 32 * 1024 * 1024;

/** No more than one warning in this time, however many messages are set aside. */
const SAY_EVERY_MS = 60_000;

/** Whether a text takes more than `max` bytes in UTF-8, where a character takes one to three. */
function isTextOver(text: string, max: number): boolean {
    if (text.length > max) return true;
    return text.length * 3 > max && new TextEncoder().encode(text).length > max;
}

/**
 * Sets aside the messages over a size. Each is told to the channels that missed it, by
 * `geoleaf:ws:message-dropped`; the log says so once a minute at most.
 */
export class MessageCeiling {
    private readonly _max: number;
    private _saidAt = -SAY_EVERY_MS;

    /**
     * @param _transport - The name of the transport, for the warning and the event.
     * @param _report - How it is said.
     * @param max - The ceiling, in bytes; the default for anything that is not a positive number.
     */
    constructor(
        private readonly _transport: string,
        private readonly _report: DropReport,
        max?: number
    ) {
        this._max = typeof max === "number" && max > 0 ? max : DEFAULT_MAX_MESSAGE_BYTES;
    }

    /**
     * Whether a message, text or bytes as it was received, is to be set aside.
     *
     * @param message - The message.
     * @param channelsOf - The channels it was for, asked only when it is set aside.
     */
    isOver(message: string | Uint8Array, channelsOf: () => string[]): boolean {
        const max = this._max;
        const isOver =
            typeof message === "string" ? isTextOver(message, max) : message.length > max;
        if (!isOver) return false;
        const transport = this._transport;
        const now = performance.now();
        if (now - this._saidAt >= SAY_EVERY_MS) {
            this._saidAt = now;
            this._report.say(
                `[websocket] "${transport}": a message over \`maxMessageBytes\` (${max}) was set aside.`
            );
        }
        for (const channel of channelsOf()) {
            this._report.drop({ transport, channel, maxMessageBytes: max });
        }
        return true;
    }
}
