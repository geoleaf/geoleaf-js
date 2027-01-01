/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The status bar: the connection and what waits to be sent, then the scale, the coordinates and
 * the credits. The last three are built by their own modules and only held here.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import { getGeoLeaf } from "../../../utils/general/geoleaf-global.js";
import { Log } from "../../../utils/log/index.js";
import type { SyncStatus } from "../../../contracts/sync.contract.js";
import type { Adopter } from "./adopter.js";
import { shellBlock } from "./shell-dom.js";

/** The bar and its end. */
export interface StatusBar {
    readonly el: HTMLElement;
    /** The scale and the coordinates: a phone shows them in the settings. */
    readonly scale: HTMLElement;
    dispose(): void;
}

/** What can change the connection or the queue of captures. */
const STATUS_EVENTS = [
    "geoleaf:online",
    "geoleaf:offline",
    "geoleaf:offline:outbox-queued",
    "geoleaf:offline:outbox-drained",
    "geoleaf:offline:quarantine-exited",
    "geoleaf:offline:write-conflict",
];

/** The figures the bar shows, as the storage gives them. */
type QueueStatus = Pick<SyncStatus, "owed" | "quarantined" | "kept" | "unread">;

function queueText({ owed, quarantined, kept = 0, unread: isUnread }: QueueStatus): string {
    if (isUnread) return getLabel("ui.sync.unread");
    const parts: string[] = [];
    if (owed > 0) {
        parts.push(
            getLabel(owed === 1 ? "ui.sync.pending_one" : "ui.sync.pending_many", String(owed))
        );
    }
    if (quarantined > 0) {
        const key = quarantined === 1 ? "ui.sync.quarantined_one" : "ui.sync.quarantined";
        parts.push(getLabel(key, String(quarantined)));
    }
    if (kept > 0) {
        parts.push(getLabel(kept === 1 ? "ui.sync.kept_one" : "ui.sync.kept", String(kept)));
    }
    return parts.join(", ") || getLabel("ui.sync.none_pending");
}

/**
 * Builds the bar.
 *
 * @param adopter - Takes the scale, the coordinates, the mention and the credits in.
 * @param hasQueue - Whether captures can wait on this device: without the offline capability,
 *   the connection alone is shown.
 * @returns The bar.
 */
export function createStatusBar(adopter: Adopter, hasQueue: boolean): StatusBar {
    const el = shellBlock("gl-shell__status", "footer");
    const network = shellBlock("gl-shell__network");
    const scale = shellBlock("gl-shell__scale");
    const credits = shellBlock("gl-shell__credits");
    // Too long for the bar, the credits are read whole on hover or focus.
    credits.tabIndex = 0;
    el.append(network, scale, credits);

    let isDisposed = false;
    const refresh = async (): Promise<void> => {
        const queue = hasQueue ? await getGeoLeaf()?.Storage?.getSyncStatus?.() : undefined;
        if (isDisposed) return;
        const isOnline = queue?.online ?? navigator.onLine;
        network.classList.toggle("gl-is-offline", !isOnline);
        network.textContent = [
            getLabel(isOnline ? "ui.sync.online" : "ui.sync.offline"),
            ...(queue ? [queueText(queue)] : []),
        ].join(" · ");
    };
    const onEvent = (): void => {
        refresh().catch((e: unknown) => Log.warn("[GeoLeaf.UI] Status not read:", e));
    };

    adopter.adopt(".gl-scale-main-wrapper", scale);
    adopter.adopt(".gl-coordinates-display", scale);
    adopter.adopt(".gl-branding", credits);
    adopter.adopt(".maplibregl-ctrl-attrib", credits);

    for (const type of STATUS_EVENTS) document.addEventListener(type, onEvent);
    for (const type of ["online", "offline"]) globalThis.addEventListener(type, onEvent);
    onEvent();
    return {
        el,
        scale,
        dispose() {
            isDisposed = true;
            for (const type of STATUS_EVENTS) document.removeEventListener(type, onEvent);
            for (const type of ["online", "offline"]) {
                globalThis.removeEventListener(type, onEvent);
            }
        },
    };
}
