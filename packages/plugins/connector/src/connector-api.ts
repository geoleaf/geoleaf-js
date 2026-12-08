/*!
 * GeoLeaf Connector — the singleton's API
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The connector singleton's state and the three operations the public namespace exposes.
 *
 *
 * ## Why this module exists
 *
 * `GeoLeaf.Connector` was mounted by an object literal in `entry.ts`, with
 * `openLoginModal`'s body written in place. `check-facade-purity` (INV-FACADE)
 * only sweeps packages carrying a `src/public-api.ts`: the connector thus
 * escaped the gate entirely, and a `public-api.ts` created by simply copying
 * the literal would have turned it red — its grammar only accepts a thin
 * delegate (a single call to an imported symbol), not a two-statement body.
 *
 * ## ⚠️ The state MUST live here, with its readers
 *
 * `_currentConfig` is read by five things at different moments:
 *
 *   1. `openLoginModal()`, at call time;
 *   2. the `__GEOLEAF_WORKER_HEADERS_HOOK__` hook set by `configure()` —
 *      which the CORE's worker-manager reads without ever importing this plugin;
 *   3. `isConfigured()`, invoked by the plugin registry's `healthCheck`;
 *   4. the session reader `configure()` registers for the core's pre-departure check
 *      (`session-reader.ts`), through the accessor it is handed — never a captured value;
 *   5. the renewal of an instance, each time one starts: on the API the page serves, it is the
 *      page's.
 *
 * Separating the writer from any of these readers produces a SILENT outage:
 * the hook would close over a `_currentConfig` nobody writes any more, and
 * the tile Workers would lose their authentication headers with no error and
 * no red test (the hook is only checked for PRESENCE). That is why
 * `configure`, the state and the hook are in the same file.
 *
 * ## `isConfigured()` is a function, never a value
 *
 * `entry.ts` declares `healthCheck: isConfigured`. Writing
 * `healthCheck: () => hasInstance` with a captured value would return `false`
 * forever, and the outage would be invisible: `register()` only STORES the
 * closure, it is only invoked at the boot report — inside a
 * `console.groupCollapsed`, with no test covering it.
 */

import { validateConfig, ConfigError, isPairContract, pairOptionsOf } from "./config.js";
import type { ConnectorConfig } from "./config.js";
import { TokenStore } from "./token-store.js";
import type { RefreshFn, RefreshOutcome, SessionState } from "./token-store.js";
import {
    install as installFetchInterceptor,
    uninstall as uninstallFetchInterceptor,
    getWorkerHeaders,
} from "./fetch-interceptor.js";
import { installMapLibreBridge } from "./maplibre-bridge.js";
import { AuthClient } from "./auth-client.js";
import { closeLoginModal, MODAL_CLOSED, showLoginModal } from "./login-ui.js";
import { armSessionResume, concernsSession, disarmSessionResume } from "./session-resume.js";
import { readSession, registerSessionReader } from "./session-reader.js";
import type { ConnectorSession } from "./session-reader.js";
import { armRenewalRetry, disarmRenewalRetry } from "./renewal-retry.js";
import { installCredentialButton, uninstallCredentialButton } from "./credential-button.js";
import { armSessionWarning, disarmSessionWarning } from "./session-warning.js";
import { PairSessions } from "./pair-session.js";
import { concludeStanding, startStanding } from "./session-aside.js";
import { refusalDetail } from "./session-end.js";
import { announceSignedIn, confirmSignIn, signInWith } from "./sign-in.js";
import type { SignInResult } from "./sign-in.js";

// ─── Types ────────────────────────────────────────────────────────────────────

/**
 * A configured connector — the object an integrator receives from {@link createConnector}.
 *
 * It reads the token of ITS `baseUrl` and, with `auth.endpoint`, renews it against ITS endpoint —
 * unless `configure()` holds the session of that `baseUrl`: the page's renewal then serves it.
 * It installs nothing the page shares — no fetch interception, no worker hook, no tile bridge, no renewal
 * delegate — so the `configure()` singleton's renewal is none of its business, and its
 * `destroy()` cannot end a session.
 */
export interface ConnectorInstance {
    /** Synchronous token read from RAM cache. Returns null if not loaded yet. */
    getTokenSync(): string | null;
    /** Async token read (IDB → RAM cache). Returns null if not authenticated. */
    getTokenAsync(): Promise<string | null>;
    /**
     * Deactivates this instance: its token reads return `null` from then on. It touches nothing
     * else — neither `window.fetch`, nor the stored tokens, nor the page's renewal.
     */
    destroy(): void;
}

// ─── Singleton state (global API) ────────────────────────────────────────────

let _currentInstance: ConnectorInstance | null = null;
let _currentConfig: ConnectorConfig | null = null;

/** The page's renewal, as `configure()` installed it in the store — `null` without `auth.endpoint`. */
let _pageRenewal: RefreshFn | null = null;

/**
 * The call of `configure()` in force. A call waits — for a renewal, for a login window — and a
 * later one may start meanwhile: the earlier one checks, after each wait, that it still is.
 */
let _turn = 0;

/**
 * Where the guided-reconnection listener is remembered — on `globalThis`, deliberately.
 *
 * 🛑 **A module-scoped reference is not enough, and the test suite proved it before
 * production could.** The listener lives on `document`, which outlives the module: a
 * second copy of this bundle on one page — or a module reload — would stack a listener
 * that the new instance holds no reference to, and one window would open per orphaned
 * copy. Remembering it where `document` lives makes the removal reach every previous
 * instance. Same shape as `__GEOLEAF_WORKER_HEADERS_HOOK__`, and for the same reason.
 *
 * ⚠️ **The name is a LITERAL property at each site, never a variable key**, and that is
 * not a style choice: a write shaped `host[someKey] = …` is a dynamic-key write, which
 * the prototype-pollution gate counts — rightly, since it cannot tell a constant from an
 * attacker-controlled value. The neighbouring hook is written the same way.
 */
type AuthListenerHost = { __GEOLEAF_CONNECTOR_AUTH_LISTENER__?: EventListener };
/** A login window is open. Guards against one window per failed entry of a drain. */
let _reconnecting = false;

/**
 * Re-opens the login window when the session dies, once.
 *
 * 🛑 **`geoleaf:connector:auth-error` had TWO emitters and ZERO listeners.** The
 * interceptor emits it when a renewal fails, the store when the delegate throws — and
 * nobody acted on it, so the session ended in silence at the worst possible moment: the
 * return of network, when the outbox is waiting to be pushed. The component that reopens
 * it already existed; only the link was missing.
 *
 * ⚠️ **Only when `auth.ui` was asked for.** Its absence means "the host owns the
 * interface": opening a window an integrator never requested would be more intrusive
 * than the defect being fixed.
 *
 * ⚠️ **And once.** A drain pushes the queue entry by entry; without the guard, a failed
 * tour would open one window per capture.
 */
function _wireGuidedReconnect(config: ConnectorConfig): void {
    _unwireGuidedReconnect();
    if (typeof document === "undefined" || !config.auth?.ui) return;

    const listener: EventListener = (event) => {
        // The end of ANOTHER API's session — an instance, another copy — is not this window's.
        if (_reconnecting || !concernsSession(event, config.baseUrl)) return;
        _reconnecting = true;
        void _reconnect(config).finally(() => {
            _reconnecting = false;
        });
    };
    (globalThis as AuthListenerHost).__GEOLEAF_CONNECTOR_AUTH_LISTENER__ = listener;
    document.addEventListener("geoleaf:connector:auth-error", listener);
}

/** Removes the guided-reconnection listener, whichever copy of this module attached it. */
function _unwireGuidedReconnect(): void {
    if (typeof document === "undefined") return;
    const host = globalThis as AuthListenerHost;
    const previous = host.__GEOLEAF_CONNECTOR_AUTH_LISTENER__;
    if (previous) document.removeEventListener("geoleaf:connector:auth-error", previous);
    delete host.__GEOLEAF_CONNECTOR_AUTH_LISTENER__;
}

/**
 * Shows the login window, and never throws: it runs from an event listener. A window the user
 * closes is an answer, not a fault; one that cannot open — the host's `mount()` threw — is said,
 * and the next `auth-error` tries again.
 */
async function _reconnect(config: ConnectorConfig): Promise<void> {
    try {
        await showLoginModal(config);
    } catch (error) {
        if ((error as Error | undefined)?.message === MODAL_CLOSED) return;
        console.warn("[GeoLeaf Connector] The login window could not be opened:", error);
    }
}

// ─── The renewal of a configuration ──────────────────────────────────────────

/**
 * The renewal of a configuration's session, or `null` without `auth.endpoint`.
 *
 * Built for `configure()`, which installs it as the PAGE's, and for each `createConnector()`
 * instance, which keeps it to itself — one body, so the renewal logic lives in one place.
 *
 * Under `contract: "pair"` it is `pair-session.ts`'s: one renewal per device, the refresh token
 * read under the lock and rotated at each call.
 */
function _renewalFor(config: ConnectorConfig): RefreshFn | null {
    const renew = _contractRenewal(config);
    if (!renew) return null;
    // 🛑 A RENEWAL SERVES ITS OWN SESSION. The page's is installed for every read the store makes,
    // and a request of the previous configuration — a tile hook, a relaunch — may ask for ITS
    // session after a new `configure()`: that session's token would then be presented to the
    // server of this one.
    return (baseUrl) =>
        baseUrl === config.baseUrl ? renew(baseUrl) : Promise.resolve({ verdict: "unavailable" });
}

/** The renewal of `config`'s token contract, or `null` without `auth.endpoint`. */
function _contractRenewal(config: ConnectorConfig): RefreshFn | null {
    if (!config.auth?.endpoint) return null;
    const pair = pairOptionsOf(config);
    if (pair) return PairSessions.renewal(pair);
    return async (baseUrl: string): Promise<RefreshOutcome> => {
        // 🛑 THE RAW RECORD, NOT `getTokenSync`. The whole point of a refresh is to
        // trade an EXPIRED token for a fresh one — and `getTokenSync` evicts an expired
        // entry and returns `null`, so the delegate gave up before reaching the network
        // in exactly the case it exists for. `load()` returns the record as stored,
        // expiry included: the server is the one that arbitrates, and that is what a
        // refresh endpoint is FOR.
        const stored = await TokenStore.load(baseUrl);
        const presented = stored?.token;
        if (!presented || !config.auth?.endpoint) return { verdict: "absent" };
        const { endpoint, readRefusal } = config.auth;
        const result = await AuthClient.refresh(endpoint, presented, readRefusal);
        if (result.verdict === "refused") {
            const detail = refusalDetail(result.status, result.code);
            return { verdict: "refused", presented, cause: "refused", ...detail };
        }
        if (result.verdict === "unavailable") return { verdict: "unavailable" };

        // ⚠️ Stored only if the session is still the one this renewal presented: a sign-out
        // (or a sign-in) completed during the flight wins, and nothing is announced.
        const expiresAt = Date.now() + result.expiresIn * 1000;
        if (!(await TokenStore.saveIfCurrent(baseUrl, presented, result.token, expiresAt))) {
            return { verdict: "superseded" };
        }
        if (typeof document !== "undefined") {
            document.dispatchEvent(
                new CustomEvent("geoleaf:connector:token-refreshed", { detail: { baseUrl } })
            );
        }
        return { verdict: "renewed", token: result.token };
    };
}

/** The page's configuration when it holds the session of `baseUrl`, with its renewal. */
function _pageSession(baseUrl: string): { config: ConnectorConfig; renew: RefreshFn } | null {
    if (!_pageRenewal || _currentConfig?.baseUrl !== baseUrl) return null;
    return { config: _currentConfig, renew: _pageRenewal };
}

/** Whether two configurations renew a session the same way: one contract, one renewal route. */
function _renewsAlike(a: ConnectorConfig, b: ConnectorConfig): boolean {
    if (isPairContract(a) !== isPairContract(b)) return false;
    return isPairContract(a)
        ? a.auth?.refreshEndpoint === b.auth?.refreshEndpoint
        : a.auth?.endpoint === b.auth?.endpoint;
}

/**
 * The renewal an instance reads with: the page's while the page holds the session, its own
 * otherwise.
 *
 * 🛑 **A SESSION IS A `baseUrl`'S, AND AN INSTANCE BROUGHT ITS OWN SERVER TO THE PAGE'S.** Declared
 * on the same API with other routes, it presented the page's token to them: a refusal ended a
 * session the page's server was renewing, an outage paused the page's renewals, an answer lost
 * ended a `"pair"` session — and the token had gone to a route the page never declared.
 *
 * ⚠️ DECIDED WHEN A RENEWAL STARTS, never when the instance is created: `configure()` may come
 * after it, or move to another API. What it cannot undo is a renewal the instance made BEFORE the
 * page was configured.
 */
function _instanceRenewal(config: ConnectorConfig): RefreshFn | null {
    const own = _renewalFor(config);
    if (!own) return null;
    let told = false;
    return (baseUrl) => {
        const page = _pageSession(baseUrl);
        if (!page) return own(baseUrl);
        if (!told && !_renewsAlike(config, page.config)) {
            told = true;
            console.warn(
                "[GeoLeaf Connector] createConnector() was given the API of configure() with " +
                    "other authentication routes: the session is the page's, and is renewed " +
                    "through the page's routes. Those of the instance are not used."
            );
        }
        return page.renew(baseUrl);
    };
}

// ─── createConnector — ESM named export ──────────────────────────────────────

/**
 * Creates a ConnectorInstance from a validated config, outside the `GeoLeaf.Connector`
 * singleton: it installs no fetch interception, no worker hook, no tile bridge and no renewal
 * delegate — its reads renew against its own `auth.endpoint` — and never opens the login
 * window, `auth.ui` included. Intended for advanced integrators.
 *
 * While `configure()` holds the session of the same `baseUrl`, its reads renew as the page does,
 * and a warning says so once when its own routes differ.
 *
 * 🛑 An instance used to install its renewal in place of the PAGE's, and its `destroy()` to
 * remove the page's whoever had installed it: the singleton's next 401 found nothing to renew
 * with, and ended a session no server had refused. The page's renewal belongs to `configure()`.
 */
export function createConnector(config: ConnectorConfig): ConnectorInstance {
    validateConfig(config);
    let _active = true;
    // Passed to its reads — `null` would mean none, never the page's.
    const renew = _instanceRenewal(config);

    return {
        getTokenSync(): string | null {
            if (!_active) return null;
            if (config.getToken) {
                const result = config.getToken();
                // async getToken cannot be used synchronously — return null
                if (result instanceof Promise) return null;
                return result;
            }
            return TokenStore.getTokenSync(config.baseUrl);
        },

        async getTokenAsync(): Promise<string | null> {
            if (!_active) return null;
            if (config.getToken) {
                return config.getToken();
            }
            return TokenStore.getTokenAsync(config.baseUrl, { renew });
        },

        destroy(): void {
            _active = false;
        },
    };
}

// ─── configure — global singleton ────────────────────────────────────────────

/**
 * Initializes the Connector singleton.
 * Installs window.fetch monkey-patch, Worker headers hook and the page's renewal — none without
 * `auth.endpoint`; it alone installs and removes that one.
 * With `auth.endpoint`, tells the core's pre-departure check the session it holds
 * (`GeoLeaf.Sync.registerSessionReader`, core ≥ 3.11.0).
 * Under `"pair"` with auth.sharedSession "notify", a tab that holds no session takes none from
 * the others (`session-aside.ts`).
 * If no session is stored (or it was refused): shows the login modal when auth.ui asks for it,
 * rejects with a ConfigError otherwise — or resolves signed out with auth.requireSession: false.
 */
export async function configure(config: ConnectorConfig): Promise<void> {
    validateConfig(config);
    const turn = ++_turn;
    _teardown();
    _currentConfig = config;

    // ⚠️ THE DELEGATE COMES FIRST. The warm-up that read the store used to run before it was
    // wired, so an expired token could not be renewed by it; the session is now read ONCE,
    // with the renewal possible from that very read. ⚠️ SET ON EVERY CALL, `null` without
    // `auth.endpoint`: the page's renewal is this function's alone to install and to remove.
    _pageRenewal = _renewalFor(config);
    TokenStore._setRefreshFn(_pageRenewal);
    // Whether this tab takes the session another one opens — settled before the first message.
    startStanding(config.baseUrl, config.auth?.sharedSession === "notify");
    // The pairs other tabs renew reach this one — before the first read below, which may wait
    // for another tab's renewal under the lock.
    if (isPairContract(config)) PairSessions.armChannel(config.baseUrl);
    else PairSessions.disarmChannel();

    // The captures a dead session set aside come back when the operator does — the core
    // cannot see that moment, this plugin can (`session-resume.ts`). ⚠️ ARMED BEFORE THE
    // SESSION IS READ: a renewal at boot emits `token-refreshed`, and the queue the previous
    // session set aside must hear it.
    armSessionResume(config.baseUrl);
    // The pre-departure check learns the session from this plugin when it holds it.
    registerSessionReader(() => _currentConfig);

    // Warm up RAM cache from IDB (required before the MapLibre bridge and the worker hook,
    // which read it synchronously) — and learn what the session is.
    const session = config.auth?.endpoint ? await TokenStore.resolveSession(config.baseUrl) : null;
    // A later `configure()` is in force: what this one would install is no longer asked for.
    if (turn !== _turn) return;
    concludeStanding(
        config.baseUrl,
        session !== null && (session.token !== null || session.verdict === "unavailable")
    );

    // Install fetch monkey-patch
    installFetchInterceptor(config);

    // Install Worker headers hook on globalThis
    // worker-manager.ts reads this via __GEOLEAF_WORKER_HEADERS_HOOK__ (no import of this plugin)
    // It hands the core's capabilities over: whether an asynchronous `getToken` may answer
    // with a promise depends on the core that calls it (`getWorkerHeaders`).
    (globalThis as Record<string, unknown>)["__GEOLEAF_WORKER_HEADERS_HOOK__"] = (
        url: string,
        capabilities?: { readonly acceptsPromise?: boolean }
    ): ReturnType<typeof getWorkerHeaders> => {
        if (!_currentConfig) return undefined;
        return getWorkerHeaders(url, _currentConfig, capabilities);
    };

    // Install the MapLibre bridge — the token's path for tiles loaded in MapLibre's worker
    installMapLibreBridge(config);

    // ⚠️ DECIDED AFTER INSTALLING. A login window the user closes rejects `configure()`;
    // installed after it, nothing would inject a token obtained later by `openLoginModal()`. The
    // credential button is part of it: it is what reopens the window the user closed.
    // Idempotent, no-op if not enabled.
    installCredentialButton(config);

    // 🛑 A SESSION REFUSED AT STARTUP IS OVER, AND IT IS SAID. It used to stay stored — presented
    // again at every load, which under `"pair"` is the replay a server takes for a theft — and no
    // event told the host. (`"pair"` ended it during the read: nothing is left to declare.)
    if (session?.token === null && session.verdict === "refused") {
        await TokenStore.declareSessionDead(
            config.baseUrl,
            session,
            "Authentication failed — the stored session was refused at startup."
        );
    }
    // ⚠️ AFTER that declaration: what opens a window at startup is `_settleSession` below, which
    // knows whether the host asked for none.
    _wireGuidedReconnect(config);
    // The end of a `"pair"` session is said before it comes, with a way to extend it.
    armSessionWarning(config);

    if (config.getToken) await config.getToken();
    else if (session) await _settleSession(config, session);
    if (turn !== _turn) return;

    _currentInstance = createConnector(config);
}

/**
 * Takes down what the previous call installed — whatever became of it.
 *
 * 🛑 It used to run only when that call had FINISHED. One that threw (no session, no window), or
 * whose window was dismissed, had installed everything and finished nothing: the next call made
 * its first renewal with the previous interceptor in place, and the « UI only » credential button
 * of the boot was never replaced by a first `configure()`.
 */
function _teardown(): void {
    // A relaunch armed for the previous session must not renew this one.
    disarmRenewalRetry();
    _unwireGuidedReconnect();
    disarmSessionResume();
    disarmSessionWarning();
    uninstallCredentialButton();
    uninstallFetchInterceptor();
    // Its window too: left on screen, the next call joined it and signed in to the wrong server.
    closeLoginModal();
    _currentInstance?.destroy();
    _currentInstance = null;
    _currentConfig = null;
}

/**
 * What `configure()` does with the session it found, in `auth.endpoint` mode.
 *
 * 🛑 **A stored session whose renewal cannot be reached is NOT an absence** — with or without
 * `auth.ui`. Opening the application with no network, the token expired in the night, used to
 * block on a login window that needs the very network that is missing; closing it rejected
 * `configure()`, and without `auth.ui` the host received the same `ConfigError` as a device
 * never signed in. The session is kept instead, and the next request — or the network's return
 * — renews it.
 *
 * No session at all, or one the server refused: nothing when the host starts without one
 * (`auth.requireSession: false`), the login window when `auth.ui` asks for it, else the
 * `ConfigError` that names the problem where it is (CN-16).
 */
async function _settleSession(config: ConnectorConfig, session: SessionState): Promise<void> {
    if (session.token !== null) return;
    if (session.verdict === "unavailable") {
        armRenewalRetry(config.baseUrl);
        return;
    }
    if (config.auth?.requireSession === false) return;
    if (config.auth?.ui) {
        await showLoginModal(config);
        return;
    }
    throw new ConfigError(
        "[GeoLeaf Connector] No valid token found and auth.ui is not enabled. " +
            "Configure auth.ui: true to show the login modal, auth.requireSession: false to start " +
            "signed out, or provide a valid token."
    );
}

// ─── Surface consumed by the public namespace ────────────────────────────────

/**
 * Opens the login window on demand.
 *
 * Resolves once authenticated, rejects if the user closes the window.
 * Requires a prior `configure()` carrying an `auth` configuration.
 * When the window is already on screen, the call joins it: no second window is opened, and
 * the promise settles with that window.
 */
export async function openLoginModal(): Promise<void> {
    if (!_currentConfig?.auth) {
        throw new ConfigError(
            "[GeoLeaf Connector] openLoginModal() requires auth to be configured. " +
                "Call GeoLeaf.Connector.configure() with auth first."
        );
    }
    return showLoginModal(_currentConfig);
}

/** The configuration in force, with its `auth` — or the `ConfigError` a sign-in throws. */
function _authConfig(method: string): ConnectorConfig {
    if (!_currentConfig?.auth) {
        throw new ConfigError(
            `[GeoLeaf Connector] ${method}() requires auth to be configured. ` +
                "Call GeoLeaf.Connector.configure() with auth first."
        );
    }
    return _currentConfig;
}

/**
 * Signs in without the login window, for a host that keeps its own screen.
 *
 * The same exchange as the window's, under the configured contract: on success the session is
 * stored and `geoleaf:connector:authenticated` is emitted. Under `auth.secondFactor`, a server
 * that asks for a second step makes it resolve with `status: "second-factor"` and the challenge,
 * to hand back to {@link confirmSecondFactor} with the code the user types — nothing is stored
 * meanwhile, and the password is not kept.
 *
 * A refusal rejects with an `AuthError` (`status`, `code`, `problem`), and is NOT announced as
 * `login-failed`: the host that called is the one told.
 *
 * @param login - The identifier.
 * @param password - The password — sent once, never kept.
 * Rejects with a `ConfigError` when `configure()` set no `auth`.
 *
 * @returns `{ status: "signed-in" }`, or `{ status: "second-factor", challenge, expiresIn? }`.
 */
export async function signIn(login: string, password: string): Promise<SignInResult> {
    const config = _authConfig("signIn");
    const result = await signInWith(config, login, password);
    if (result.status === "signed-in") announceSignedIn(config);
    return result;
}

/**
 * Sends the code of a second step, after {@link signIn} resolved with `"second-factor"`.
 *
 * On success the session is stored — it renews like any other — and
 * `geoleaf:connector:authenticated` is emitted. A refusal rejects with an `AuthError` whose
 * `code` is the server's: `auth.secondFactor.invalidCodeRefusal` keeps the challenge for another
 * try, `expiredRefusal` asks for `signIn()` again. The error never carries the challenge.
 *
 * @param challenge - The challenge `signIn()` returned, as is.
 * Rejects with a `ConfigError` when `configure()` set no `auth`.
 *
 * @param code - The code the user typed.
 */
export async function confirmSecondFactor(challenge: string, code: string): Promise<void> {
    const config = _authConfig("confirmSecondFactor");
    await confirmSignIn(config, challenge, code);
    announceSignedIn(config);
}

/**
 * The session this plugin holds, as it is stored — nothing is renewed and nothing is sent.
 *
 * `absent` is the one state in which no token can reach this page without a sign-in — here, or
 * in another tab unless `auth.sharedSession` is `"notify"`. A stored session whose renewal cannot
 * be reached right now is NOT absent, and the next request may renew it. A host that must not run
 * a third-party script beside a token decides on that state, under `"notify"`.
 *
 * Never the token itself: a host that needs one to call its API goes through `fetch`.
 *
 * @returns The state and, when it is known, the expiry; `null` before `configure()` and in
 *   `getToken` mode, where the host alone knows.
 */
export async function getSession(): Promise<ConnectorSession | null> {
    return readSession(_currentConfig);
}

/**
 * Ends the session: the stored token is erased and the host is told.
 *
 * Under `contract: "pair"` the session is erased in every tab of the device, then the refresh
 * token is revoked at `auth.revokeEndpoint` when one is set. The erasure comes first and does
 * not depend on the server's answer: a revocation that fails or times out (15 seconds) still
 * leaves the device signed out. A database that refuses the erasure keeps the token a reload
 * would resume: that is said in the console, and under `"pair"` the revocation still goes — with
 * the tab's own copy of the refresh token when the database cannot even be read.
 *
 * 🛑 **THERE WAS NO WAY TO END A SESSION.** The public surface carried `configure` and
 * `openLoginModal` only; `TokenStore.clear` had a single caller — the 401 path — and the
 * store's own docblock states that "sign-out must clear it here and not only in memory".
 * A device handed back, lent or lost kept a valid Bearer until its expiry, with no
 * gesture able to revoke it locally.
 *
 * ⚠️ **In `getToken` mode it erases NOTHING, and that is not a gap.** There, the host
 * owns the token and the plugin holds no copy of it — the property decision ⑧ of the CDC
 * defends by refusing `setToken`. Clearing a store the plugin does not own would be
 * theatre, and calling it a sign-out would misname what happened.
 *
 * ⚠️ It does **not** purge cached field data: that is a separate decision, with its own
 * confirmation to obtain (an outbox may hold captures no server has yet). It is named
 * here rather than half-done.
 *
 * Reached through the namespace the plugin mounts — `GeoLeaf.Connector.logout()`.
 *
 * ⚠️ **No `@example` here, and the absence is measured.** Examples are COMPILED by the
 * documentation gate, and the core's ambient declaration types this plugin's namespace
 * as `unknown` (like the fourteen others), so any example written through it fails to
 * typecheck. Writing one with a cast would teach a wart; writing one through an ESM
 * import would be false, since the package exports only `createConnector`. The honest
 * form is prose until the namespace carries a type.
 *
 * @returns Resolves once the token is gone — under `"pair"`, once the revocation concluded
 *   too; `geoleaf:connector:signed-out` is emitted as soon as the erasure is done. Never throws — a sign-out that fails on an
 *   unconfigured plugin has nothing to report.
 */
export async function logout(): Promise<void> {
    const config = _currentConfig;
    if (!config || config.getToken) return;
    // Before the erasure: a relaunch firing in between would renew the session being ended.
    disarmRenewalRetry();
    const emitSignedOut = (): void => {
        if (typeof document === "undefined") return;
        document.dispatchEvent(
            new CustomEvent("geoleaf:connector:signed-out", { detail: { baseUrl: config.baseUrl } })
        );
    };
    if (isPairContract(config)) {
        await _erased(PairSessions.end(config.baseUrl, config.auth?.revokeEndpoint, emitSignedOut));
        return;
    }
    if (!(await TokenStore.clear(config.baseUrl))) {
        console.warn(
            "[GeoLeaf Connector] Sign-out could not erase the token from this device's database: " +
                "a reload would resume the session until the token expires."
        );
    }
    emitSignedOut();
}

/**
 * Waits for a `"pair"` sign-out — erasure, then revocation — and swallows what the
 * revocation concluded: the sign-out never throws, and the erasure has happened by then.
 */
async function _erased(revocation: Promise<boolean>): Promise<void> {
    try {
        await revocation;
    } catch {
        // `PairSessions.end` erases before it revokes, and neither throws: a database that
        // refuses the erasure is said in the console there, not thrown.
    }
}

/**
 * Puts the credential button of a configured connector back in the bars of the application
 * now starting — the one `configure()` installed left with the bars of the previous one.
 *
 * Reads `_currentConfig` here, with its writer (see the header). Idempotent.
 *
 * @returns `true` when a configuration is in force — its button is then the one to show, if it
 *   asks for one. That includes a `configure()` that threw or whose window was dismissed: it
 *   installed everything, and the button is what reopens the window.
 */
export function reinstallCredentialButton(): boolean {
    if (!_currentConfig) return false;
    installCredentialButton(_currentConfig);
    return true;
}

/**
 * `true` as soon as a `configure()` succeeded. Read by the plugin registry's `healthCheck`.
 *
 * ⚠️ Exported as a FUNCTION and not a value: the registry stores the closure
 * and only invokes it at the boot report. A captured value would stay `false`
 * forever, with no test seeing it.
 */
export function isConfigured(): boolean {
    return _currentInstance !== null;
}
