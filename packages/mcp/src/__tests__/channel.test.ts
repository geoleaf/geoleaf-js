/**
 * The channel to the preview page, without any network: one page at a time, a request that the
 * page does not answer fails in time, a reply off its schema is refused, and a late or forged
 * reply changes nothing.
 */

import { describe, expect, it } from "vitest";

import { PageUnavailable, PreviewChannel, type PageLink } from "../preview/channel.js";
import type { ServerMessage } from "../preview/messages.js";

function link(): PageLink & { sent: ServerMessage[]; closed: boolean } {
    const out = {
        sent: [] as ServerMessage[],
        closed: false,
        send: (m: ServerMessage) => void out.sent.push(m),
        close: () => {
            out.closed = true;
        },
    };
    return out;
}

const failure = (promise: Promise<unknown>) =>
    promise.then(
        () => null,
        (err: unknown) => (err instanceof PageUnavailable ? err.code : String(err))
    );

describe("PreviewChannel", () => {
    it("refuses a request when no page is open, and pushes nothing", async () => {
        const channel = new PreviewChannel(50);
        expect(await failure(channel.request({ type: "introspect" }))).toBe("not-open");
        expect(channel.push({ type: "apply-profile", revision: 1, open: "c" })).toBe(false);
    });

    it("relays a checked result, and refuses one off its schema", async () => {
        const channel = new PreviewChannel(200);
        const page = link();
        channel.attach(page, 1);
        const good = channel.request({ type: "introspect" });
        const bad = channel.request({ type: "patch-layer", layerId: "a", style: {} });
        const [first, second] = page.sent as Array<{ requestId: number }>;
        expect(
            channel.receive({
                type: "reply",
                requestId: first?.requestId ?? -1,
                ok: true,
                result: { version: "3", modules: ["a"] },
            })
        ).toBe(true);
        expect(
            channel.receive({
                type: "reply",
                requestId: second?.requestId ?? -1,
                ok: true,
                result: { applied: "yes" },
            })
        ).toBe(true);
        expect(await good).toEqual({ version: "3", modules: ["a"] });
        expect(await failure(bad)).toBe("bad-reply");
    });

    it("fails a request the page does not answer, and ignores the late reply", async () => {
        const channel = new PreviewChannel(20);
        const page = link();
        channel.attach(page, 1);
        expect(await failure(channel.request({ type: "diagnose" }))).toBe("timeout");
        const id = (page.sent[0] as { requestId: number }).requestId;
        expect(channel.receive({ type: "reply", requestId: id, ok: true, result: {} })).toBe(false);
    });

    it("lets go of a page that does not answer, and tells it why — a capture aside", async () => {
        const channel = new PreviewChannel(20);
        const page = link();
        channel.attach(page, 1);
        // A capture waits for a frame, which a hidden tab does not draw: the page stays.
        expect(await failure(channel.request({ type: "capture", maxWidth: 10 }))).toBe("timeout");
        expect(channel.connected).toBe(true);
        expect(await failure(channel.request({ type: "diagnose" }))).toBe("timeout");
        expect(channel.connected).toBe(false);
        expect(page.closed).toBe(true);
        expect(page.sent.at(-1)).toEqual({ type: "unlinked", reason: "timeout" });
    });

    it("tells a replaced page why it lost the link, and a page that left nothing", () => {
        const channel = new PreviewChannel(500);
        const old = link();
        channel.attach(old, 1);
        const fresh = link();
        channel.attach(fresh, 2);
        expect(old.sent).toEqual([{ type: "unlinked", reason: "replaced" }]);
        expect(channel.leave(2)).toBe(true);
        expect(fresh.sent).toEqual([]);
        expect(fresh.closed).toBe(true);
    });

    it("relays the page's error", async () => {
        const channel = new PreviewChannel(200);
        const page = link();
        channel.attach(page, 1);
        const asked = channel.request({ type: "capture", maxWidth: 10 });
        channel.receive({
            type: "reply",
            requestId: (page.sent[0] as { requestId: number }).requestId,
            ok: false,
            error: "no canvas",
        });
        expect(await failure(asked)).toBe("page-error");
    });

    it("lets a page of a newer session replace the old one, whose requests fail", async () => {
        const channel = new PreviewChannel(500);
        const old = link();
        const detachOld = channel.attach(old, 1) ?? (() => undefined);
        const asked = channel.request({ type: "introspect" });
        const fresh = link();
        expect(channel.attach(fresh, 2)).not.toBeNull();
        expect(old.closed).toBe(true);
        expect(await failure(asked)).toBe("closed");
        // The old page going away later does not detach the new one.
        detachOld();
        expect(channel.connected).toBe(true);
        expect(channel.push({ type: "apply-profile", revision: 3, open: "c" })).toBe(true);
        expect(fresh.sent).toEqual([{ type: "apply-profile", revision: 3, open: "c" }]);
        channel.close();
        expect(fresh.closed).toBe(true);
        expect(channel.connected).toBe(false);
    });

    it("refuses a page of an older or already attached session, and keeps the page attached", () => {
        const channel = new PreviewChannel(500);
        const current = link();
        channel.attach(current, 2);
        for (const rank of [2, 1, 0, Number.NaN]) {
            const intruder = link();
            expect(channel.attach(intruder, rank), String(rank)).toBeNull();
            expect(intruder.closed).toBe(false);
        }
        expect(current.closed).toBe(false);
        expect(channel.push({ type: "apply-profile", revision: 1, open: "c" })).toBe(true);
        expect(current.sent).toHaveLength(1);
        // The page attached and a newer, not yet attached session may post; an older one may not.
        expect([channel.accepts(1), channel.accepts(2), channel.accepts(3)]).toEqual([
            false,
            true,
            true,
        ]);
        // Detached, the channel still refuses the ranks it has seen.
        channel.close();
        expect(channel.attach(link(), 2)).toBeNull();
        expect(channel.attach(link(), 3)).not.toBeNull();
    });

    it("lets the attached page leave at once, and no other session make it leave", async () => {
        const channel = new PreviewChannel(5_000);
        const page = link();
        channel.attach(page, 2);
        const asked = channel.request({ type: "introspect" });
        expect(channel.leave(1)).toBe(false);
        expect(channel.leave(3)).toBe(false);
        expect(channel.connected).toBe(true);
        expect(channel.leave(2)).toBe(true);
        expect(channel.connected).toBe(false);
        expect(await failure(asked)).toBe("closed");
        expect(channel.receive({ type: "leaving" })).toBe(false);
    });

    it("hands a boot status to whoever waits, and null in time to whoever waits alone", async () => {
        const channel = new PreviewChannel();
        const waiting = channel.nextStatus(500);
        channel.receive({ type: "status", revision: 4, state: "ready" });
        expect(await waiting).toEqual({ type: "status", revision: 4, state: "ready" });
        expect(await channel.nextStatus(10)).toBeNull();
    });
});
