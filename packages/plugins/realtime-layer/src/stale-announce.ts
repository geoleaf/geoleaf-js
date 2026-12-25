/*!
 * @geoleaf-plugins/realtime-layer — Saying stale features and feeds that stopped answering
 * © 2026 Mattieu Pottier — MIT License
 *
 * What a feed has to say: how many features of a layer stopped being updated, how many were taken
 * off the map for it, and that a live source no longer answers. A chunk of its own, with its
 * dictionaries: a page whose feeds stay alive never loads it.
 * https://geoleaf.dev
 */
import { announce, getGeoLeaf, getUINotifications, tLabel } from "@geoleaf/host-runtime";
import langFr from "./lang/lang-fr.js";
import langEn from "./lang/lang-en.js";
import langEs from "./lang/lang-es.js";
import langDe from "./lang/lang-de.js";
import langIt from "./lang/lang-it.js";
import langPt from "./lang/lang-pt.js";

/** A layer's stale count is said at most once in this window: a feed that dies is not a drumbeat. */
const SAY_EVERY_MS = 60_000;

/** An outage is said at most once in this window: a server that comes and goes is not a drumbeat. */
const OUTAGE_EVERY_MS = 600_000;

// Registered as the chunk loads, before its first sentence.
getGeoLeaf()?.I18n?.registerDict?.("realtime-layer", {
    fr: langFr,
    en: langEn,
    es: langEs,
    de: langDe,
    it: langIt,
    pt: langPt,
});

/** The label the active profile gives a layer, else its id. */
function layerLabel(layerId: string): string {
    const config = getGeoLeaf()?.Config as
        { getActiveProfile?(): { layers?: { id?: string; label?: string }[] } | null } | undefined;
    const label = config?.getActiveProfile?.()?.layers?.find((l) => l?.id === layerId)?.label;
    return typeof label === "string" && label !== "" ? label : layerId;
}

/** When each layer last spoke. */
const _saidAt = new Map<string, number>();
/** Features gone stale since a layer last spoke, waiting for its window to pass. */
const _held = new Map<string, number>();

/** A notification — which the core reads out itself — or the polite region where there is none. */
function _show(text: string, key: string): void {
    const notifications = getUINotifications();
    if (notifications) notifications.warning(text);
    else announce(text, { key });
}

function _say(layerId: string, count: number, isRemoved: boolean): void {
    const base = isRemoved ? "realtime-layer.stale.removed" : "realtime-layer.stale.announce";
    const text = tLabel(count === 1 ? `${base}_one` : base, "{layer}: {count}")
        .replace("{layer}", layerLabel(layerId))
        .replace("{count}", String(count));
    _saidAt.set(layerId, Date.now());
    const key = `realtime:stale:${layerId}`;
    if (isRemoved) _show(text, key);
    else announce(text, { key });
}

/** When each layer's outage was last said. */
const _outageAt = new Map<string, number>();

/**
 * Says that a layer's live source no longer answers, so that the data on the map is not taken for
 * live — at most once every ten minutes per layer.
 *
 * @param layerId - The layer.
 */
export function sayOutage(layerId: string): void {
    const now = Date.now();
    if (now - (_outageAt.get(layerId) ?? -Infinity) < OUTAGE_EVERY_MS) return;
    _outageAt.set(layerId, now);
    const text = tLabel("realtime-layer.outage", "{layer}: no answer");
    _show(text.replace("{layer}", layerLabel(layerId)), `realtime:outage:${layerId}`);
}

/**
 * Says how many features of a layer stopped being updated in one check — at most once a minute
 * per layer. Features gone stale within the minute are held and said together, as one count,
 * when it has passed.
 *
 * The window is kept here and not left to the announcer's `throttleMs`: the region drops a
 * sentence after a few seconds, and the announcer's window goes with it.
 *
 * @param layerId - The layer.
 * @param count - The features gone stale in this check.
 * @param isRemoved - They were taken off the map: shown in a notification as well.
 */
export function sayStale(layerId: string, count: number, isRemoved = false): void {
    const last = _saidAt.get(layerId);
    const now = Date.now();
    if (last === undefined || now - last >= SAY_EVERY_MS) {
        _say(layerId, count, isRemoved);
        return;
    }
    const held = _held.get(layerId);
    _held.set(layerId, (held ?? 0) + count);
    if (held !== undefined) return;
    setTimeout(
        () => {
            const total = _held.get(layerId) ?? 0;
            _held.delete(layerId);
            if (total > 0) _say(layerId, total, isRemoved);
        },
        SAY_EVERY_MS - (now - last)
    );
}
