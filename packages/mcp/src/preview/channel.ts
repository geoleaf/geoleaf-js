/*!
 * @geoleaf/mcp — the channel to the preview page
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The conversation between the server and the page that shows the profile, independent of how
 * the bytes travel. A {@link PageLink} carries the server's messages to one page; the page's
 * messages come back through {@link PreviewChannel.receive}, already authenticated by whoever
 * calls it. Nothing here knows about the loopback address: another carrier could attach a page
 * the same way.
 *
 * One page at a time, and the newest wins: each page comes with the rank of the session it opened
 * — the order in which the sessions were opened. A page replaces the one attached only if its
 * session was opened after that one's; the replaced page's pending requests fail. A session that
 * was attached once, or one older than the attached one, cannot take the page back: a replayed or
 * stale session is refused. A request the page does not answer in time fails too — the server
 * never waits on a tab the user closed — and detaches the page: a tab that hangs is no page to
 * talk to, and the tools hand a fresh opening URL instead. A capture is the exception: it waits for
 * a frame, which a tab in the background does not draw, so its silence says nothing of the page. A page detached by the server is told
 * why before its stream closes (`unlinked`), so that it says so rather than "server gone".
 */

import {
    type DetachReason,
    type PageMessage,
    type PageRequest,
    RESULT_SCHEMAS,
    type RequestKind,
    type ResultOf,
    type ServerMessage,
} from "./messages.js";

/** Carries the server's messages to one page. */
export interface PageLink {
    /** Sends a message; the link serialises it. */
    send(message: ServerMessage): void;
    /** Ends the link: the page is no longer reached. */
    close(): void;
}

/** How long a request waits for the page's reply. */
const REPLY_TIMEOUT_MS = 15_000;

/** Requests whose answer waits for the map to draw a frame: one in a hidden tab never comes. */
const WAITS_FOR_A_FRAME: ReadonlySet<RequestKind> = new Set(["capture"]);

/** How a boot of the page ended. */
export type BootStatus = Extract<PageMessage, { type: "status" }>;

/** A request that did not get its result, and why. */
export class PageUnavailable extends Error {
    override readonly name = "PageUnavailable";

    /**
     * @param code - `not-open` (no page), `closed` (the page went away), `timeout`, `page-error`
     *   (the page answered with an error), `bad-reply` (the reply did not match its schema).
     * @param message - One sentence.
     */
    constructor(
        readonly code: "not-open" | "closed" | "timeout" | "page-error" | "bad-reply",
        message: string
    ) {
        super(message);
    }
}

interface Pending {
    readonly kind: RequestKind;
    readonly resolve: (result: unknown) => void;
    readonly reject: (err: PageUnavailable) => void;
    readonly timer: ReturnType<typeof setTimeout>;
}

/** The server's side of the channel. */
export class PreviewChannel {
    private link: PageLink | null = null;
    /** The highest rank ever attached: a page must come with a higher one to attach. */
    private attachedRank = 0;
    private nextId = 1;
    private readonly pending = new Map<number, Pending>();
    private statusWaiters: Array<(status: BootStatus) => void> = [];

    /**
     * @param replyTimeoutMs - How long a request waits; the default suits a page on the same
     *   machine.
     */
    constructor(private readonly replyTimeoutMs = REPLY_TIMEOUT_MS) {}

    /** True while a page is attached. */
    get connected(): boolean {
        return this.link !== null;
    }

    /**
     * Attaches a page, replacing the one before it — if its session is newer than every session
     * attached so far.
     *
     * @param link - The new page's link.
     * @param rank - The rank of the page's session: the order of its opening, from 1.
     * @returns The function that detaches this page — and only this one, if a later page has
     *   replaced it meanwhile — or `null` when the rank is not higher than every rank attached
     *   before: the page stays as it was.
     */
    attach(link: PageLink, rank: number): (() => void) | null {
        if (!Number.isInteger(rank) || rank <= this.attachedRank) return null;
        this.attachedRank = rank;
        this.dropLink(this.link, "replaced");
        this.link = link;
        return () => this.dropLink(link);
    }

    /**
     * True when a session may post to the channel: it is the session attached, or one opened
     * after it that has not attached yet (a page posts its boot status while its stream opens).
     *
     * @param rank - The rank of the posting session.
     * @returns Whether its messages are read.
     */
    accepts(rank: number): boolean {
        return rank >= this.attachedRank;
    }

    /**
     * True when a session is the one whose page is attached: only its replies answer the
     * server's requests. A session opened later that has not attached is not the page asked.
     *
     * @param rank - The rank of the posting session.
     * @returns Whether its replies are read.
     */
    holds(rank: number): boolean {
        return this.link !== null && rank === this.attachedRank;
    }

    /**
     * Sends a message that expects no reply.
     *
     * @param message - The message.
     * @returns True when a page received it.
     */
    push(message: Extract<ServerMessage, { type: "apply-profile" }>): boolean {
        if (this.link === null) return false;
        this.link.send(message);
        return true;
    }

    /**
     * Asks the page and waits for its result, checked against the schema of its kind. A request
     * other than a capture that the page does not answer in time detaches the page.
     *
     * @param request - The request.
     * @returns The result. Rejects with a {@link PageUnavailable}.
     */
    request<K extends RequestKind>(
        request: Extract<PageRequest, { type: K }>
    ): Promise<ResultOf<K>> {
        const link = this.link;
        if (link === null) {
            return Promise.reject(new PageUnavailable("not-open", "no preview page is open"));
        }
        const requestId = this.nextId++;
        return new Promise<ResultOf<K>>((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(requestId);
                reject(new PageUnavailable("timeout", `the page did not answer "${request.type}"`));
                // A page that does not answer is not waited on again: it is detached.
                if (!WAITS_FOR_A_FRAME.has(request.type)) this.dropLink(link, "timeout");
            }, this.replyTimeoutMs);
            this.pending.set(requestId, {
                kind: request.type,
                resolve: resolve as (result: unknown) => void,
                reject,
                timer,
            });
            link.send({ ...request, requestId });
        });
    }

    /**
     * Waits for the page to report the end of its next boot.
     *
     * @param timeoutMs - How long to wait.
     * @returns The status, or `null` when none came in time.
     */
    nextStatus(timeoutMs: number): Promise<BootStatus | null> {
        return new Promise((resolve) => {
            const waiter = (status: BootStatus): void => {
                clearTimeout(timer);
                resolve(status);
            };
            const timer = setTimeout(() => {
                this.statusWaiters = this.statusWaiters.filter((w) => w !== waiter);
                resolve(null);
            }, timeoutMs);
            this.statusWaiters.push(waiter);
        });
    }

    /**
     * Detaches the page of a session that leaves — its tab reloaded or closed — if it is the page
     * attached; its requests in flight fail at once instead of waiting for their timeout.
     *
     * @param rank - The rank of the leaving page's session.
     * @returns True when the attached page was detached.
     */
    leave(rank: number): boolean {
        if (this.link === null || rank !== this.attachedRank) return false;
        this.dropLink(this.link);
        return true;
    }

    /**
     * Takes a message from the page, already checked by {@link parsePageMessage}. A `leaving`
     * message goes to {@link leave}, which needs the sender's rank: here it changes nothing.
     *
     * @param message - The message.
     * @returns False when it answers no request in flight — a late or forged reply, ignored.
     */
    receive(message: PageMessage): boolean {
        if (message.type === "leaving") return false;
        if (message.type === "status") {
            const waiters = this.statusWaiters;
            this.statusWaiters = [];
            for (const waiter of waiters) waiter(message);
            return true;
        }
        const pending = this.pending.get(message.requestId);
        if (pending === undefined) return false;
        this.pending.delete(message.requestId);
        clearTimeout(pending.timer);
        if (!message.ok) {
            pending.reject(new PageUnavailable("page-error", message.error));
            return true;
        }
        const checked = RESULT_SCHEMAS[pending.kind].safeParse(message.result);
        if (checked.success) pending.resolve(checked.data);
        else
            pending.reject(
                new PageUnavailable("bad-reply", `the page's "${pending.kind}" reply is malformed`)
            );
        return true;
    }

    /** Detaches the page and fails every request in flight. */
    close(): void {
        this.dropLink(this.link);
    }

    /**
     * Detaches a page if it is the one attached; `reason` tells a page the server lets go of why,
     * before its stream closes. A page that left, or a server that stops, sends none.
     */
    private dropLink(link: PageLink | null, reason?: DetachReason): void {
        if (link === null || link !== this.link) return;
        this.link = null;
        if (reason !== undefined) link.send({ type: "unlinked", reason });
        link.close();
        for (const [id, pending] of this.pending) {
            clearTimeout(pending.timer);
            pending.reject(new PageUnavailable("closed", "the preview page went away"));
            this.pending.delete(id);
        }
    }
}
