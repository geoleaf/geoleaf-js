/*!
 * @geoleaf-plugins/elevation-profile — Name of the button's action
 *
 * Apart from the button itself: the preparation looks for it in the profile and must not pull in
 * the button's listener.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getGeoLeaf } from "@geoleaf/host-runtime";

/** The `actionId` a profile declares on the button. */
export const OPEN_ACTION = "elevation-profile.open";

/** The slice of a layer that says whether its card carries the button. */
export interface LayerWithCard {
    readonly attributes?: {
        readonly fields?: readonly { readonly options?: { readonly actionId?: unknown } }[];
    };
}

/**
 * The layers of the active profile whose card carries the button.
 *
 * @returns The layers as the profile declares them; empty without a profile.
 */
export function layersWithButton<Layer extends LayerWithCard>(): Layer[] {
    const config = getGeoLeaf()?.Config as
        { getActiveProfile?(): { layers?: Layer[] } | null } | undefined;
    return (config?.getActiveProfile?.()?.layers ?? []).filter(
        (layer) =>
            layer.attributes?.fields?.some((f) => f.options?.actionId === OPEN_ACTION) ?? false
    );
}
