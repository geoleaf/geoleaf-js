/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * drop-report.ts — how a transport says that a message was set aside.
 *
 * Handed over to the transports, never imported by them: their code comes on demand, and a module
 * they shared with the entry would split the entry in two files, both loaded at boot.
 */

import { Log } from "@geoleaf/host-runtime";
import { emitMessageDropped } from "./event-bus-bridge.js";

/** The two ways a message set aside is told. */
export interface DropReport {
    /** Writes a sentence in the log. */
    say(text: string): void;
    /** Tells one channel that it missed a message. */
    drop: typeof emitMessageDropped;
}

/** The log and the events of the page. */
export const dropReport: DropReport = {
    say: (text) => Log.warn(text),
    drop: emitMessageDropped,
};
