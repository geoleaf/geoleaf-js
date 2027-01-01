/*!
 * @geoleaf/host-runtime — Multi-platform file download
 *
 * Strategy (in priority order):
 *  1. navigator.share({ files }) — iOS only (every browser there).
 *     On iOS, <a download> opens the file in the browser instead of saving it,
 *     so the native share sheet is the only reliable save path.
 *     Desktop browsers (Chrome/Edge on Windows/macOS) also support navigator.share
 *     but it opens a system share dialog — NOT what we want on desktop.
 *     Guard: only activate on iOS (iPhone/iPad/iPod UA string).
 *  2. <a download> — everywhere else, and on iOS when the share sheet is refused or closed.
 *
 * Consolidated at STRUCT S2 (F5): `plugin-measure` carried a near-literal fork of this
 * strategy in `geojson-export.ts` (`_triggerDownload`), differing only by its log prefix.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { tLabel } from "./i18n-seam.js";
import { getUINotifications } from "./notify-seam.js";

/** Navigator subset for the Web Share API (`canShare` is absent from some lib.dom). */
type NavigatorShare = Navigator & { canShare?(data?: { files?: File[] }): boolean };

/**
 * Whether a file is saved through the share sheet here — iOS only, where `<a download>` opens the
 * file instead of saving it.
 *
 * ⚠️ The sheet opens only in the wake of a gesture: whoever must compute something for the file
 * has to have it ready BEFORE the press. Everywhere else, a file may follow a wait.
 *
 * @returns `true` on an iPhone, an iPad that says so, or an iPod.
 */
export function savesThroughShareSheet(): boolean {
    return typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

/**
 * Triggers a file download for the given Blob.
 *
 * On iOS, the native share sheet is used (navigator.share with files) because
 * <a download> does not save to Files on iOS — it opens the file in the browser.
 * On all other platforms (desktop, Android), <a download> is used directly, and a notification
 * says that the download started, with the name of the file: the page itself does not change. It
 * says no more than that — a page is never told whether the file was written. The share sheet
 * needs no such notification: the reader has just used it.
 *
 * @param blob     - The Blob to download.
 * @param filename - Suggested file name including extension (e.g. `"carte.pdf"`).
 */
export async function downloadBlob(blob: Blob, filename: string): Promise<void> {
    const file = new File([blob], filename, { type: blob.type });

    // 1 — Web Share API — iOS only (iPhone/iPad/iPod)
    if (
        savesThroughShareSheet() &&
        typeof navigator.share === "function" &&
        typeof (navigator as NavigatorShare).canShare === "function" &&
        (navigator as NavigatorShare).canShare?.({ files: [file] })
    ) {
        try {
            await navigator.share({ files: [file], title: filename });
            return;
        } catch (err) {
            // AbortError = user cancelled share sheet — fall through to <a download>
            if (err instanceof Error && err.name !== "AbortError") {
                console.warn("[GeoLeaf] navigator.share failed, falling back:", err);
            }
        }
    }

    // 2 — <a download> (desktop / Android / iOS fallback)
    const url = URL.createObjectURL(blob);
    try {
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        // An older core has no such label: the name alone still answers.
        const said = tLabel("common.download_started", "{0}").replace("{0}", () => filename);
        getUINotifications()?.info(said);
    } finally {
        // Revoke after a delay to allow the browser to start the download.
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
}
