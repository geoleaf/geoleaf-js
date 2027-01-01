/*!
 * @geoleaf-plugins/print — What the sheet says of a live feed that stopped
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The lines printed when a live layer no longer receives data.
 *
 * The screen says so in a notification, which is not on the paper — and the paper is read later, by
 * somebody who never saw the screen: old values would pass for current ones.
 */

import { getActiveLang, getGeoLeaf, tLabel } from "@geoleaf/host-runtime";

/** What is read of the host. `RealtimeLayer` is mounted by another plugin, or not at all. */
interface LiveHost {
    Config?: { getActiveProfile?(): { layers?: { id?: string; label?: string }[] } | null };
    Layers?: { listLayerIds?(): string[] };
    RealtimeLayer?: {
        getStatus?(id: string): { active: boolean; isOut?: boolean; lastUpdateAt: number | null };
    };
}

/** The label the profile gives a layer, else its id. */
function _layerLabel(host: LiveHost | null, layerId: string): string {
    const layers = host?.Config?.getActiveProfile?.()?.layers;
    return layers?.find((l) => l?.id === layerId)?.label || layerId;
}

/**
 * Reads the live layers that no longer receive data: their server stopped answering, or the
 * device has no network — no outage of the server, but a sheet just as old.
 *
 * @returns One sentence per layer, with the day and time of its last data when there were any;
 *   empty when every feed answers, or when no plugin feeds a layer.
 */
export function readOutageNotices(): string[] {
    const host = getGeoLeaf() as LiveHost | null;
    return (host?.Layers?.listLayerIds?.() ?? []).flatMap((layerId) => {
        const status = host?.RealtimeLayer?.getStatus?.(layerId);
        if (!status?.active || !(status.isOut || navigator.onLine === false)) return [];
        const { lastUpdateAt } = status;
        const said = tLabel("print.outage").replace("{layer}", () => _layerLabel(host, layerId));
        if (lastUpdateAt === null) return said;
        // The day too, always: nobody knows when a sheet is read.
        const time = new Date(lastUpdateAt).toLocaleString(getActiveLang(), {
            dateStyle: "short",
            timeStyle: "short",
        });
        return `${said} ${tLabel("print.outageSince").replace("{time}", () => time)}`;
    });
}
