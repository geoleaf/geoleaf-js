/*!
 * @geoleaf-plugins/print — Page composition maths
 *
 * `buildComposeArgs()` says what to hand `createComposedCanvas()` for the current form state.
 * Both the live preview and the export button go through it; they previously carried two
 * verbatim copies of the same ~45-line block, which is exactly how they could drift apart
 * unnoticed.
 *
 * No DOM, no globals beyond the print config read by `computeZones`/`computeBbox`. That is what
 * makes it directly testable.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import {
    captureDpi,
    computeBbox,
    computeTargetPixels,
    pageBoundedDpi,
    resolvePageDimensions,
} from "./page-format.js";
import { layOutPage, type ComposeOptions } from "./layout-composer.js";
import type { PreparedLegend } from "./overlays/legend-inline.js";
import { readMapCredit } from "./basemap-credit.js";
import { readOutageNotices } from "./outage-notice.js";
import type { EmpriseBbox, PageOrientation, PageZones } from "./types.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** The form state that determines page geometry and composition. */
interface ComposeInputs {
    format: string;
    orientation: PageOrientation;
    /** Scale denominator locked by the emprise step — never recomputed. */
    lockedScale: number;
    center: { lng: number; lat: number };
    dpi: number;
    /**
     * Ceiling on the composed canvas, in pixels — set on a phone (`maxCanvasPxMobile`). The map
     * zone alone was bounded: an A3 plate composed on a Pixel 7 came out at 17.4 Mpx, past the
     * 16 Mpx a mobile canvas accepts. Absent: no ceiling.
     */
    maxCanvasPx?: number;
    /** The captured map: its width says the resolution it was drawn at. */
    capture: { width: number };
    title: string;
    /** Printed under the title, in the same band; never without a title. */
    subtitle?: string;
    description: string;
    /** The legend read from the map; `null` when the page carries none. */
    legend: PreparedLegend | null;
    includeScale: boolean;
    includeNorthArrow: boolean;
    includeAnnotations: boolean;
}

/** Everything a composition pass needs, derived once from {@link ComposeInputs}. */
export interface ComposeArgs {
    zones: PageZones;
    targetPx: Record<keyof PageZones, { widthPx: number; heightPx: number }>;
    composeOpts: ComposeOptions;
    /** Geographic extent of the composed map zone. */
    bbox: EmpriseBbox;
    /** Page dimensions after the orientation swap. */
    widthMm: number;
    heightMm: number;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Derives the zones, pixel targets and composition options for the current form
 * state. Returns `null` when the paper format is not registered — callers treat
 * that as "nothing to draw", as they did before this was factored out.
 */
export function buildComposeArgs(inputs: ComposeInputs): ComposeArgs | null {
    const dims = resolvePageDimensions(inputs.format, inputs.orientation);
    if (!dims) return null;

    const notices = readOutageNotices();
    const asked = {
        includeTitle: !!inputs.title.trim(),
        includeLegend: inputs.legend !== null,
        // The scale bar and north arrow are painted ON the map zone, not in a band
        // of their own — passing them here would shrink the map for nothing.
        includeScale: false,
        includeNorthArrow: false,
        // A credited basemap reserves the footer by itself: the credit is printed there.
        includeFooter: !!inputs.description.trim() || !!readMapCredit() || notices.length > 0,
        footerNotices: notices.length,
    };

    const page = layOutPage(inputs.format, inputs.orientation, asked, inputs.legend);
    const { zones, zoneOpts, legend } = page;
    const dpi = pageBoundedDpi(dims.widthMm, dims.heightMm, inputs.dpi, inputs.maxCanvasPx);
    const targetPx = computeTargetPixels(zones, dpi);
    const bbox = computeBbox(
        inputs.format,
        inputs.lockedScale,
        inputs.orientation,
        inputs.center,
        zoneOpts
    );

    return {
        zones,
        targetPx,
        bbox,
        widthMm: dims.widthMm,
        heightMm: dims.heightMm,
        composeOpts: {
            title: inputs.title,
            ...(inputs.subtitle && { subtitle: inputs.subtitle }),
            description: inputs.description,
            notices,
            scaleDenominator: inputs.lockedScale,
            dpi,
            mapDpi: captureDpi(inputs.capture, inputs.format, inputs.orientation),
            includeScale: inputs.includeScale,
            includeNorthArrow: inputs.includeNorthArrow,
            legend,
            includeAnnotations: inputs.includeAnnotations,
            bbox,
            pageSizeMm: { widthMm: dims.widthMm, heightMm: dims.heightMm },
        },
    };
}
