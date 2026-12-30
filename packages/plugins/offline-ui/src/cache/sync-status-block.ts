/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The write queue, said in full and at all times, at the top of the cache modal.
 *
 * 🛑 **THIS IS THE HALF THE CORE'S STRIP DELIBERATELY GAVE UP.** That strip now shows itself
 * only when it carries information — owed captures, set-aside entries, or the network down —
 * because on a consultation profile it otherwise spent a whole session repeating "everything
 * sent" over ~43 px of chrome, on top of the theme pills. Something still has to answer the
 * question when the strip is silent, and "did everything of mine leave?" is exactly the
 * question one opens this modal to ask. So the same four facts live here, permanently, with
 * no dismiss button: this is the place one comes to look.
 *
 * ## What it is NOT
 *
 * ⚠️ **Not a second tally.** It calls `Storage.getSyncStatus()` — the core's single read —
 * and adds nothing up itself. Three counts of "what is owed" already existed here and they
 * disagreed, each having picked its own set of states; the core owns that set now.
 *
 * ⚠️ **Not the Export tab's sync section either.** That one (`sync/sync-manager.ts`,
 * `storage.sync.btn`) breaks the queue down by verb and goes through the handler registered
 * by `@geoleaf-plugins/editor` when that plugin is there. This block depends on no plugin at
 * all, which is the whole point of reading the core.
 *
 * ## Labels
 *
 * The `ui.sync.*` keys belong to the CORE's dictionaries, in six languages. `tLabel` resolves
 * flat against `GeoLeaf.I18n.getLabel`, so they are reused as they are — duplicating six
 * locales to say "Everything sent" twice would be six chances to drift.
 */

import { Log, announce } from "@geoleaf/host-runtime";
import { createElement } from "../utils/dom-helpers.js";
import { StorageContract } from "../shared/storage-contract.js";

import type { CacheControlState } from "./cache-control-types.js";
import type { SyncStatus } from "@geoleaf/core/contracts/sync.contract.js";

/** The event a pass over the queue ends with. */
const DRAINED = "geoleaf:offline:outbox-drained";

/** The queue events the core emits, plus the native network pair. */
const QUEUE_EVENTS = ["geoleaf:offline:outbox-queued", DRAINED];

/**
 * What the LAST pass held for another session. Only a pass knows it: the queue is read without
 * asking who is signed in.
 *
 * 🛑 Kept by the MODULE, which listens from its load: the pass that says it runs when the network
 * comes back, long before anyone opens the window. Kept by the block, the count started at zero
 * on every opening and on every round trip through the Export tab.
 */
let _heldForOwner = 0;

/** Keeps what a pass says it held for another session. */
function _rememberHeld(event: Event): void {
    const detail: unknown = event instanceof CustomEvent ? event.detail : null;
    const held =
        typeof detail === "object" && detail !== null && "heldForOwner" in detail
            ? detail.heldForOwner
            : 0;
    _heldForOwner = typeof held === "number" ? held : 0;
}

if (typeof document !== "undefined") document.addEventListener(DRAINED, _rememberHeld);

/**
 * Resolves a core label, interpolating `{0}`, `{1}`… from `args`.
 *
 * 🛑 **AND NOT `tLabel`, WHICH WOULD HAVE PRINTED `{0} en attente` VERBATIM.** The two seams
 * take a second argument of the same TYPE and opposite meaning: `getLabel(key, ...values)`
 * interpolates, `tLabel(key, fallback)` returns that string when the key misses and never
 * substitutes anything. Three of the five keys used here carry a `{0}` — the pending count,
 * the quarantine count and the elapsed time — so the wrong seam is not a style question, it
 * is the counter not being displayed.
 *
 * ⚠️ Read at CALL time: this module may evaluate before `boot()` mounts `GeoLeaf.I18n`.
 */
function t(key: string, ...args: string[]): string {
    const fn = (
        globalThis as {
            GeoLeaf?: { I18n?: { getLabel?(k: string, ...a: string[]): string } };
        }
    ).GeoLeaf?.I18n?.getLabel;
    // The key itself on a miss — the same signal the core uses, and a visible one.
    return fn ? fn(key, ...args) : key;
}

/**
 * The day unit, in the user's language. `min` and `h` are unit symbols shared by every
 * language; the day has none, so the core's catalogue carries it.
 *
 * ⚠️ A core older than that key answers the key itself: the count then keeps the `j` this
 * block wrote before, rather than showing a key name in the status line.
 */
function _days(count: number): string {
    const key = "ui.sync.unit_day";
    const label = t(key, String(count));
    return label === key ? `${count} j` : label;
}

/** "3 min", "2 h", "4 d" — a duration, not a clock reading, same as the core's strip. */
function _ago(at: number, now: number): string {
    const minutes = Math.max(0, Math.round((now - at) / 60_000));
    if (minutes < 1) return t("ui.sync.last_at", "< 1 min");
    if (minutes < 60) return t("ui.sync.last_at", `${minutes} min`);
    const hours = Math.round(minutes / 60);
    if (hours < 24) return t("ui.sync.last_at", `${hours} h`);
    return t("ui.sync.last_at", _days(Math.round(hours / 24)));
}

/** One of the core's counts in words, or `""` at zero and when the core has no label for it. */
function _countLabel(key: string, count: number): string {
    if (count === 0) return "";
    const one = `${key}_one`;
    if (count === 1 && t(one) !== one) return t(one);
    const label = t(key, String(count));
    return label === key ? "" : label;
}

/**
 * Says how many owed captures wait for ANOTHER session, or nothing.
 *
 * A capture leaves under the session that made it: after a change of user, the previous one's
 * stay queued. Counted with the rest, they read as a queue that waits for the network and
 * never empties.
 *
 * ⚠️ A core older than the label answers the key itself: the mention then stays hidden rather
 * than showing a key name. One older than the singular form alone keeps the plural.
 */
function _paintHeld(root: HTMLElement, owed: number, heldForOwner: number): void {
    const held = root.querySelector<HTMLElement>(".gl-cache-sync-status__held");
    if (!held) return;
    held.textContent = owed > 0 ? _countLabel("ui.sync.other_session", heldForOwner) : "";
    held.hidden = held.textContent === "";
}

/** Writes the four facts into an already-built block. */
function _paint(root: HTMLElement, status: SyncStatus): void {
    const { online, owed, quarantined, lastSyncAt } = status;
    const isUnread = status.unread === true;
    _paintHeld(root, owed, _heldForOwner);
    const find = (cls: string) => root.querySelector<HTMLElement>(`.gl-cache-sync-status__${cls}`);
    // Spelled out literally, never `dataset.network`: purgecss extracts its tokens from the
    // SOURCE, so an attribute never written in full is a selector it reports as dead. Same
    // rule, and the same reason, as the core's strip.
    root.setAttribute("data-network", online ? "online" : "offline");
    const net = find("net");
    if (net) net.textContent = t(online ? "ui.sync.online" : "ui.sync.offline");
    const pending = find("pending");
    if (pending) {
        // « Tout est envoyé » only after a synchronisation, and with nothing set aside — beside
        // « jamais synchronisé » it said the opposite of the line next to it. Same rule as the
        // core's strip.
        const sent = quarantined === 0 && !status.kept && lastSyncAt !== null;
        // A queue that could not be read is not an empty one: its zeros are not shown.
        pending.textContent = isUnread
            ? t("ui.sync.unread")
            : owed === 0
              ? t(sent ? "ui.sync.all_sent" : "ui.sync.none_pending")
              : owed === 1
                ? t("ui.sync.pending_one")
                : t("ui.sync.pending_many", String(owed));
    }
    const counts: [string, string, number][] = [
        ["quarantine", "ui.sync.quarantined", quarantined],
        ["refused", "ui.sync.refused", status.refused ?? 0],
        // A layer without a server keeps its captures here, as its profile intends: no alert.
        ["kept", "ui.sync.kept", status.kept ?? 0],
    ];
    for (const [cls, key, count] of counts) {
        const part = find(cls);
        if (!part) continue;
        part.textContent = _countLabel(key, count);
        part.hidden = part.textContent === "";
    }
    const last = find("last");
    if (last) {
        last.textContent = isUnread
            ? ""
            : lastSyncAt === null
              ? t("ui.sync.last_never")
              : _ago(lastSyncAt, Date.now());
    }
    const action = find("action") as HTMLButtonElement | null;
    // A button that does nothing when pressed teaches the user to stop pressing it.
    if (action) action.disabled = (owed === 0 && !isUnread) || !online;
    _say(root);
}

/** What each block showed when it was last painted. */
const _shown = new WeakMap<HTMLElement, string>();

/**
 * Says the facts once they change, one after the other, without the time of the last pass. The key
 * is the one of the core's strip, which says the same: they are heard once. Not through a live region of the block:
 * a screen reader reads its parts end to end there, whatever separates them on screen. Nor at the
 * first painting: the block is read in its place, as the rest of the panel is.
 */
function _say(root: HTMLElement): void {
    const said = ["net", "pending", "quarantine", "refused", "kept", "held"]
        .map((cls) => root.querySelector(`.gl-cache-sync-status__${cls}`)?.textContent)
        .filter(Boolean)
        .join(", ");
    const before = _shown.get(root);
    _shown.set(root, said);
    if (before !== undefined && before !== said) announce(said, { key: "offline:sync" });
}

/** Re-reads the queue and repaints. Never throws: a stale panel beats a lost one. */
async function _refresh(root: HTMLElement): Promise<void> {
    try {
        _paint(root, await StorageContract.getSyncStatus());
    } catch (error: unknown) {
        Log.warn("[CacheControl] the sync status could not be read:", error);
    }
}

/**
 * Builds the block and appends it — call it FIRST, so it lands above the STATUT accordion.
 *
 * 🛑 **The listeners are registered in `self._eventCleanups`, and that is load-bearing.** This
 * package listened to no outbox event at all and ran no timer, so a block posted here would
 * simply never update. And closing the panel never calls `onRemove`: `CachePane.destroy()` waits
 * for the unmount, while a round trip through the Export tab rebuilds this whole body. Without the
 * unsubscribe entries, every such round trip would leave one more listener behind — one more
 * database read per capture, on a device that is short of both battery and patience.
 *
 * @param self - The `CacheControl` instance being built.
 * @param bodyEl - `.gl-cache-control__body`, still empty at this point.
 */
export function buildSyncStatusBlock(self: CacheControlState, bodyEl: HTMLElement): void {
    const root = createElement("div", "gl-cache-sync-status", bodyEl);
    const text = createElement("span", "gl-cache-sync-status__text", root);

    createElement("span", "gl-cache-sync-status__dot", text);
    createElement("span", "gl-cache-sync-status__net", text);
    const sep = createElement("span", "gl-cache-sync-status__sep", text);
    sep.textContent = "·";
    sep.setAttribute("aria-hidden", "true");
    createElement("span", "gl-cache-sync-status__pending", text);
    createElement("span", "gl-cache-sync-status__quarantine", text).hidden = true;
    createElement("span", "gl-cache-sync-status__refused", text).hidden = true;
    createElement("span", "gl-cache-sync-status__kept", text).hidden = true;
    const held = createElement("span", "gl-cache-sync-status__held", text);
    held.hidden = true;
    createElement("span", "gl-cache-sync-status__last", text);
    // A space between the parts, or a screen reader joins them: « Rien en attentejamais
    // synchronisé ». The block is laid out as text for it (`cache-a11y.css`): a flex container
    // does not render whitespace-only text, and what is not rendered is not read.
    for (const part of [...text.children].slice(0, -1)) part.after(" ");

    const action = createElement("button", "gl-cache-sync-status__action", root);
    action.type = "button";
    action.textContent = t("ui.sync.action");
    action.disabled = true;
    action.addEventListener("click", () => {
        // ⚠️ `_requestOutboxDrain` and NOT `SyncManager.handleSync()`: the latter goes through
        // the handler `@geoleaf-plugins/editor` registers, and this block exists precisely to
        // say the truth on an application that does not ship it.
        const storage = (
            globalThis as { GeoLeaf?: { Storage?: { _requestOutboxDrain?(c: string): unknown } } }
        ).GeoLeaf?.Storage;
        storage?._requestOutboxDrain?.("cache-modal");
    });

    const onQueueChange = (): void => void _refresh(root);
    for (const name of QUEUE_EVENTS) {
        document.addEventListener(name, onQueueChange);
        self._eventCleanups.push(() => document.removeEventListener(name, onQueueChange));
    }
    for (const name of ["online", "offline"]) {
        // Native events, not `geoleaf:online` — the detector emitting those is opt-in, and a
        // panel that goes blind because a profile turned a badge off would be worse than none.
        window.addEventListener(name, onQueueChange);
        self._eventCleanups.push(() => window.removeEventListener(name, onQueueChange));
    }

    // Another tab moved the queue they share: the core says it on this channel.
    if (typeof BroadcastChannel === "function") {
        const others = new BroadcastChannel("geoleaf-outbox");
        others.onmessage = onQueueChange;
        self._eventCleanups.push(() => others.close());
    }

    void _refresh(root);
}
