/*!
 * @geoleaf/mcp — the preview, as the tools see it
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * One preview per server process: the page server starts at the first `show_profile`, on a port
 * the system picks, and stops with the process. The tools hand it a compiled profile and ask the
 * page what it draws; they never see the session secret — only an opening URL, good once.
 */

import { fileURLToPath } from "node:url";

import { PageUnavailable, PreviewChannel, type BootStatus } from "./channel.js";
import { type ServedPackages, resolveServedPackages } from "./assets.js";
import type { PageRequest, RequestKind, ResultOf } from "./messages.js";
import { type RunningPreview, type ShownProfile, startPreviewServer } from "./preview-server.js";

export { PageUnavailable };
export type { BootStatus };

/** How long `show` waits for the page to boot the profile it was sent. */
const BOOT_WAIT_MS = 30_000;

/** What `show` reports. */
export interface ShowOutcome {
    /**
     * The URL to open the preview with, its opening code good once — or `null` when the page
     * attached reloaded on the profile: a URL handed out then would only let whoever reads it take
     * the page.
     */
    readonly openUrl: string | null;
    /** True when a page was open, was asked to reload, and is still attached or answered. */
    readonly reloaded: boolean;
    /** How the page's boot ended, or `null` when no page answered in time or none is open. */
    readonly status: BootStatus | null;
}

/** The preview of one server process. */
export class Preview {
    private running: Promise<RunningPreview> | null = null;
    private current: ShownProfile | null = null;
    private served: ServedPackages | null = null;
    private readonly channel: PreviewChannel;

    /**
     * @param root - The launch root, where the data files are read.
     * @param options - For the tests: the page folder, the packages served, the reply timeout
     *   and how long a boot is awaited.
     */
    constructor(
        private readonly root: string,
        private readonly options: {
            readonly pageDir?: string;
            readonly served?: ServedPackages;
            readonly replyTimeoutMs?: number;
            readonly bootWaitMs?: number;
        } = {}
    ) {
        this.channel = new PreviewChannel(options.replyTimeoutMs);
    }

    /** The packages served, resolved at first use. */
    packages(): ServedPackages {
        this.served ??=
            this.options.served ??
            resolveServedPackages(
                this.options.pageDir ?? fileURLToPath(new URL("./preview/", import.meta.url))
            );
        return this.served;
    }

    /** The profile the page shows, or `null`. */
    get shown(): ShownProfile | null {
        return this.current;
    }

    /** True while a page is connected. */
    get connected(): boolean {
        return this.channel.connected;
    }

    /**
     * Makes a profile the one the page shows, and reloads an open page on it.
     *
     * @param profile - The profile, without its revision.
     * @returns How the page's boot ended when a page was open; the opening URL when none is, or
     *   when the page asked to reload neither answered nor came back.
     */
    async show(profile: Omit<ShownProfile, "revision">): Promise<ShowOutcome> {
        const running = await this.start();
        const revision = (this.current?.revision ?? 0) + 1;
        this.current = { ...profile, revision };
        if (!this.channel.connected)
            return { openUrl: this.openUrl(running), reloaded: false, status: null };
        const waiting = this.waitForRevision(revision);
        // The page holds its session in memory only: the reload it is asked for opens a new one,
        // with a code that travels on the page's own authenticated stream — and no other code is
        // issued while it holds the link.
        this.channel.push({ type: "apply-profile", revision, open: running.access.issueCode() });
        const status = await waiting;
        if (status === null && !this.channel.connected)
            return { openUrl: this.openUrl(running), reloaded: false, status: null };
        return { openUrl: null, reloaded: true, status };
    }

    /**
     * Replaces the profile the page boots without reloading the page — after a change a hot
     * patch already drew, so that the next reload shows it too. A profile other than the one
     * shown is ignored.
     *
     * @param profile - The profile, changed.
     */
    update(profile: Omit<ShownProfile, "revision">): void {
        if (this.current === null || this.current.id !== profile.id) return;
        // The hosts read from its style documents and its photos stay: a change that names another style is
        // shown by `show`, which reads them again.
        const styleHosts = profile.styleHosts ?? this.current.styleHosts;
        const photoHosts = profile.photoHosts ?? this.current.photoHosts;
        this.current = {
            ...profile,
            ...(styleHosts !== undefined ? { styleHosts } : {}),
            ...(photoHosts !== undefined ? { photoHosts } : {}),
            revision: this.current.revision,
        };
    }

    /**
     * A fresh opening URL, the server started if needed.
     *
     * @returns The URL; its code is good once.
     */
    async freshUrl(): Promise<string> {
        return this.openUrl(await this.start());
    }

    /**
     * Asks the open page. A page that does not answer in time — a capture aside — is detached:
     * {@link connected} turns false, and {@link freshUrl} reopens the preview.
     *
     * @param request - The request.
     * @returns Its checked result. Rejects with a {@link PageUnavailable}.
     */
    ask<K extends RequestKind>(request: Extract<PageRequest, { type: K }>): Promise<ResultOf<K>> {
        return this.channel.request(request);
    }

    /** Stops the page server, if it was started. */
    async close(): Promise<void> {
        const running = this.running;
        this.running = null;
        const server = running === null ? null : await running.catch(() => null);
        if (server !== null) await server.close();
        else this.channel.close();
    }

    private start(): Promise<RunningPreview> {
        if (this.running === null) {
            const starting = startPreviewServer({
                root: this.root,
                served: this.packages(),
                channel: this.channel,
                shown: () => this.current,
            });
            this.running = starting;
            // A start that failed (no port, a missing build) is not kept: the next call tries again.
            starting.catch(() => {
                if (this.running === starting) this.running = null;
            });
        }
        return this.running;
    }

    private openUrl(running: RunningPreview): string {
        return `${running.origin}/#open=${running.access.issueCode()}`;
    }

    /** Waits for the status of the given revision, skipping the late status of an older boot. */
    private async waitForRevision(revision: number): Promise<BootStatus | null> {
        const deadline = Date.now() + (this.options.bootWaitMs ?? BOOT_WAIT_MS);
        for (;;) {
            const left = deadline - Date.now();
            if (left <= 0) return null;
            const status = await this.channel.nextStatus(left);
            if (status === null || status.revision >= revision) return status;
        }
    }
}
