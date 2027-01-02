/*!
 * @geoleaf-plugins/position-share — What only the host's code decides
 *
 * Three settings that a profile cannot carry: keeping a sharing from starting by itself, hiding
 * its badge, and how long this browser keeps the same identifier. A profile is a document — it may come from
 * a server, a file someone was sent, a tool. These decide whether a position leaves without a
 * gesture, what a person can see of it, and for how long their track can be joined: they are given by the page that
 * embeds the plugin, through `GeoLeaf.PositionShare.configure()`, and are read nowhere else.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** How long an identifier is kept when the host says nothing: thirty days, in milliseconds. */
export const DEFAULT_CLIENT_ID_LIFETIME_MS = 2592000000;

/** What `GeoLeaf.PositionShare.configure()` takes — each member optional, kept until set again. */
export interface HostSettings {
    /**
     * `false`: the sharing never starts by itself, whatever the profile's `enabled` and `mode` say
     * — the user's button and `start()` are unchanged. Said after the boot, it stops a sharing that
     * had started by itself. `true` (the default) leaves it to the profile.
     */
    autoStart?: boolean;
    /**
     * `false`: the « sharing » badge is never shown, whatever the mode — the host shows the state
     * itself. `true` adds nothing: in `manual` mode the profile's `showBadge` still decides.
     */
    showBadge?: boolean;
    /**
     * How long this browser keeps the same identifier, in milliseconds. Default: thirty days.
     * Past it, the next read mints a new one.
     */
    clientIdLifetimeMs?: number;
}

let _settings: HostSettings = {};

/** Refuses a switch that is given and is not a boolean. */
function _assertSwitch(member: "autoStart" | "showBadge", value: unknown): void {
    if (value !== undefined && typeof value !== "boolean") {
        throw new TypeError(`position-share: configure({ ${member} }) must be a boolean`);
    }
}

/**
 * Sets what only the host's code decides. Members left out keep the value of an earlier call.
 *
 * @param settings - The members to set.
 * @throws TypeError when `autoStart` or `showBadge` is not a boolean, or `clientIdLifetimeMs` not a number of
 *   milliseconds above 0 — nothing is set then.
 *
 * @example
 * ```ts
 * configureHost({ showBadge: false, clientIdLifetimeMs: 7 * 24 * 60 * 60 * 1000 });
 * ```
 */
export function configureHost(settings: HostSettings): void {
    const { autoStart: isAutoStart, showBadge, clientIdLifetimeMs: lifetime } = settings;
    _assertSwitch("autoStart", isAutoStart);
    _assertSwitch("showBadge", showBadge);
    if (
        lifetime !== undefined &&
        !(typeof lifetime === "number" && Number.isFinite(lifetime) && lifetime > 0)
    ) {
        throw new TypeError(
            "position-share: configure({ clientIdLifetimeMs }) must be a number of milliseconds above 0"
        );
    }
    const next: HostSettings = { ..._settings };
    if (isAutoStart !== undefined) next.autoStart = isAutoStart;
    if (showBadge !== undefined) next.showBadge = showBadge;
    if (lifetime !== undefined) next.clientIdLifetimeMs = lifetime;
    _settings = next;
}

/**
 * What the host's code has set so far — a copy.
 *
 * @returns The settings given to {@link configureHost}; empty when it was never called.
 */
export function getHostSettings(): HostSettings {
    return { ..._settings };
}
