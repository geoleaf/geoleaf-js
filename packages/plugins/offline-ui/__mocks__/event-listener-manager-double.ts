/**
 * Shim mock for @core/utils/event-listener-manager
 * Provides a functional `events` object backed by real addEventListener.
 */
const events = {
    on(
        target: EventTarget | null,
        event: string,
        handler: EventListenerOrEventListenerObject,
        capture?: boolean,
        _label?: string
    ) {
        if (!target) return null;
        target.addEventListener(event, handler, capture || false);
        return () => target.removeEventListener(event, handler, capture || false);
    },
    off(idOrCleanup: unknown) {
        if (typeof idOrCleanup === "function") idOrCleanup();
        return true;
    },
};

export { events };
