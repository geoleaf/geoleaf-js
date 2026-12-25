/*!
 * @geoleaf-plugins/editor — Public type definitions
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Public type surface of the editor plugin: the shape of `modules.editor` as an integrator writes
 * it, plus the vocabularies the sub-menu and the floating menu accept.
 *
 * ⚠️ **Pure types — no runtime export, and that constraint is load-bearing.** It is why the
 * conflict vocabulary is imported from a leaf module rather than declared here: a value
 * declared in this file would put runtime code on the configuration path.
 *
 * 📌 This block is new on 2026-08-19, and its absence had been invisible: the checker read the
 * first symbol's own TSDoc as the module header, so moving that symbol one line down was enough
 * to make the file "undocumented". It was never documented — it was borrowing.
 */

import type { ConflictStrategy } from "./persistence/conflict-strategies.js";

/** Allowed tool identifiers in the editor sub-menu. */
export type EditorTool =
    "point" | "line" | "polyline" | "polygon" | "select" | "undo" | "redo" | "delete";

/** Initial position preset or pixel coordinates for the floating sub-menu. */
export type MenuPosition =
    "top-left" | "top-right" | "bottom-left" | "bottom-right" | { top: number; left: number };

/**
 * Configuration object for `@geoleaf-plugins/editor`.
 * Read from `modules.editor` of the integrator's GeoLeaf profile.
 * All fields are optional; unset fields fall back to {@link EDITOR_CONFIG_DEFAULTS}.
 * @public
 */
export interface EditorConfig {
    /** Enable or disable the entire plugin. Default: `true`. */
    enabled?: boolean;
    /** Show the "Edit" button in the pill toolbar. Alias: `ui.showEditor`. Default: `true`. */
    showButton?: boolean;
    /**
     * Show the "export this session" toolbar button. Default: `true`.
     *
     * ⚠️ Under `modules.editor.*` and not `ui.*`, on purpose: `addpoi`'s two
     * equivalent flags (`ui.showPoiExport`, `ui.showPoiSubmit`) were declared
     * in NO schema while `ui.schema.json` is `additionalProperties: false` —
     * they were thus unreachable, and their buttons could neither be hidden
     * nor shown.
     */
    showExport?: boolean;
    /**
     * Show the "add a POI" button in the core's mobile toolbar. Default: `true`.
     *
     * ⚠️ Replaces `ui.showAddPoi`, which the CORE read (`init-features.ts`) to
     * decide a button only a PLUGIN could serve. The flag moves down here with
     * the behaviour it governs: the core no longer needs to know a plugin's
     * name to know whether to draw a button.
     */
    showAddPoi?: boolean;
    /**
     * Where the "add a POI" flow takes its initial position. Default: `"placement-mode"`.
     *
     * `"geolocation"` uses the current GPS fix when one is available, and falls back to
     * placement mode when it is not. Absorbed from `modules.addpoi.defaultPosition`.
     */
    poiAddDefaultPosition?: "placement-mode" | "geolocation";
    /**
     * Initial anchor of the floating sub-menu, when it opens without a toolbar button to sit
     * beside. Default: `"top-right"`.
     */
    menuPosition?: MenuPosition;
    /** Subset of tools to display in the sub-menu. Default: all 8 tools. */
    enabledTools?: EditorTool[];
    /** Snap tolerance radius in pixels for polygon closure on the first vertex. Default: `12`. */
    snapPx?: number;
    /**
     * Duplicate-guard radius in METRES for point capture: tapping within this distance of an
     * existing feature on an editable point layer snaps onto it and reports its identity.
     * `0` disables the guard. Default: `50`.
     *
     * ⚠️ Not to be confused with {@link EditorConfig.snapPx}, which is a Terra Draw drawing
     * comfort measured in screen pixels. This one is a ground distance — see
     * `drawing/poi-snap.ts`.
     */
    poiSnapMeters?: number;
    /** Radius in pixels of draggable vertex handles. Clamped to [4, 24]. Default: `8`. */
    vertexHandleSize?: number;
    /** Radius in pixels of midpoint handles. Clamped to [3, 20]. Default: `5`. */
    midpointHandleSize?: number;
    /** Minimum vertex count for a LineString — vertex deletion blocked below. Default: `2`. */
    minVerticesLineString?: number;
    /** Minimum vertex count for a Polygon. Default: `3`. */
    minVerticesPolygon?: number;
    /** REST API settings for online persistence. */
    api?: {
        /**
         * Base URL of a direct write (`POST/PUT/DELETE {baseUrl}/features…`). No default:
         * absent, a direct write is refused (`no-target`); an explicit `""` is the page's own
         * origin.
         */
        baseUrl?: string;
        /** Optional `Authorization` header value (Bearer token, API key, …). Default: `null`. */
        authHeader?: string | null;
        /**
         * Network timeout in ms of a direct write, which then fails and is reported; it is
         * never queued. Default: `8000`.
         */
        timeoutMs?: number;
        /**
         * Property key under which the geometry is sent in the `"collection"` dialect
         * (e.g. `"geom"` → `POST {baseUrl}/{layerId} { ...properties, geom }`). Default: `"geom"`.
         */
        geometryProperty?: string;
    };
    /** Persistence strategy. */
    persistence?: {
        /**
         * Adapter mode. `"auto"`: the outbox whenever this device can hold the layer's writes,
         * online or not, the direct adapter otherwise; `"online"`: always the direct adapter;
         * `"offline"`: always the outbox. Default: `"auto"`.
         */
        mode?: "online" | "offline" | "auto";
        /**
         * Wire dialect of the backend.
         * - `"rest"` (default): `POST/PUT/DELETE {baseUrl}/features?layerId=…` with a `{ feature, layerId }` envelope.
         * - `"collection"`: `POST {baseUrl}/{layerId}` with a flat `{ ...properties, geom: geometry }` body
         *   (OGC API Features / PostgREST-style collection). Create-only for now.
         */
        dialect?: "rest" | "collection";
        /**
         * Conflict resolution when the server answers a direct write with HTTP 409. Default: `"prompt"`.
         *
         * ⚠️ The vocabulary was RE-SPELLED here until 19/08/2026, identical to
         * two other places. It now derives from its single source — a TYPE
         * import, so this file stays a pure type surface, no runtime code.
         */
        conflictResolution?: ConflictStrategy;
    };
    /** Maximum depth of the undo/redo stack per session. Default: `100`. */
    undoStackSize?: number;
    /** Modal and drawer display settings. */
    modal?: {
        /** Screen width threshold (px): ≥ value → centred modal; < value → full-screen drawer. Default: `768`. */
        desktopBreakpointPx?: number;
        /** Maximum width in pixels of the desktop modal. Default: `640`. */
        maxWidthPx?: number;
    };
    /** Show a confirmation dialog before deleting an entity. Default: `true`. */
    confirmDelete?: boolean;
    /** Ask for confirmation if the user closes a modified form without saving. Default: `true`. */
    confirmCancelOnDirty?: boolean;
    /**
     * Pre-selected layer ID in the target-layer dropdown. `null`: the only compatible layer when
     * there is one, otherwise the user picks it. Default: `null`.
     */
    defaultLayer?: string | null;
    /**
     * Without effect: declared and validated, read by no code; the event names are fixed.
     * Default: `"editor"`.
     */
    eventNamespace?: string;
}

// ---------------------------------------------------------------------------
// MapLibre runtime frontier — structural subset used across the plugin.
// The editor stays MapLibre-agnostic (no value import of maplibre-gl): this
// interface narrows the `unknown` returned by GeoLeaf.Core.getMap().getNativeMap()
// at the single seam (internal._getNativeMap). Also passed to
// TerraDrawMapLibreGLAdapter (generic + unconstrained → accepts this shape).
// ---------------------------------------------------------------------------

/** Screen pixel coordinate carried by editor map pointer events. */
export interface EditorPoint {
    x: number;
    y: number;
}

/** Map pointer event surface consumed by the editor (MapLibre `MapMouseEvent` subset). */
export interface EditorMapMouseEvent {
    point: EditorPoint;
    /**
     * Geographic position of the pointer. Optional because the drawing pipeline only ever
     * reads `point` — it is the placement mode (5.1-a) that needs coordinates.
     */
    lngLat?: { lat: number; lng: number };
}

/** A rendered feature returned by {@link EditorMap.queryRenderedFeatures} (MapLibre subset). */
export interface EditorRenderedFeature {
    /**
     * The feature's promoted id — the core sets `promoteId: "id"` on every GeoJSON source it
     * creates, so this mirrors `properties.id` and is **absent when the feature carries none**.
     * It was absent on every non-point layer while the core promoted POINT sources only.
     * Optional rather than `T | undefined`: the second form
     * makes the key present-and-undefined, which a spread merge then uses to overwrite a
     * default (`check-exact-optional-debt`). The identity is resolved through `feature-id.ts`,
     * never read raw.
     */
    id?: string | number;
    geometry: { type: string; coordinates: unknown };
    layer: { id: string };
    properties: Record<string, unknown>;
}

/**
 * Structural subset of the native MapLibre map used across the editor plugin.
 */
export interface EditorMap {
    getContainer(): HTMLElement;
    getCanvas(): HTMLCanvasElement;
    on(type: string, listener: (e: EditorMapMouseEvent) => void): void;
    off(type: string, listener: (e: EditorMapMouseEvent) => void): void;
    once(type: string, listener: (...args: unknown[]) => void): void;
    queryRenderedFeatures(point: EditorPoint): EditorRenderedFeature[];
    loaded(): boolean;
    /**
     * Pan handler. Optional: the placement mode disables panning while the user aims, and a
     * test double that omits it must degrade rather than throw.
     */
    dragPan?: { enable?(): void; disable?(): void };
    /**
     * Layer ids in paint order — what lets the editor MEASURE the layers terra-draw places when
     * it starts. Optional: a test double without it degrades to declaring nothing.
     */
    getLayersOrder?(): string[];
    /** A layer's spec by id, read for the source it draws from. Optional, like `getLayersOrder`. */
    getLayer?(id: string): { source?: unknown } | undefined;
}
