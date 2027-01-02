/*!
 * @geoleaf-plugins/websocket
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * channel-manager.ts — Channel subscription registry.
 *
 * Any number of subscribers per channel, one subscription per channel on the transport.
 * All active subscriptions are preserved across reconnections via resubscribeAll().
 *
 * A subscriber says whether it comes from a profile: a profile is a file the application may not
 * have written, so it can neither take a channel from the application nor listen to every channel.
 */

import { Log } from "@geoleaf/host-runtime";
import type { IWsTransport, MessageHandler } from "./transports/i-ws-transport.js";
import { emitChannelSubscribed, emitChannelUnsubscribed } from "./event-bus-bridge.js";

/** A level that is a wildcard by itself, or a shared subscription, in the syntax of MQTT. */
const WILDCARD = /(?:^|\/)[+#](?:\/|$)|^\$share\//;

/** Why a channel was refused. */
const REFUSED = "A profile may not use a wildcard without `allowProfileWildcards` in init().";

/** What a caller may say of its subscription. */
export interface SubscribeOptions {
    /** The channel comes from a profile, not from the code of the application. Default: `false`. */
    fromProfile?: boolean;
}

interface Subscriber {
    readonly handler: MessageHandler;
    readonly isFromProfile: boolean;
}

/**
 * Registry of channel subscriptions.
 *
 * Every subscriber of a channel receives its messages, in the order they subscribed. None can
 * take the place of another, and one that throws does not deprive the next.
 */
export class ChannelManager {
    /** The subscribers of each active channel; never an empty list. */
    private readonly _subscribers = new Map<string, Subscriber[]>();
    /** Unsubscribe functions returned by the transport for each active channel. */
    private readonly _unsubs = new Map<string, () => void>();
    /** Currently attached transport. May be null before first connection. */
    private _transport: IWsTransport | null = null;
    /** Whether a profile may use wildcards; `null` until the application has said so. */
    private _allowsWildcards: boolean | null = null;

    /**
     * @param _onMessage - Told of each message a transport delivers, before its handlers run.
     * @param _onRefused - Told of each channel of a profile that is refused, and why.
     */
    constructor(
        private readonly _onMessage?: () => void,
        private readonly _onRefused?: (channel: string, message: string) => void
    ) {}

    /** Attach a transport. Must be called before subscribe() can wire to the transport. */
    attach(transport: IWsTransport): void {
        this._transport = transport;
    }

    /**
     * Says whether the channels of a profile may hold wildcards. Those already asked for are
     * judged now.
     */
    allowProfileWildcards(isAllowed: boolean): void {
        this._allowsWildcards = isAllowed;
        if (isAllowed) return;
        for (const channel of [...this._subscribers.keys()].filter((c) => WILDCARD.test(c))) {
            if (this._remove(channel, (one) => one.isFromProfile)) {
                this._onRefused?.(channel, REFUSED);
            }
        }
    }

    /**
     * Subscribe to a named channel, beside those who already have.
     * Returns an idempotent unsubscribe function, which removes this subscriber only.
     *
     * The transport is asked for the channel again, so that a broker that keeps the last message
     * of a topic gives it to the newcomer: the others receive it again too.
     */
    subscribe(
        channel: string,
        handler: MessageHandler,
        options: SubscribeOptions = {}
    ): () => void {
        const isFromProfile = options.fromProfile === true;
        if (isFromProfile && this._allowsWildcards === false && WILDCARD.test(channel)) {
            this._onRefused?.(channel, REFUSED);
            return () => undefined;
        }
        const subscriber: Subscriber = { handler, isFromProfile };
        this._subscribers.set(channel, [...(this._subscribers.get(channel) ?? []), subscriber]);
        this._wire(channel);
        emitChannelSubscribed({ channel });
        return () => void this._remove(channel, (one) => one === subscriber);
    }

    /**
     * Unsubscribe the application from a channel, by name. No-op if it is not subscribed. The
     * subscribers that come from a profile stay: their layer removes them.
     */
    unsubscribe(channel: string): void {
        this._remove(channel, (one) => !one.isFromProfile);
    }

    /**
     * Re-subscribe all stored channels on the currently attached transport.
     * Called by ConnectionManager after a successful reconnection.
     */
    resubscribeAll(): void {
        if (!this._transport) return;
        for (const channel of this._subscribers.keys()) this._wire(channel);
    }

    /** Returns the names of all currently active channel subscriptions. */
    getSubscriptions(): string[] {
        return Array.from(this._subscribers.keys());
    }

    /** Clear all subscriptions and detach from the transport. */
    clear(): void {
        for (const unsub of this._unsubs.values()) unsub();
        this._unsubs.clear();
        this._subscribers.clear();
        this._transport = null;
        this._allowsWildcards = null;
    }

    /** Asks the attached transport for a channel, in place of the subscription it already had. */
    private _wire(channel: string): void {
        this._unwire(channel);
        if (!this._transport) return;
        const unsub = this._transport.subscribe(channel, (...message) => {
            this._onMessage?.();
            this._deliver(channel, message);
        });
        this._unsubs.set(channel, unsub);
    }

    private _unwire(channel: string): void {
        this._unsubs.get(channel)?.();
        this._unsubs.delete(channel);
    }

    private _deliver(channel: string, message: Parameters<MessageHandler>): void {
        for (const { handler } of this._subscribers.get(channel) ?? []) {
            try {
                handler(...message);
            } catch (error) {
                Log.error(`[websocket] A handler of the channel "${channel}" threw:`, error);
            }
        }
    }

    /**
     * Removes the subscribers of a channel that `isOut` names, and the channel with the last one.
     *
     * @returns Whether one was removed.
     */
    private _remove(channel: string, isOut: (subscriber: Subscriber) => boolean): boolean {
        const before = this._subscribers.get(channel) ?? [];
        const kept = before.filter((one) => !isOut(one));
        if (kept.length === before.length) return false;
        if (kept.length > 0) {
            this._subscribers.set(channel, kept);
            return true;
        }
        this._unwire(channel);
        this._subscribers.delete(channel);
        emitChannelUnsubscribed({ channel });
        return true;
    }
}
