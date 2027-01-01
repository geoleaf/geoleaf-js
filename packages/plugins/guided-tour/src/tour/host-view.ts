/*!
 * @geoleaf-plugins/guided-tour — The host, as the tour sees it
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The members of the host the tour reads and drives, in one place. A façade is
 * optional: a core built without that capability simply has less to show.
 */
import { getGeoLeaf, isUnknownRecord } from "@geoleaf/host-runtime";

/** A function the interface draws. */
export interface DrawnFunction {
    readonly id: string;
    readonly label: string;
    readonly place: string;
}

/** A function brought on screen. */
export interface RevealedFunction {
    readonly element: HTMLElement;
    release(): void;
}

interface HostUI {
    listFunctions(): readonly DrawnFunction[];
    revealFunction(id: string): Promise<RevealedFunction | null>;
    getOpenPanels(): readonly string[];
    openPanel(id: string): boolean;
    closePanel(id?: string): void;
    getOpenMapTool(): string | null;
    closeMapTool(id?: string): void;
}

interface HostLayers {
    listLayerIds(): readonly string[];
    isEnabled(id: string): boolean;
    isVisible(id: string): boolean;
    setVisibility(id: string, isVisible: boolean, source: string): boolean;
    getFeatures(id: string): readonly GeoJSON.Feature[];
}

interface HostMap {
    getCenter(): { lat: number; lng: number };
    getZoom(): number;
    getBearing(): number;
    getPitch(): number;
    setView(
        center: { lat: number; lng: number },
        zoom: number,
        angle?: { bearing?: number; pitch?: number }
    ): void;
    getContainer(): HTMLElement;
    getBounds(): { west: number; east: number };
    latLngToPoint(at: { lat: number; lng: number }): { x: number; y: number };
}

/** A layer as the profile declares it: what its modules read is looked at, never changed. */
export interface LayerConfig {
    readonly id: string;
    readonly [key: string]: unknown;
}

/** A theme the user may choose. */
interface ThemeChoice {
    readonly id: string;
    readonly layers?: readonly { readonly id: string; readonly visible?: boolean }[];
}

/** A stop of an itinerary. */
export interface Stop {
    readonly coordinates: readonly [number, number];
    readonly name?: string;
}

/** The namespace, narrowed to what the tour uses. */
export interface TourHost {
    readonly Config?: {
        getActiveProfileId(): string | null;
        getActiveProfile(): { readonly layers?: readonly LayerConfig[] } | null;
    };
    readonly UI?: HostUI;
    readonly Layers?: HostLayers;
    readonly Filter?: {
        isEnabled(): boolean;
        hasActiveFilters(): boolean;
        getActiveFilter(): unknown;
        applyFilter(state: unknown): void;
    };
    readonly ThemeSelector?: {
        getCurrentTheme(): string | null | undefined;
        setTheme(id: string, options?: { keepView?: boolean; quiet?: boolean }): Promise<void>;
        getOfferedThemes(): readonly ThemeChoice[];
    };
    readonly Baselayers?: {
        getActiveKey(): string | null;
        setActive(key: string): unknown;
    };
    readonly plugins?: { getAvailableModules(): readonly string[] };
    readonly Taxonomy?: { getBindings(): readonly { readonly layers: readonly string[] }[] };
    readonly MapAccess?: {
        openFeature(
            layerId: string,
            featureId: string | number | null,
            options?: { feature: GeoJSON.Feature }
        ): boolean;
    };
    readonly FeatureInfo?: {
        canOpen(layerId: string, properties: Record<string, unknown>): boolean;
        close(): void;
        getOpenFeature(): { layerId: string; featureId: string | number } | null;
    };
    readonly Routing?: {
        getItinerary?(): readonly Stop[];
        setItinerary?(stops: readonly Stop[]): Promise<boolean>;
    };
    readonly Table?: { setLayer?(layerId: string): void };
}

/** The facades are optional, and the peer range promises what each of them holds. */
function isTourHost(value: unknown): value is TourHost {
    return isUnknownRecord(value);
}

function isHostMap(value: unknown): value is HostMap {
    return isUnknownRecord(value) && typeof value["setView"] === "function";
}

/** The host now. */
export function host(): TourHost {
    const found: unknown = getGeoLeaf();
    return isTourHost(found) ? found : {};
}

/** The map now, or `null`. */
export function hostMap(): HostMap | null {
    const map: unknown = getGeoLeaf()?.Core?.getMap?.();
    return isHostMap(map) ? map : null;
}
