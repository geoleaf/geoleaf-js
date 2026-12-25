/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @file load-failures.ts
 * @description Tells the user which layers could not be loaded when a whole set of them is
 * asked for at once: at boot, and when a theme changes.
 *
 * Each load used to report its failure to the console alone, and a theme shown without one of
 * its layers looked like a theme that has none. A load asked for by hand has its own message,
 * given where the button is (`layer-manager/attach-toggle.ts`).
 *
 * The loaders record, the caller that asked for the set announces: one message for the set, and
 * no second one for a layer already named — until it loads, which forgets it.
 *
 * A layer whose file its plugin reads by itself is not named when it failed off the network: a
 * file that is not kept on the device says nothing of the layer. It is still counted as missing.
 */

import { getLabel } from "../../../utils/i18n/i18n.js";
import { notifyPrimitive } from "../../../utils/notify/notify.primitive.js";

/** How many layers the message names; the others are counted. */
const MAX_NAMED = 5;

/** Layers whose last load failed, with their label. */
const _failed = new Map<string, string>();
/** Failed layers already named to the user. */
const _announced = new Set<string>();
/** Failed layers read by a plugin while the device was off the network: counted, not named. */
const _offNetwork = new Set<string>();
/** Layers no module of this application can read: nothing will load them, and no retry helps. */
const _unreadable = new Set<string>();
/** Layers drawn without the values of their joined table, with their label. */
const _valueless = new Map<string, string>();
/** Those already said to the user. */
const _saidValueless = new Set<string>();
/** Layers already said to have nothing for the area shown. */
const _saidEmpty = new Set<string>();

/**
 * Records how the load of a layer ended.
 *
 * @param layerId - The layer.
 * @param label - Its label, or its id when it has none.
 * @param isLoaded - `true` when it loaded: an earlier failure is forgotten.
 */
export function recordLayerLoad(layerId: string, label: string, isLoaded: boolean): void {
    _offNetwork.delete(layerId);
    if (!isLoaded) {
        _failed.set(layerId, label);
        return;
    }
    _failed.delete(layerId);
    _announced.delete(layerId);
    _saidEmpty.delete(layerId);
}

/**
 * Records whether a loaded layer holds the values of its joined table. The layer is drawn either
 * way: it is not counted as missing, but its colours say nothing any more, and the user is told.
 *
 * @param layerId - The layer.
 * @param label - Its label, or its id when it has none.
 * @param hasValues - `true` when the table was read: an earlier failure is forgotten.
 */
export function recordLayerValues(layerId: string, label: string, hasValues: boolean): void {
    if (!hasValues) {
        _valueless.set(layerId, label);
        return;
    }
    _valueless.delete(layerId);
    _saidValueless.delete(layerId);
}

/** A layer that did not load: `plugin` names the plugin that reads its file, when one does. */
interface FailedLayer {
    id: string;
    label: string;
    plugin?: unknown;
}

/**
 * Records that a layer did not load. The failure off the network of a layer its plugin reads by
 * itself is counted, and named only if it fails again once the network is back.
 *
 * @param layer - The layer, with its label, or its id when it has none.
 */
export function recordLayerFailure(layer: FailedLayer): void {
    recordLayerLoad(layer.id, layer.label, false);
    if (layer.plugin && navigator.onLine === false) _offNetwork.add(layer.id);
}

/**
 * Records whether the application has what reads a layer of a `plugin:` kind.
 *
 * @param layerId - The layer.
 * @param hasReader - `false` when nothing registered to read it.
 */
export function noteLayerReader(layerId: string, hasReader: boolean): void {
    if (hasReader) _unreadable.delete(layerId);
    else _unreadable.add(layerId);
}

/**
 * Says why one layer is not shown: it could not be loaded, or nothing here can read it.
 *
 * @param layerId - The layer.
 * @param label - Its label, or its id when it has none.
 * @returns The sentence, in the interface's language.
 */
export function layerFailureMessage(layerId: string, label: string): string {
    return getLabel(
        _unreadable.has(layerId) ? "toast.layer.unreadable" : "toast.layer.load_failed",
        label
    );
}

/**
 * How many of these layers did not load the last time they were asked for.
 *
 * @param layerIds - The layers that were asked for.
 * @returns The count, whether or not the failures were said.
 */
export function countLayerFailures(layerIds: readonly string[]): number {
    return layerIds.filter((id) => _failed.has(id)).length;
}

/** The sentence for these labels: by name for a single one, counted and named for several. */
function _sentence(labels: readonly string[], one: string, many: string): string {
    const [only] = labels;
    if (only === undefined) return "";
    if (labels.length === 1) return getLabel(one, only);
    const named = labels.slice(0, MAX_NAMED).join(", ") + (labels.length > MAX_NAMED ? "…" : "");
    return getLabel(many, String(labels.length), named);
}

/** Says these sentences in one message; nothing when they are all empty. */
function _say(...sentences: readonly string[]): boolean {
    const message = sentences.filter(Boolean).join(" ");
    if (message) notifyPrimitive.notify(message, "warning");
    return message !== "";
}

/** The labels of these layers drawn without their values, each given once. */
function _takeValueless(layerIds: readonly string[]): string[] {
    const fresh = layerIds.filter((id) => _valueless.has(id) && !_saidValueless.has(id));
    for (const id of fresh) _saidValueless.add(id);
    return fresh.map((id) => _valueless.get(id) ?? id);
}

/**
 * Says, in one message, which of these layers could not be loaded, which nothing in this
 * application can read, and which are drawn without the values of their joined table.
 *
 * @param layerIds - The layers that were asked for.
 * @returns `true` when a message was given; `false` when they all loaded whole, or when each failure
 *   had already been said, or is not to be (see {@link recordLayerFailure}).
 * @example
 * announceLayerFailures(theme.layers.map((layer) => layer.id));
 */
export function announceLayerFailures(layerIds: Iterable<string>): boolean {
    const asked = [...layerIds];
    const labels: string[] = [];
    const unreadable: string[] = [];
    for (const id of asked) {
        const label = _failed.get(id);
        if (label === undefined || _announced.has(id) || _offNetwork.has(id)) continue;
        _announced.add(id);
        (_unreadable.has(id) ? unreadable : labels).push(label);
    }
    return _say(
        _sentence(labels, "toast.layer.load_failed", "toast.layer.load_failed_many"),
        _sentence(unreadable, "toast.layer.unreadable", "toast.layer.unreadable_many"),
        _sentence(
            _takeValueless(asked),
            "toast.layer.values_missing",
            "toast.layer.values_missing_many"
        )
    );
}

/**
 * Says, in one message, which of these tiled layers have nothing for the area shown: their
 * server answers, without a tile. Not « could not be loaded » — the data may lie elsewhere.
 *
 * @param layers - The layers, as `[id, label]`; one already said is left out until it gives a
 *   tile (`recordLayerLoad`).
 * @returns `true` when a message was given.
 */
export function announceEmptyLayers(layers: Iterable<readonly [string, string]>): boolean {
    const labels: string[] = [];
    for (const [id, label] of layers) {
        if (_saidEmpty.has(id)) continue;
        _saidEmpty.add(id);
        labels.push(label);
    }
    return _say(_sentence(labels, "toast.layer.nothing_here", "toast.layer.nothing_here_many"));
}
