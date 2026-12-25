/**
 * The pending badge follows every signal that moves the queue — and lets go of all of them.
 *
 * 🛑 **THE BADGE HANGS ON EVENTS THIS PLUGIN DOES NOT OWN.** The drain is the CORE's
 * (`Storage.pushOutbox`): one fired by the core, or by another tab of the same origin, would
 * otherwise leave the badge frozen on a stale count — a number that looks right and is wrong,
 * which is worse than no badge. And a destroyed editor must not refresh a badge that is gone.
 */
import { BroadcastChannel } from "node:worker_threads";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const probe = vi.hoisted(() => ({ reads: 0, shown: vi.fn() }));
vi.mock("../persistence/editor-sync-replay.js", () => ({
    getPendingCount: async () => {
        probe.reads += 1;
        return 3;
    },
}));
vi.mock("../sub-menu/queue-window.js", () => ({ showQueueCount: probe.shown }));

import { startQueueBadge, stopQueueBadge } from "../sub-menu/queue-badge.js";

const EVENTS = [
    "geoleaf:editor:feature-sync-queued",
    "geoleaf:editor:feature-sync-flushed",
    "geoleaf:offline:outbox-drained",
    "geoleaf:offline:quarantine-exited",
];
const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 60));

describe("pending badge — the signals it follows", () => {
    let other: BroadcastChannel;

    beforeEach(() => {
        probe.reads = 0;
        // The test environment has none; Node's own is the same contract.
        vi.stubGlobal("BroadcastChannel", BroadcastChannel);
        other = new BroadcastChannel("geoleaf-outbox");
        startQueueBadge();
    });
    afterEach(() => {
        stopQueueBadge();
        other.close();
        vi.unstubAllGlobals();
    });

    it("montre le compte dès le départ", async () => {
        await wait();
        expect(probe.reads).toBe(1);
        expect(probe.shown).toHaveBeenCalledWith(3);
    });

    it.each(EVENTS)("relit la file sur %s", (name) => {
        document.dispatchEvent(new CustomEvent(name));
        expect(probe.reads).toBe(2);
    });

    it("🛑 relit la file quand un autre onglet l'a changée", async () => {
        other.postMessage(null);
        await wait();
        expect(probe.reads).toBe(2);
    });

    it("🛑 tout ce qui est écouté est relâché — l'asymétrie est la fuite", async () => {
        stopQueueBadge();
        for (const name of EVENTS) document.dispatchEvent(new CustomEvent(name));
        other.postMessage(null);
        await wait();
        expect(probe.reads).toBe(1);
    });

    it("deux départs n'écoutent qu'une fois", () => {
        startQueueBadge();
        const before = probe.reads;
        document.dispatchEvent(new CustomEvent(EVENTS[2] as string));
        expect(probe.reads).toBe(before + 1);
    });
});
