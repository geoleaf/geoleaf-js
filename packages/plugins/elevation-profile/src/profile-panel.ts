/*!
 * @geoleaf-plugins/elevation-profile — The panel
 *
 * Opened from the card of a line: the curve at the bottom of the screen, the line in what is left of
 * the map, and a point that follows the cursor.
 *
 * One panel, whatever the number of circuits looked at: another circuit replaces what it shows.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import {
    adoptStylesheet,
    announce,
    createEl,
    findLine,
    getGeoLeaf,
    sewLine,
    showPane,
    hidePane,
    parkElements,
    tLabel,
    type LineFeature,
    type LinePosition,
} from "@geoleaf/host-runtime";
import { pointAt } from "./chart-scale.js";
import css from "./css/elevation-profile.lazy.css";
import { distanceText, metresText, phrase } from "./figure-text.js";
import { frameLine } from "./frame-line.js";
import { createLineMarker } from "./line-marker.js";
import { computeProfile, type ElevationProfile, type ProfileFailure } from "./line-profile.js";
import type { OpenRequest } from "./open-button.js";
import { figures, footerRow, messageBlock, titleBlock } from "./panel-content.js";
import { drawProfile, type ProfileChart } from "./profile-chart.js";
import { createCursor, type ProfileCursor } from "./profile-cursor.js";

/** Why there is no curve, each with its own sentence. */
type Refusal =
    | "notFound"
    | "notALine"
    | "inPieces"
    | "tooLong"
    | "unreachable"
    | "offline"
    | "noElevation"
    | "disabled";

/** A phone, held either way: the card and the panel together would leave no map to see. */
const PHONE = "(max-width: 768px), (max-height: 500px)";
/** The id of the panel, in the interface. */
export const PROFILE_PANE = "elevation-profile";

/** The sentence of each reason the computation gives. `aborted` has none: nobody is waiting. */
const REFUSAL_OF: Record<Exclude<ProfileFailure, "aborted">, Refusal> = {
    "not-a-line": "notALine",
    "too-long": "tooLong",
    network: "unreachable",
    timeout: "unreachable",
    "no-source": "noElevation",
    tile: "noElevation",
    refused: "noElevation",
    disabled: "disabled",
};

/** The sentence of a failure: without a network, there is no use in checking a connection. */
function refusalOf(reason: Exclude<ProfileFailure, "aborted">): Refusal {
    const why = REFUSAL_OF[reason];
    return why === "unreachable" && navigator.onLine === false ? "offline" : why;
}

/** The panel, on the page as long as the application is. */
let container: HTMLElement | null = null;
/** Takes down what is shown: the computation, the cursor, the point on the map. */
let clearCurrent: (() => void) | null = null;
/** Opens again the card put away on a phone. */
let reopenCard: (() => void) | null = null;

/** The panel, built when none is on the page: out of sight until the interface takes it. */
function ensureContainer(): HTMLElement {
    if (container) return container;
    adoptStylesheet(css, "gl-elevation-profile");
    container = createEl("div", "gl-elevation-profile", { tabindex: "-1" });
    parkElements(container);
    return container;
}

/** The name on the card the button was pressed in, or an empty string. */
function cardName(button: HTMLElement | undefined): string {
    const card = button?.closest(".gl-poi-sidepanel, .gl-poi-popup, .maplibregl-popup");
    const title = card?.querySelector(".gl-poi-sidepanel__title, .gl-poi-popup__title");
    return title?.textContent?.trim() ?? "";
}

/** What puts the card back where it was, from the feature it was about. */
function cardOpener(request: OpenRequest, feature: LineFeature): (() => void) | null {
    const { layerId, featureId = null, lngLat } = request;
    if (!layerId || !lngLat) return null;
    const detail = {
        layerId,
        featureId,
        lngLat,
        properties: feature.properties ?? {},
        geometry: feature.geometry ?? null,
        // Only a popup is placed by it.
        point: { x: 0, y: 0 },
    };
    return () => {
        const cards = getGeoLeaf()?.["FeatureInfo"] as
            { openSidePanel?(detail: unknown): void } | undefined;
        cards?.openSidePanel?.(detail);
    };
}

/**
 * Puts the card away when it would stand in the way: a popup always — it points at a place the map
 * is about to leave — and the side card on a phone, where it hides the map.
 *
 * @returns What opens it again, or `null` when there is nothing to open again.
 */
function putCardAway(request: OpenRequest, feature: LineFeature | null): (() => void) | null {
    if (!request.button?.closest(".gl-poi-sidepanel")) {
        request.close?.();
        return null;
    }
    if (!window.matchMedia(PHONE).matches) return null;
    request.close?.();
    return feature ? cardOpener(request, feature) : null;
}

/** Says why there is no curve, in the panel and to a screen reader. */
function showRefusal(body: HTMLElement, why: Refusal, retry: () => void): void {
    const text = tLabel(`elevation-profile.refusal.${why}`);
    body.replaceChildren(
        messageBlock(text, why === "unreachable" || why === "offline" ? retry : undefined)
    );
    announce(text);
}

/** Draws the curve and what goes with it. Returns what takes them down. */
function showProfile(body: HTMLElement, profile: ElevationProfile): () => void {
    const marker = createLineMarker();
    const plot = createEl("div", "gl-ep-plot");
    body.replaceChildren(figures(profile), plot, footerRow(profile.credits));
    let cursor: ProfileCursor | null = null;
    const chart: ProfileChart = drawProfile(plot, profile, () => cursor?.refresh());
    cursor = createCursor(plot, {
        length: profile.length,
        box: () => chart.box(),
        yOf: (elevation) => chart.yOf(elevation),
        pointAt: (distance) => pointAt(profile, distance),
        onMove: (point) => marker.moveTo(point.position),
    });
    announce(
        phrase(
            "elevation-profile.state.ready",
            distanceText(profile.length),
            metresText(profile.ascent),
            metresText(profile.descent)
        )
    );
    return () => {
        cursor?.dispose();
        chart.dispose();
        marker.remove();
    };
}

/** Computes the profile of a line and shows it. Returns what gives it up. */
function runProfile(body: HTMLElement, line: readonly LinePosition[]): () => void {
    let abort = new AbortController();
    let takeDown: (() => void) | null = null;
    const run = async (): Promise<void> => {
        abort = new AbortController();
        const { signal } = abort;
        const waiting = tLabel("elevation-profile.state.loading");
        body.replaceChildren(messageBlock(waiting));
        announce(waiting);
        const outcome = await computeProfile(line, signal);
        // Closed, or on another circuit by now.
        if (signal.aborted) return;
        if (outcome.ok) {
            const stopFraming = frameLine(outcome.profile);
            const clear = showProfile(body, outcome.profile);
            takeDown = () => {
                stopFraming();
                clear();
            };
        } else if (outcome.reason !== "aborted") {
            showRefusal(body, refusalOf(outcome.reason), retry);
        }
    };
    const retry = (): void => {
        // The button pressed is about to go: the focus stays in the panel.
        container?.focus({ preventScroll: true });
        void run();
    };
    void run();
    return () => {
        abort.abort();
        takeDown?.();
    };
}

/** Gives up what is shown, and what would open the card again. */
function clear(): void {
    clearCurrent?.();
    clearCurrent = null;
    reopenCard = null;
}

/**
 * Opens the panel on the line of the card the button was pressed in.
 *
 * @param request - The press: the feature, and what holds the button.
 */
export function openProfilePanel(request: OpenRequest): void {
    // Read before the card goes.
    const name = cardName(request.button);
    const found = findLine(request);
    const opener = putCardAway(request, found.ok ? found.feature : null);

    const panel = ensureContainer();
    clear();
    const content = createEl("div", "gl-ep-content");
    panel.replaceChildren(...(name ? [titleBlock(name)] : []), content);
    showPane(PROFILE_PANE);
    reopenCard = opener;

    const line = found.ok ? sewLine(found.parts) : null;
    if (!line) {
        const why = !found.ok
            ? found.reason === "not-a-line"
                ? "notALine"
                : "notFound"
            : "inPieces";
        showRefusal(content, why, () => undefined);
        return;
    }
    clearCurrent = runProfile(content, line);
}

/** Opened from the menu, without a line: says where a profile comes from. */
export function showHint(): void {
    if (clearCurrent) return;
    const panel = ensureContainer();
    if (panel.childElementCount === 0) {
        panel.replaceChildren(messageBlock(tLabel("elevation-profile.panel.hint")));
    }
}

/** Whether nothing else has taken the place of the panel: another panel, or a tool. */
function isScreenFree(): boolean {
    const ui: { getOpenPanel?(): string | null; getOpenMapTool?(): string | null } | undefined =
        getGeoLeaf()?.UI;
    return !ui?.getOpenPanel?.() && !ui?.getOpenMapTool?.();
}

/** The interface no longer shows the panel: the card put away comes back, if nothing replaced it. */
export function onPanelClosed(): void {
    const reopen = reopenCard;
    clear();
    container?.replaceChildren();
    if (reopen) setTimeout(() => isScreenFree() && reopen());
}

/** Takes the panel down with the application, at once. */
export function destroyProfilePanel(): void {
    clear();
    hidePane(PROFILE_PANE);
    container?.remove();
    container = null;
}
