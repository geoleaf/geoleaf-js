/*!
 * GeoLeaf Connector — Credential Button
 * Auto-injects a credential/login icon button into the desktop panel
 * (.gl-rp-tabs) and mobile toolbar (.gl-map-toolbar).
 * Uses MutationObserver to handle deferred DOM creation by the core.
 * SVG built via createElementNS — no innerHTML.
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

import type { ConnectorConfig } from "./config.js";
import { TokenStore } from "./token-store.js";
import { showLoginModal } from "./login-ui.js";
import { adoptStylesheet, getUINotifications, tLabel } from "@geoleaf/host-runtime";

// ─── CSS ──────────────────────────────────────────────────────────────────────

const _BTN_CSS = `
.gc-credential-separator {
  height: 1px;
  background: var(--gl-color-border-soft, rgba(15,23,42,0.08));
  margin: 8px 4px 8px;
  width: calc(100% - 8px);
  flex-shrink: 0;
}
.gc-credential-btn[data-variant="desktop"] {
  margin-bottom: 8px;
  flex-shrink: 0;
}
/* Hide the mobile-variant button on desktop (≥ 1440px) — core breakpoint
   where .gl-rp-tabs becomes the primary surface and the mobile pill still
   exists but several of its buttons are already hidden by the core. */
@media (min-width: 1440px) {
  .gc-credential-btn[data-variant="mobile"] {
    display: none !important;
  }
}
.gc-credential-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  margin: 4px auto;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--gl-color-text-muted, #6b7280);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
/* Bounded to devices that hover: on a touch screen :hover sticks to the last element touched. */
@media (hover: hover) {
  .gc-credential-btn:hover {
    background: color-mix(in srgb, var(--gl-color-accent, #f97316) 15%, transparent);
    color: var(--gl-color-accent-text, var(--gl-color-accent, #f97316));
  }
}
.gc-credential-btn:focus-visible {
  outline: 2px solid var(--gl-color-focus-ring, #2684FF);
  outline-offset: 2px;
}
`;

// ─── Module state ─────────────────────────────────────────────────────────────

let _observer: MutationObserver | null = null;
/** The safety timeout that ends {@link _observer}, so an uninstall can cancel it. */
let _observerTimeout: ReturnType<typeof setTimeout> | null = null;
let _desktopBtn: HTMLButtonElement | null = null;
/** The separator put before the desktop button — removed with it. */
let _desktopSeparator: HTMLElement | null = null;
let _mobileBtn: HTMLButtonElement | null = null;
let _styleInjected = false;
/** The API whose session the buttons tell — `null` when they tell none (`getToken` mode). */
let _sessionOf: string | null = null;

// ─── Activation check ─────────────────────────────────────────────────────────

function _shouldEnable(config: ConnectorConfig): boolean {
    // Source 1: explicit config
    if (config.auth?.credentialButton?.enabled === true) return true;
    // Source 2: profile ui.json — read via GeoLeaf.Config.getActiveProfile().
    // The core merges ui.json into the active profile (spread at root), so
    // showCredentialButton sits at profile.ui.showCredentialButton.
    const g = globalThis as Record<string, unknown>;
    const gl = g["GeoLeaf"] as Record<string, unknown> | undefined;
    const Config = gl?.["Config"] as
        { getActiveProfile?: () => Record<string, unknown> | null } | undefined;
    const profile = Config?.getActiveProfile?.();
    const ui = (profile?.["ui"] ?? undefined) as Record<string, unknown> | undefined;
    if (ui?.["showCredentialButton"] === true) return true;
    return false;
}

// ─── CSS injection ────────────────────────────────────────────────────────────

function _injectStyles(): void {
    if (_styleInjected) return;
    // CSP-safe: constructable stylesheet, not a <style> element (roadmap B.7).
    adoptStylesheet(_BTN_CSS, "gc-btn-style");
    _styleInjected = true;
}

// ─── SVG icon builder ─────────────────────────────────────────────────────────

function _buildSvgIcon(variant: "lock" | "user"): SVGElement {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "18");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    if (variant === "user") {
        // User silhouette — two paths: head circle + body arc
        const circle = document.createElementNS(ns, "circle");
        circle.setAttribute("cx", "12");
        circle.setAttribute("cy", "8");
        circle.setAttribute("r", "4");
        svg.appendChild(circle);

        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2");
        svg.appendChild(path);
    } else {
        // Lock — rect body + path for shackle
        const rect = document.createElementNS(ns, "rect");
        rect.setAttribute("x", "5");
        rect.setAttribute("y", "11");
        rect.setAttribute("width", "14");
        rect.setAttribute("height", "10");
        rect.setAttribute("rx", "2");
        svg.appendChild(rect);

        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", "M8 11V7a4 4 0 0 1 8 0v4");
        svg.appendChild(path);
    }

    return svg;
}

// ─── Button builder ───────────────────────────────────────────────────────────

function _buildButton(config: ConnectorConfig, variant: "desktop" | "mobile"): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gc-credential-btn";
    btn.dataset.variant = variant;

    const iconVariant = config.auth?.credentialButton?.iconVariant ?? "lock";
    const svg = _buildSvgIcon(iconVariant === "user" ? "user" : "lock");
    btn.appendChild(svg);

    btn.addEventListener("click", () => {
        void _onCredentialClick(config);
    });

    return btn;
}

// ─── Click handler ────────────────────────────────────────────────────────────

async function _onCredentialClick(config: ConnectorConfig): Promise<void> {
    const hasEndpoint = !!config.auth?.endpoint?.trim();
    // 🛑 In `getToken` mode the session is the HOST's: the store is not where it lives. The click
    // reported `authenticated: false` beside a valid host token, then opened a form that could
    // only fail (« endpoint manquant »). The host's own token is read, and no form is opened —
    // there is no endpoint for it to post to.
    const token = hasEndpoint
        ? await TokenStore.getTokenAsync(config.baseUrl)
        : config.getToken
          ? await Promise.resolve(config.getToken()).catch(() => null)
          : null;
    const authenticated = !!token;

    document.dispatchEvent(
        new CustomEvent("geoleaf:connector:credential-button-clicked", {
            detail: { baseUrl: config.baseUrl, authenticated },
        })
    );

    if (authenticated) return;
    if (!hasEndpoint) {
        // Nothing this button can sign in to. In `getToken` mode the host owns the session, and
        // says so; in UI-only mode the click only emits its event (CN-22), for the host to act on.
        if (config.getToken) {
            getUINotifications()?.info(
                tLabel("connector.session.hostManaged", "La session est gérée par l'application."),
                5000
            );
        }
        return;
    }

    try {
        await showLoginModal(config);
    } catch {
        // User closed modal without authenticating — no-op
    }
}

// ─── Session state ────────────────────────────────────────────────────────────

/**
 * Names the buttons after the session: « sign in » without one, « session open » with one.
 *
 * 🛑 The name said « Connexion » whatever the state — in French, in every language — so a
 * screen reader could not tell a signed-in user from one who was not, and the click that
 * only reports an open session read as a broken one.
 */
function _label(btn: HTMLButtonElement | null, signedIn: boolean): void {
    if (!btn) return;
    const label = signedIn
        ? tLabel("connector.button.signedIn", "Session ouverte")
        : tLabel("connector.button.signIn", "Connexion");
    btn.setAttribute("aria-label", label);
    btn.title = label;
}

function _showState(signedIn: boolean): void {
    _label(_desktopBtn, signedIn);
    _label(_mobileBtn, signedIn);
}

/** The state of the session held for the buttons' API, as stored — nothing is renewed. */
function _signedIn(): boolean {
    return _sessionOf !== null && TokenStore.getTokenSync(_sessionOf) !== null;
}

function _onOpened(event: Event): void {
    if ((event as CustomEvent<{ baseUrl?: string }>).detail?.baseUrl !== _sessionOf) return;
    _showState(true);
}

function _onEnded(event: Event): void {
    if ((event as CustomEvent<{ baseUrl?: string }>).detail?.baseUrl !== _sessionOf) return;
    _showState(false);
}

const _OPENED = ["geoleaf:connector:authenticated", "geoleaf:connector:token-refreshed"] as const;
const _ENDED = ["geoleaf:connector:signed-out", "geoleaf:connector:auth-error"] as const;

function _watchSession(config: ConnectorConfig): void {
    _unwatchSession();
    // In `getToken` mode the session is the host's: the buttons do not claim to know it.
    if (!config.auth?.endpoint?.trim() || config.getToken) return;
    _sessionOf = config.baseUrl;
    for (const name of _OPENED) document.addEventListener(name, _onOpened);
    for (const name of _ENDED) document.addEventListener(name, _onEnded);
}

function _unwatchSession(): void {
    for (const name of _OPENED) document.removeEventListener(name, _onOpened);
    for (const name of _ENDED) document.removeEventListener(name, _onEnded);
    _sessionOf = null;
}

// ─── Desktop injection ────────────────────────────────────────────────────────

function _injectDesktop(config: ConnectorConfig): void {
    const tabs = document.querySelector<HTMLElement>(".gl-rp-tabs");
    if (!tabs) return;
    // Idempotence guard
    if (tabs.querySelector(".gc-credential-btn")) return;

    const separator = document.createElement("div");
    separator.className = "gc-credential-separator";

    const btn = _buildButton(config, "desktop");
    _label(btn, _signedIn());

    tabs.appendChild(separator);
    tabs.appendChild(btn);
    _desktopBtn = btn;
    _desktopSeparator = separator;
}

// ─── Mobile injection ─────────────────────────────────────────────────────────

function _injectMobile(config: ConnectorConfig): void {
    // Prefer the scroll container; fallback to the toolbar itself
    const scroll =
        document.querySelector<HTMLElement>(".gl-map-toolbar__scroll") ??
        document.querySelector<HTMLElement>(".gl-map-toolbar");
    if (!scroll) return;
    // Idempotence guard
    if (scroll.querySelector(".gc-credential-btn")) return;

    const btn = _buildButton(config, "mobile");
    btn.classList.add("gl-map-toolbar__btn");
    _label(btn, _signedIn());

    scroll.appendChild(btn);
    _mobileBtn = btn;
}

// ─── Injection orchestrator ───────────────────────────────────────────────────

function _tryInjectAll(config: ConnectorConfig): void {
    if (!_desktopBtn) _injectDesktop(config);
    if (!_mobileBtn) _injectMobile(config);
    if (_desktopBtn && _mobileBtn) _stopObserving();
}

/** Ends the wait for the bars: the observer, and the timeout that would have ended it. */
function _stopObserving(): void {
    _observer?.disconnect();
    _observer = null;
    if (_observerTimeout) clearTimeout(_observerTimeout);
    _observerTimeout = null;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Auto-injects the credential button into the desktop panel tabs and mobile
 * toolbar. No-op if activation conditions are not met.
 * Uses MutationObserver to handle deferred DOM creation.
 */
export function installCredentialButton(config: ConnectorConfig): void {
    if (!_shouldEnable(config)) return;

    _injectStyles();
    _watchSession(config);

    // Immediate attempt (DOM may already be ready)
    _tryInjectAll(config);

    // Fallback: observe for late DOM creation — ONE observer at a time: this function is called
    // at each signal of a boot, and a wait already under way is the same wait.
    if ((!_desktopBtn || !_mobileBtn) && !_observer) {
        _observer = new MutationObserver(() => _tryInjectAll(config));
        _observer.observe(document.body, { childList: true, subtree: true });
        // Safety timeout — stop after 10s to prevent a memory leak. Cancelled by an uninstall:
        // left armed, it ended the observer of the NEXT install — an application mounted again
        // within those ten seconds lost the one waiting for its bars.
        _observerTimeout = setTimeout(_stopObserving, 10_000);
    }
}

/**
 * Removes the injected credential buttons, their separator, and the MutationObserver.
 *
 * Called by `configure()` when it replaces the connector already installed, and by the
 * teardown of the application: the bars the buttons sit in are removed with it, and the next
 * application builds new ones — the references kept here must not say « already installed ».
 */
export function uninstallCredentialButton(): void {
    _stopObserving();
    _unwatchSession();
    _desktopBtn?.remove();
    _desktopSeparator?.remove();
    _mobileBtn?.remove();
    _desktopBtn = null;
    _desktopSeparator = null;
    _mobileBtn = null;
    _styleInjected = false;
}
