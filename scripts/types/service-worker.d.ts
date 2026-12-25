/**
 * The scope `sw-core.js` runs in, for the type checker.
 *
 * The `WebWorker` library types `self` as a plain worker scope: a service worker reads
 * `registration`, `clients` and `skipWaiting` on it, and hears `install`, `activate`, `fetch`
 * and `message` with their own event types. The file is a classic script, so it cannot import a
 * narrower `self`; the worker scope is widened here instead, by interface merging, for the one
 * file this configuration checks.
 */

interface WorkerGlobalScope {
    readonly registration: ServiceWorkerRegistration;
    readonly clients: Clients;
    skipWaiting(): Promise<void>;
}

interface WorkerGlobalScopeEventMap {
    install: ExtendableEvent;
    activate: ExtendableEvent;
    fetch: FetchEvent;
    message: ExtendableMessageEvent;
}

/** Replaced at build time; absent when the file is served as written. */
declare const __SW_DEBUG__: boolean | undefined;
