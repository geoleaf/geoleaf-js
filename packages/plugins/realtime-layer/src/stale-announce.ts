/*!
 * @geoleaf-plugins/realtime-layer — Saying stale features
 * © 2026 Mattieu Pottier — MIT License
 *
 * The spoken half of stale tracking: how many features of a layer stopped being updated, through
 * the page's polite region. A chunk of its own, with its dictionaries: until a feature goes
 * stale there is nothing to say, and a page whose feeds stay alive never loads it.
 * https://geoleaf.dev
 */
import { announce, getGeoLeaf, tLabel } from "@geoleaf/host-runtime";
import langFr from "./lang/lang-fr.js";
import langEn from "./lang/lang-en.js";
import langEs from "./lang/lang-es.js";
import langDe from "./lang/lang-de.js";
import langIt from "./lang/lang-it.js";
import langPt from "./lang/lang-pt.js";

/** A layer's stale count is said at most once in this window: a feed that dies is not a drumbeat. */
const SAY_EVERY_MS = 60_000;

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

function _say(layerId: string, count: number): void {
    const text = tLabel("realtime-layer.stale.announce", "{layer}: {count}")
        .replace("{layer}", layerLabel(layerId))
        .replace("{count}", String(count));
    _saidAt.set(layerId, Date.now());
    announce(text, { key: `realtime:stale:${layerId}` });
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
 */
export function sayStale(layerId: string, count: number): void {
    const last = _saidAt.get(layerId);
    const now = Date.now();
    if (last === undefined || now - last >= SAY_EVERY_MS) {
        _say(layerId, count);
        return;
    }
    const held = _held.get(layerId);
    _held.set(layerId, (held ?? 0) + count);
    if (held !== undefined) return;
    setTimeout(
        () => {
            const total = _held.get(layerId) ?? 0;
            _held.delete(layerId);
            if (total > 0) _say(layerId, total);
        },
        SAY_EVERY_MS - (now - last)
    );
}
