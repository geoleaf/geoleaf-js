/*!
 * @geoleaf-plugins/guided-tour — Everything put back as it was
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the tour notes before it starts and puts back at its end: theme, base map, layers, filter,
 * view, panels. Only what differs is touched.
 */
import { isUnknownRecord, Log } from "@geoleaf/host-runtime";
import { host, hostMap } from "./host-view.js";

interface NotedView {
    readonly center: { lat: number; lng: number };
    readonly zoom: number;
    readonly bearing: number;
    readonly pitch: number;
}

/** The state of the map before the tour. Plain data: it crosses a reload. */
export interface Before {
    readonly theme: string | null;
    readonly basemap: string | null;
    readonly layers: Readonly<Record<string, boolean>>;
    readonly filter: unknown;
    /** `null` as long as nothing moved the map: the profile may still be setting it up. */
    view: NotedView | null;
    readonly panels: readonly string[];
}

/** The id of the open profile. */
export function profileId(): string {
    return host().Config?.getActiveProfileId() ?? "";
}

function readView(): NotedView | null {
    const map = hostMap();
    if (!map) return null;
    const { lat, lng } = map.getCenter();
    return {
        center: { lat, lng },
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
    };
}

function readLayers(): Record<string, boolean> {
    const { Layers } = host();
    const ids = Layers?.listLayerIds() ?? [];
    return Object.fromEntries(ids.map((id) => [id, Layers?.isEnabled(id) ?? false]));
}

/** Theme and base map. */
function readLook(): Pick<Before, "theme" | "basemap"> {
    const { ThemeSelector, Baselayers } = host();
    return {
        theme: ThemeSelector?.getCurrentTheme() ?? null,
        basemap: Baselayers?.getActiveKey() ?? null,
    };
}

/** Notes the state of the map. */
export function noteState(): Before {
    const { Filter, UI } = host();
    return {
        ...readLook(),
        layers: readLayers(),
        filter: Filter?.getActiveFilter() ?? null,
        view: null,
        panels: UI?.getOpenPanels() ?? [],
    };
}

/**
 * Notes the view at the last moment: when the user first touches the interface, or when the tour is
 * about to play something. Read sooner, it would be one the profile has not finished setting — a
 * relief tilts the map once its tiles are there.
 *
 * @returns `note`, to call before an example, and `stop`.
 */
export function watchView(before: Before): { note(): void; stop(): void } {
    const note = (): void => {
        before.view ??= readView();
    };
    const onTouch = ({ target }: Event): void => {
        if (!(target instanceof Element && target.closest(".gl-guided-tour"))) note();
    };
    const gestures = ["pointerdown", "wheel", "keydown"] as const;
    for (const type of gestures) {
        document.addEventListener(type, onTouch, { capture: true, passive: true });
    }
    return {
        note,
        stop() {
            for (const type of gestures) {
                document.removeEventListener(type, onTouch, { capture: true });
            }
        },
    };
}

/** Whether what a reload carried over is a state of ours. */
export function isNoted(value: unknown): value is Before {
    return (
        isUnknownRecord(value) && isUnknownRecord(value["layers"]) && Array.isArray(value["panels"])
    );
}

async function restoreTheme(noted: string | null): Promise<void> {
    const { ThemeSelector } = host();
    if (!noted || !ThemeSelector || ThemeSelector.getCurrentTheme() === noted) return;
    await ThemeSelector.setTheme(noted, { keepView: true, quiet: true });
}

function restoreBasemap(noted: string | null): void {
    const { Baselayers } = host();
    if (noted && Baselayers && Baselayers.getActiveKey() !== noted) Baselayers.setActive(noted);
}

/**
 * A layer that differs was changed by the user, whose choice outranks every other source but a
 * change of theme: it is put back as a choice of theirs, and the next theme still decides.
 */
function restoreLayers(noted: Before["layers"]): void {
    const { Layers } = host();
    for (const [id, isOn] of Object.entries(noted)) {
        if (Layers && Layers.isEnabled(id) !== isOn) Layers.setVisibility(id, isOn, "user");
    }
}

function restoreFilter(noted: unknown): void {
    const { Filter } = host();
    if (noted === null || JSON.stringify(Filter?.getActiveFilter()) === JSON.stringify(noted)) {
        return;
    }
    Filter?.applyFilter(noted);
}

function restoreView(noted: NotedView | null): void {
    if (!noted || JSON.stringify(readView()) === JSON.stringify(noted)) return;
    const { center, zoom, bearing, pitch } = noted;
    hostMap()?.setView(center, zoom, { bearing, pitch });
}

function restorePanels(noted: readonly string[]): void {
    const { UI } = host();
    if (!UI) return;
    for (const id of UI.getOpenPanels()) {
        if (!noted.includes(id)) UI.closePanel(id);
    }
    for (const id of noted) UI.openPanel(id);
}

/** Puts the state back. A part that fails is said, and does not stop the others. */
export async function restoreState(before: Before): Promise<void> {
    const steps: (() => unknown)[] = [
        () => restoreTheme(before.theme),
        () => restoreBasemap(before.basemap),
        () => restoreLayers(before.layers),
        () => restoreFilter(before.filter),
        () => restorePanels(before.panels),
        () => restoreView(before.view),
    ];
    for (const step of steps) {
        try {
            await step();
        } catch (error) {
            Log.warn("[guided-tour] part of the map could not be put back.", error);
        }
    }
}
