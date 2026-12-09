/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The layer-data enricher slot — an asynchronous step between the preparation of a layer's data
 * and its hand-over to the map source.
 *
 * A layer may declare data that its own source does not carry: an attribute `join` adds, to each
 * feature, columns of a table without geometry. That work reads a table over the network, so it
 * cannot live in the synchronous preparation shared by the three ways data reaches a layer (first
 * load, re-read from the offline store, OGC refresh). The kernel's loader calls this slot after
 * that preparation, on each of the three, so the enriched fields are the same whichever way the
 * data came.
 *
 * The dependency is inverted, as the legend slot inverts it (`legend-slot.ts`): the kernel owns
 * this slot, the `join` capability's installer fills it, and a bundle without that capability
 * leaves it empty — the loader then draws the layer without the enrichment, and says so.
 *
 * Lives in `kernel/shared/` because a capability fills it: R.8 forbids `capabilities/**` a deep
 * import under `kernel/**`, and `provideLayerDataEnricher` passes the mediation barrel; the kernel
 * caller imports this file directly.
 */

/** Which of the three ways the data reached the layer. */
export type LayerDataReason = "load" | "reread" | "refresh";

/** Prepared data of a layer — a GeoJSON collection, whose features are enriched in place. */
export interface EnrichableLayerData {
    features?: unknown[];
    [key: string]: unknown;
}

/** What the kernel calls to enrich a layer's prepared data. */
export interface LayerDataEnricher {
    /**
     * Enriches the features in place. Never rejects: a failure is the enricher's to report, and
     * the layer is drawn with whatever the features carry.
     *
     * @param data - The prepared collection.
     * @param def - The layer's definition, as the profile declares it.
     * @param layerId - The layer's id.
     * @param reason - Which of the three ways the data came.
     */
    enrich(
        data: EnrichableLayerData,
        def: Record<string, unknown>,
        layerId: string,
        reason: LayerDataReason
    ): Promise<void>;

    /**
     * Keeps on the device what the enrichment reads, for a layer read from the offline store —
     * called by the offline pull, so that what enriches the layer is the same snapshot as its
     * features. Never rejects.
     *
     * @param def - The layer's definition, as the profile declares it.
     * @param layerId - The layer's id.
     * @returns Whether something was kept; `false` when the layer has nothing to keep.
     */
    keep?(def: Record<string, unknown>, layerId: string): Promise<boolean>;
}

let _enricher: LayerDataEnricher | null = null;

/**
 * Fills the slot — the join capability's installer does, when the bundle embarks it.
 *
 * @param enricher - The enricher, or `null` to empty the slot.
 */
export function provideLayerDataEnricher(enricher: LayerDataEnricher | null): void {
    _enricher = enricher;
}

/**
 * The enricher, when a capability filled the slot — else `null`.
 *
 * @returns The enricher, or `null`.
 */
export function layerDataEnricher(): LayerDataEnricher | null {
    return _enricher;
}

/**
 * Asks the enricher to keep on the device what it reads for a layer — the offline pull's call,
 * once a run has written the layer's features. Never rejects.
 *
 * @param def - The layer's definition, as the profile declares it.
 * @param layerId - The layer's id.
 * @returns Whether something was kept; `false` when the slot is empty or the layer needs nothing.
 * @example
 * await keepLayerDataOffline(layerConfig, "unemployment");
 */
export async function keepLayerDataOffline(
    def: Record<string, unknown>,
    layerId: string
): Promise<boolean> {
    try {
        return (await _enricher?.keep?.(def, layerId)) ?? false;
    } catch {
        // The enricher's own failures are its to report; a pull's verdict never depends on them.
        return false;
    }
}
