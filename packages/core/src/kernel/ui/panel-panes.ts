/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The panels of the interface: a module declares its own here, and the interface shows it.
 *
 * The owner of a panel never learns where it stands — a side pane, the bottom pane, a sheet on a
 * phone — and the kernel names no owner. The interface registers itself as a host; nothing here
 * imports it, which keeps the dependency pointing one way.
 */

import { isCapabilityOffered, isOwnerAvailable } from "./slot-availability.js";

/** A panel some module owns, offered to the interface. */
interface PanelPane {
    /** Pane identifier. It must be usable in a DOM id and in an attribute selector. */
    readonly id: string;
    /** i18n key of its title, resolved when it is shown: never a literal. */
    readonly labelKey: string;
    /**
     * CSS selector for the element the host adopts.
     *
     * ⚠️ The host MOVES this node rather than cloning it: one node, one set of listeners, and
     * it is put back where it came from on close. A selector matching several elements takes
     * the first.
     */
    readonly selector: string;
    /**
     * Called by the host just before it adopts the element, every time the pane is shown.
     *
     * This is how a pane gets built on demand: its owner learns that somebody asks for it.
     *
     * ⚠️ Must be idempotent: it fires on every open, not only the first.
     */
    onOpen?(): void;
    /**
     * Called once the pane is no longer shown: closed, or replaced by another. The place to stop
     * what only serves an open pane — following the map, for one.
     */
    onClose?(): void;
    /**
     * `true` for a content that stays on screen whatever the panes show: it stands at the foot of the
     * bottom pane, or above the ribbon of a phone. Where the room is needed, its holder carries
     * `.gl-is-brief`, and its owner's stylesheet keeps the essential only.
     */
    readonly isBand?: boolean;
    /**
     * In-core capability this pane cannot work without. When the bundle does not embark it, or
     * the profile switches it off, the pane is not offered, and
     * {@link openPane} cannot show it. Unknown (nothing declared yet) keeps the pane.
     *
     * @example `"geolocation"`
     */
    readonly requiresCapability?: string;
    /**
     * The owner's verdict on whether the pane may be offered, read every time a host lists or
     * opens panes — never at registration, which happens before the profile is merged.
     *
     * Use it for a condition only the merged profile knows: `modules.<id>.enabled: false`, or a
     * layer the pane's feature has to draw into. A throw keeps the pane and is logged.
     *
     * @returns `false` to withhold the pane.
     */
    isAvailable?(): boolean;
}

/** A surface able to display a pane. */
export interface PaneHost {
    /** Host identifier, for diagnostics and idempotent re-registration. */
    readonly id: string;
    /**
     * Order of consultation among live hosts. Lower is asked first. @default 0
     *
     * Explicit: hosts register when their module is imported, an order none of them controls.
     */
    readonly priority?: number;
    /** Whether this host is on the page. */
    isActive(): boolean;
    /** Shows the pane. Returns `false` when this host does not know it. */
    open(paneId: string): boolean;
    /** Closes this pane, or whatever this host is showing when none is named. */
    close(paneId?: string): void;
    /**
     * Rebuilds this host from the current pane list.
     *
     * ⚠️ Optional but load-bearing: a plugin may register its pane AFTER the host was built —
     * the bundle load order is not something either side controls. Without this, such a pane
     * would exist in the registry and nowhere on screen, silently.
     */
    sync?(): void;
    /** Shows the counts again, without rebuilding anything: see {@link setPaneCount}. */
    recount?(): void;
}

/** What a panel has to say while it is closed: a number, and the words for a screen reader. */
export interface PaneCount {
    readonly count: number;
    /** The number in a sentence: « 2 active filters ». */
    readonly text: string;
}

const _counts = new Map<string, PaneCount>();

/**
 * Puts a number on the button that opens a panel, so that what it holds is known while it is closed.
 *
 * @param paneId - The panel.
 * @param count - The number and its words; `null`, or a count of zero, takes it off.
 */
export function setPaneCount(paneId: string, count: PaneCount | null): void {
    if (count && count.count > 0) _counts.set(paneId, count);
    else if (!_counts.delete(paneId)) return;
    for (const host of _hosts) host.recount?.();
}

/** The number on the button of a panel, if it has one. */
export function getPaneCount(paneId: string): PaneCount | undefined {
    return _counts.get(paneId);
}

const _panes = new Map<string, PanelPane>();

/** The hosts, consulted by `priority`. */
const _hosts: PaneHost[] = [];

/**
 * Registers a pane, or replaces the one already under that id.
 *
 * Idempotent by id, because a module may re-register across a destroy/recreate cycle and the
 * second registration must not double the pane.
 *
 * @param pane - The pane to offer to the hosts.
 */
export function registerPanelPane(pane: PanelPane): void {
    if (!pane?.id || !pane.selector || !pane.labelKey) return;
    _panes.set(pane.id, pane);
    for (const host of _hosts) host.sync?.();
}

/**
 * Whether a registered pane may be offered now — its capability is served and its owner agrees.
 *
 * @param pane - The registered pane.
 * @returns `false` when `requiresCapability` or `isAvailable()` withholds it.
 */
function isPaneOffered(pane: PanelPane): boolean {
    if (pane.requiresCapability && !isCapabilityOffered(pane.requiresCapability)) return false;
    return isOwnerAvailable(pane.id, pane.isAvailable?.bind(pane));
}

/**
 * One registered pane.
 *
 * @param id - The pane identifier.
 * @returns The pane, or `undefined` when nothing is registered under that id or the pane is
 *          withheld (`requiresCapability`, `isAvailable()`) — a host then cannot open it.
 */
export function getPanelPane(id: string): PanelPane | undefined {
    const pane = _panes.get(id);
    return pane && isPaneOffered(pane) ? pane : undefined;
}

/**
 * Lets a registered pane build itself, just before a host adopts it.
 *
 * Called by every host on every open. A throw is swallowed: an owner that fails to build is a
 * defect in that owner, and taking the whole panel — legend and layers included — down with it
 * would be a worse answer than an empty tab.
 *
 * @param id - The pane about to be shown.
 */
export function preparePane(id: string): void {
    const pane = _panes.get(id);
    if (!pane?.onOpen) return;
    try {
        pane.onOpen();
    } catch {
        // Owner's problem, and it already has the panel to say so in.
    }
}

/**
 * Tells the owner of a pane that it is no longer shown.
 *
 * @internal
 */
export function settlePane(id: string): void {
    try {
        _panes.get(id)?.onClose?.();
    } catch {
        // Owner's problem: the interface has already let go of its panel.
    }
}

/**
 * Registers a host. Idempotent by host id.
 *
 * @param host - The surface offering to display panes.
 */
export function registerPaneHost(host: PaneHost): void {
    if (!host?.id) return;
    const existing = _hosts.findIndex((h) => h.id === host.id);
    // ⚠️ `splice` and not `_hosts[existing] = host`. The index is numeric and comes from
    // `findIndex`, so it is safe in fact — but `check-dynamic-key-writes` reads the SHAPE of
    // the write, not its provenance, and it is right to: an assignment through a computed key
    // is the sink this repository refuses to have to reason about case by case.
    if (existing === -1) _hosts.push(host);
    else _hosts.splice(existing, 1, host);
}

/**
 * Opens a registered pane on whichever host is live.
 *
 * The entry point of a plugin: it never has to know where the current width puts its content.
 *
 * @param paneId - The pane to show.
 * @returns `true` when a host displayed it, `false` when none could.
 */
export function openPane(paneId: string): boolean {
    _pendingOpen = null;
    if (tryOpen(paneId)) return true;
    // No host is live YET, and that is a real state, not a caller error: the interface is built
    // during the boot, and a plugin may finish loading before it. Without this retry, a user who
    // clicked early never saw the panel, and nothing said why.
    schedulePendingOpen(paneId);
    return false;
}

/**
 * Asks each live host, in priority order.
 *
 * @param paneId - The pane to show.
 * @returns Whether one of them displayed it.
 */
function tryOpen(paneId: string): boolean {
    for (const host of liveHosts()) {
        if (host.open(paneId)) return true;
    }
    return false;
}

/** The open request waiting for a host, if any. */
let _pendingOpen: string | null = null;

/**
 * How many animation frames a pending open keeps trying.
 *
 * ⚠️ Bounded, and short. This retries an open across the tail of boot — roughly a second at
 * 60fps — not indefinitely: a pane that opened ten seconds after the click would land on a user
 * who has moved on, which is worse than not opening at all.
 */
const PENDING_OPEN_FRAMES = 60;

/**
 * Retries an open until a host is live, or the budget runs out.
 *
 * ⚠️ ONE pending request at a time, the latest winning: two rapid clicks on different panes must
 * not race to open both, one over the other.
 *
 * @param paneId - The pane to show.
 */
function schedulePendingOpen(paneId: string): void {
    if (typeof requestAnimationFrame !== "function") return;
    _pendingOpen = paneId;
    let frames = 0;
    const attempt = (): void => {
        // Superseded by a later call, or already satisfied — either way, stop.
        if (_pendingOpen !== paneId) return;
        if (tryOpen(paneId)) {
            _pendingOpen = null;
            return;
        }
        if (++frames >= PENDING_OPEN_FRAMES) {
            _pendingOpen = null;
            return;
        }
        requestAnimationFrame(attempt);
    };
    requestAnimationFrame(attempt);
}

/**
 * The live hosts, most specific first.
 *
 * @returns The hosts whose `isActive()` answers true, ordered by `priority`.
 */
function liveHosts(): PaneHost[] {
    return _hosts.filter((h) => h.isActive()).sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
}

/**
 * Closes a pane.
 *
 * @param paneId - Closes only this one, and nothing when it is not shown. Absent: every pane.
 */
export function closePane(paneId?: string): void {
    for (const host of liveHosts()) host.close(paneId);
}

/**
 * Drops every registered pane. The HOSTS stay.
 *
 * 🛑 **Panes only, and the asymmetry is load-bearing.** A host registers once, at module
 * import, and answers `isActive()` about a panel it may or may not still have — that is
 * precisely what the predicate is for. Clearing the hosts too would leave a `Core.destroy()`
 * followed by a `Core.create()` with no host at all, because nothing re-imports the module:
 * every later `openPane` would answer `false`, and the panel would simply never open again.
 *
 * ⚠️ Written the other way round first, with a plausible rationale about hosts closing over
 * torn-down state. The registry test caught it — three cases red — which is the only reason
 * it is not in the shipped bundle.
 */
export function clearPanelPanes(): void {
    _panes.clear();
    _counts.clear();
    _pendingOpen = null;
}
