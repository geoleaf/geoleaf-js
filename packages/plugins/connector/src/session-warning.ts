/*!
 * GeoLeaf Connector — the end of a session, said before it comes
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Warns the user before a `"pair"` session reaches its end, and lets them extend it.
 *
 * Under the `"pair"` contract the session lasts as long as its refresh token: renewals keep the
 * access token fresh, but nothing renews past the refresh token's own expiry
 * (`refreshExpiresAt`, from the server's `refreshExpiresIn` or the host's `auth.refreshLifetime`).
 * At that moment the session simply ended — a form half filled in, a capture about to be sent,
 * and the next request answered by a sign-in window. A user who needs more time had no way to
 * know it was coming, nor to ask for it.
 *
 * {@link WARN_BEFORE_MS} before that expiry, a dialog says when the session ends and offers to
 * extend it — a new sign-in, the only thing that can give a refresh token a new lifetime — or to
 * be left alone.
 *
 * ⚠️ **Only under `"pair"`, and only when the expiry is known.** The single-token contract has
 * no refresh token, and in `getToken` mode the session is the host's: it alone knows its end,
 * and warning about it is its own to do.
 *
 * ⚠️ **Re-read at each event, never captured.** A renewal may move the expiry (a server that
 * declares `refreshExpiresIn` at every renewal slides it), a sign-in sets a new one, a sign-out
 * removes it: the timer is set again from the store each time.
 */

import {
    adoptStylesheet,
    createModalShell,
    getActiveLang,
    tLabel as t,
} from "@geoleaf/host-runtime";
import { isPairContract } from "./config.js";
import type { ConnectorConfig } from "./config.js";
import { readSession } from "./session-reader.js";
import { showLoginModal } from "./login-ui.js";

/** How long before the end of the session the warning comes. */
const WARN_BEFORE_MS = 5 * 60 * 1000;

/** The longest delay `setTimeout` keeps; a longer one fires at once. */
const MAX_DELAY_MS = 2 ** 31 - 1;

/** What sets the timer again: the session began, was renewed — or ended. */
const RESCHEDULE_ON = [
    "geoleaf:connector:authenticated",
    "geoleaf:connector:token-refreshed",
    "geoleaf:connector:signed-out",
    "geoleaf:connector:auth-error",
] as const;

const CSS = `
.gc-session-warning {
  max-width: 420px;
  padding: 1.5rem;
  box-sizing: border-box;
}
.gc-session-warning h2 {
  margin: 0 0 0.75rem;
  font-size: 1.125rem;
  font-weight: 600;
}
.gc-session-warning p {
  margin: 0 0 1.25rem;
  font-size: 0.9375rem;
  line-height: 1.4;
}
.gc-session-warning__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  justify-content: flex-end;
}
.gc-session-warning__actions button {
  min-height: 36px;
  padding: 0.5rem 1rem;
  border-radius: 6px;
  font: inherit;
  cursor: pointer;
  border: 1px solid var(--gl-color-border-strong, rgba(15, 23, 42, 0.18));
  background: var(--gl-color-bg-surface, #ffffff);
  color: var(--gl-color-text-main, #0f172a);
}
.gc-session-warning__actions .gc-session-warning__extend {
  border-color: transparent;
  background: var(--gl-color-accent, #3b82f6);
  color: var(--gl-color-accent-contrast, #ffffff);
}
.gc-session-warning__actions button:focus-visible {
  outline: 2px solid var(--gl-color-focus-ring, var(--gl-color-accent, #3b82f6));
  outline-offset: 2px;
}
`;

let _config: ConnectorConfig | null = null;
let _timer: ReturnType<typeof setTimeout> | null = null;
let _closeOpen: (() => void) | null = null;
/** Bumped at each scheduling: a read that comes back after a newer one is dropped. */
let _turn = 0;

/** The hour and minute the session ends, in the active language. */
function _timeOf(at: number): string {
    return new Date(at).toLocaleTimeString(getActiveLang(), { hour: "2-digit", minute: "2-digit" });
}

/** Shows the warning for a session that ends at `expiresAt`. */
function _show(config: ConnectorConfig, expiresAt: number): void {
    _closeOpen?.();
    // CSP-safe constructable stylesheet, adopted at the first warning (static string).
    adoptStylesheet(CSS, "gc-session-warning");
    let shell: ReturnType<typeof createModalShell> | null = null;
    const close = (): void => {
        shell?.close();
        shell = null;
        _closeOpen = null;
    };
    shell = createModalShell({
        role: "alertdialog",
        panelClass: "gc-session-warning",
        onDismiss: close,
        fill(panel) {
            const title = document.createElement("h2");
            title.textContent = t("connector.session.expiringTitle", "Votre session va expirer");
            const text = document.createElement("p");
            text.textContent = t(
                "connector.session.expiringText",
                "Elle se termine à {time}. Reconnectez-vous pour la prolonger."
            ).replace("{time}", _timeOf(expiresAt));
            const actions = document.createElement("div");
            actions.className = "gc-session-warning__actions";
            const later = document.createElement("button");
            later.type = "button";
            later.textContent = t("connector.session.later", "Plus tard");
            later.addEventListener("click", close);
            const extend = document.createElement("button");
            extend.type = "button";
            extend.className = "gc-session-warning__extend";
            extend.textContent = t("connector.session.extend", "Prolonger la session");
            extend.addEventListener("click", () => {
                close();
                // A dismissed window is the user's answer: the session ends at its time.
                showLoginModal(config).catch(() => undefined);
            });
            actions.append(later, extend);
            panel.append(title, text, actions);
            return { title, description: text, initialFocus: extend };
        },
    });
    _closeOpen = close;
}

/** Reads the session and sets the timer for its warning. */
async function _schedule(): Promise<void> {
    const config = _config;
    if (_timer) clearTimeout(_timer);
    _timer = null;
    if (!config) return;
    const turn = ++_turn;
    const session = await readSession(config);
    if (turn !== _turn || config !== _config) return;
    if (session?.state !== "valid" || session.expiresAt === null) {
        _closeOpen?.();
        return;
    }
    const expiresAt = session.expiresAt;
    const delay = expiresAt - WARN_BEFORE_MS - Date.now();
    if (delay <= 0) {
        _show(config, expiresAt);
        return;
    }
    // Past `setTimeout`'s range the timer is set again on firing, not shown.
    _timer = setTimeout(
        () => (delay > MAX_DELAY_MS ? void _schedule() : _show(config, expiresAt)),
        Math.min(delay, MAX_DELAY_MS)
    );
}

/** Whether an event of the connector concerns the session watched. */
function _onSessionEvent(event: Event): void {
    const baseUrl = (event as CustomEvent<{ baseUrl?: string }>).detail?.baseUrl;
    if (baseUrl !== undefined && baseUrl !== _config?.baseUrl) return;
    void _schedule();
}

/**
 * Watches the end of the session of `config`, when it is a `"pair"` session this plugin holds.
 *
 * @param config - The configuration in force.
 * @example
 * armSessionWarning(config); // in configure(), once the session is read
 */
export function armSessionWarning(config: ConnectorConfig): void {
    disarmSessionWarning();
    if (!isPairContract(config) || !config.auth?.endpoint || config.getToken) return;
    _config = config;
    for (const name of RESCHEDULE_ON) document.addEventListener(name, _onSessionEvent);
    void _schedule();
}

/**
 * Stops watching: the timer is cleared, a warning on screen is closed.
 *
 * @example
 * disarmSessionWarning(); // in configure()'s teardown
 */
export function disarmSessionWarning(): void {
    for (const name of RESCHEDULE_ON) document.removeEventListener(name, _onSessionEvent);
    if (_timer) clearTimeout(_timer);
    _timer = null;
    _config = null;
    _turn++;
    _closeOpen?.();
}
