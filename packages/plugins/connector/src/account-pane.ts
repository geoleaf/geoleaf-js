/*!
 * GeoLeaf Connector — Account panel
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The account of the user, reached from the settings: the sign-in form while there is no session,
 * the session and the way to end it once there is one.
 *
 * The panel exists for the sessions the plugin holds. In `getToken` mode the session is the
 * host's, and without `configure()` there is nothing to sign in to: the function then only says
 * that it was asked for, and the host answers.
 */
import {
    adoptStylesheet,
    createEl,
    getUINotifications,
    hidePane,
    isPaneShown,
    parkElements,
    registerPane,
    showPane,
    tLabel,
} from "@geoleaf/host-runtime";

import type { ConnectorConfig } from "./config.js";
import { loginUiOf } from "./config.js";
import { closeLoginModal, showLoginModal } from "./login-ui.js";
import { signOut } from "./session-sign-out.js";
import { TokenStore } from "./token-store.js";

/** The panel, by the id of the menu function that opens it. */
export const ACCOUNT = "connector.account";

const _CSS = `
.gc-account {
  padding: 12px;
  font-family: var(--gl-font-family, system-ui, sans-serif);
  font-size: 0.875rem;
  color: var(--gl-color-text-main, #0f172a);
}
.gc-account__state {
  margin: 0 0 12px;
}
.gc-account__state:empty {
  display: none;
}
/* The panel already has a name and a close button: the form is shown without its own. */
.gc-account .gc-modal {
  padding: 0;
}
.gc-account .gc-modal h2,
.gc-account .gc-close {
  display: none;
}
.gc-account .gc-account__sign-out {
  width: 100%;
  min-height: 44px;
  background: transparent;
  color: var(--gl-color-text-main, #0f172a);
  border: 1px solid var(--gl-color-border-strong, rgba(15,23,42,0.22));
  border-radius: 6px;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}
.gc-account .gc-account__sign-out[hidden] {
  display: none;
}
`;

/** What the panel is made of. */
interface AccountElements {
    readonly root: HTMLElement;
    readonly state: HTMLElement;
    readonly form: HTMLElement;
    readonly signOutBtn: HTMLButtonElement;
}

/** The configuration in force, `null` before `configure()`. */
let _config: ConnectorConfig | null = null;
let _els: AccountElements | null = null;
/** The form on screen is the panel's: closing the panel closes it. */
let _isAsking = false;

/**
 * Whether the account is asked for, by the configuration or by the profile.
 *
 * @param config - The configuration in force, `null` before `configure()`.
 * @returns `true` when either one asks for it.
 */
export function isAccountWanted(config: ConnectorConfig | null): boolean {
    if (config?.auth?.credentialButton?.enabled === true) return true;
    // The core merges `ui.json` into the active profile.
    const { GeoLeaf } = globalThis as {
        GeoLeaf?: {
            Config?: {
                getActiveProfile?(): { ui?: { showCredentialButton?: unknown } } | null;
            };
        };
    };
    return GeoLeaf?.Config?.getActiveProfile?.()?.ui?.showCredentialButton === true;
}

const _hasEndpoint = (
    config: ConnectorConfig | null
): config is ConnectorConfig & { auth: object } => Boolean(config?.auth?.endpoint?.trim());

/** The session held for the API, as stored — nothing is renewed. */
const _isSignedIn = (): boolean =>
    _config !== null && TokenStore.getTokenSync(_config.baseUrl) !== null;

function _build(): AccountElements {
    adoptStylesheet(_CSS, "gc-account-style");
    const root = createEl("div", "gc-account");
    const state = createEl("p", "gc-account__state");
    state.setAttribute("role", "status");
    const form = createEl("div", "gc-account__form");
    const signOutBtn = createEl("button", "gc-account__sign-out");
    signOutBtn.type = "button";
    signOutBtn.textContent = tLabel("connector.account.signOut", "Se déconnecter");
    signOutBtn.addEventListener("click", () => {
        if (_config) void signOut(_config);
    });
    root.append(state, form, signOutBtn);
    parkElements(root);
    return { root, state, form, signOutBtn };
}

/** Puts the sign-in form in the panel, until a session comes or the panel closes. */
async function _ask(config: ConnectorConfig, mount: HTMLElement): Promise<void> {
    if (_isAsking) return;
    _isAsking = true;
    try {
        const ui = { ...loginUiOf(config), mount };
        await showLoginModal({ ...config, auth: { ...config.auth, ui } } as ConnectorConfig);
    } catch {
        // Dismissed in the form (Escape): the panel leaves with it — after the key has been
        // heard by everyone, or it would close what is under the panel too.
        setTimeout(() => {
            if (!_isAsking && !_isSignedIn()) hidePane(ACCOUNT);
        });
    } finally {
        _isAsking = false;
    }
}

/** Shows the session, or asks for one. */
function _render(): void {
    if (!_els || !_config) return;
    const isSignedIn = _isSignedIn();
    _els.state.textContent = isSignedIn
        ? tLabel("connector.button.signedIn", "Session ouverte")
        : "";
    _els.signOutBtn.hidden = !isSignedIn;
    if (!isSignedIn) void _ask(_config, _els.form);
}

function _onSessionChange(event: Event): void {
    const { baseUrl } = (event as CustomEvent<{ baseUrl?: string }>).detail ?? {};
    if (baseUrl === _config?.baseUrl && isPaneShown(ACCOUNT)) _render();
}

const _SESSION_EVENTS = [
    "geoleaf:connector:authenticated",
    "geoleaf:connector:token-refreshed",
    "geoleaf:connector:signed-out",
    "geoleaf:connector:auth-error",
] as const;

/** The token of the session, wherever it lives: this plugin's store, or the host. */
async function _tokenOf(config: ConnectorConfig | null): Promise<string | null | undefined> {
    if (_hasEndpoint(config)) return TokenStore.getTokenAsync(config.baseUrl);
    if (!config?.getToken) return null;
    return Promise.resolve(config.getToken()).catch(() => null);
}

/**
 * The user asks for their account: said to the page (`geoleaf:connector:credential-button-clicked`),
 * then shown when the session is this plugin's.
 *
 * @returns Resolves once the panel is asked for.
 */
export async function openAccount(): Promise<void> {
    const config = _config;
    const isSignedIn = Boolean(await _tokenOf(config));
    const baseUrl = config?.baseUrl ?? (typeof location === "undefined" ? "" : location.origin);
    document.dispatchEvent(
        new CustomEvent("geoleaf:connector:credential-button-clicked", {
            detail: { baseUrl, authenticated: isSignedIn },
        })
    );
    if (_hasEndpoint(config)) {
        // The host has given the form a place of its own.
        if (!isSignedIn && loginUiOf(config)?.mount) {
            await showLoginModal(config).catch(() => undefined);
        } else {
            showPane(ACCOUNT);
        }
    } else if (config?.getToken && !isSignedIn) {
        getUINotifications()?.info(
            tLabel("connector.session.hostManaged", "La session est gérée par l'application."),
            5000
        );
    }
}

/**
 * Offers the account of a configuration: declares its panel and follows its session. Does nothing
 * when neither the configuration nor the profile asks for it. Called again, it replaces.
 *
 * @param config - The configuration in force.
 */
export function offerAccount(config: ConnectorConfig): void {
    if (!isAccountWanted(config)) return;
    _config = config;
    for (const name of _SESSION_EVENTS) document.addEventListener(name, _onSessionChange);
    // Declared again at each configuration: that is what redraws a menu already on screen.
    registerPane({
        id: ACCOUNT,
        labelKey: "connector.modal.title",
        selector: ".gc-account",
        onOpen: () => {
            _els ??= _build();
            _render();
        },
        onClose: () => {
            if (_isAsking) closeLoginModal();
        },
    });
}

/** Takes the account down: its panel, its form, and what follows the session. */
export function withdrawAccount(): void {
    hidePane(ACCOUNT);
    for (const name of _SESSION_EVENTS) document.removeEventListener(name, _onSessionChange);
    _els?.root.remove();
    _els = null;
    _config = null;
}
