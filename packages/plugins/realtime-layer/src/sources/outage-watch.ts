/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * OutageWatch — when a stream a server pushes to has to say that it stopped answering.
 *
 * Both push transports reconnect by themselves, and most cuts last a second: a proxy that closes an
 * idle stream is not an outage. The transport says so once an attempt to come back has failed too,
 * or once it gave up; this class then holds the rule polling follows — once per outage, and never
 * for a device without network, which says so itself.
 */
export class OutageWatch {
    private _handler: (() => void) | null = null;
    private _isOut = false;

    /** Registers what is called when the source stops answering. */
    onOutage(handler: () => void): void {
        this._handler = handler;
    }

    /**
     * The source did not answer.
     *
     * @param isFinal - The transport gave up: nothing will report it again, so an outage met
     *   without network is said when the network returns.
     */
    failed(isFinal: boolean): void {
        window.removeEventListener("online", this._sayIt);
        if (navigator.onLine) this._sayIt();
        else if (isFinal) window.addEventListener("online", this._sayIt, { once: true });
    }

    /** The source answers, or was stopped: the next outage is a new one. Says nothing. */
    reset(): void {
        window.removeEventListener("online", this._sayIt);
        this._isOut = false;
    }

    private readonly _sayIt = (): void => {
        if (this._isOut) return;
        this._isOut = true;
        this._handler?.();
    };
}
