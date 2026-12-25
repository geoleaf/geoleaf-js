/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Core (feature-info capability) — Shared types
 *
 * The capability's own type surface: the legacy per-layer binding, the two kernel
 * event payloads, the side-panel layout override, and the public façade.
 *
 * ⚠️ This file used to declare TWO parallel type vocabularies of its own — a
 * `FieldType` union of 17 members against the 24 the engine renders, and a
 * `FieldStyle` union of 29 values of which 3 were branched. Both are gone since
 * the deletion pass: the descriptor now points at the contract, which is the
 * one list a schema and a gate can confront. Five parallel vocabularies were
 * measured at the pre-flight; this removes two of them.
 */

import type {
    ActionVariant,
    AttributeEmphasis,
    AttributeWidget,
} from "../../contracts/attributes.contract.js";

/**
 * Field list for a single surface: hidden, or an explicit list.
 *
 * ⚠️ `"all"` was a third member until 02/08/2026. It is retired — see
 * `convert.ts` for what it actually did, which was not what its name said.
 */
type SurfaceConfig = false | readonly FeatureInfoFieldConfig[];

/** Descriptor for a single field to display in tooltip / popup / side-panel. */
export interface FeatureInfoFieldConfig {
    /**
     * Property key to read. Accepts a dotted path resolved against the
     * normalized `{ properties, attributes }` feature model — e.g.
     * `"properties.Name"`, `"attributes.photo"` (see `resolve.ts`).
     */
    readonly field: string;
    /** Human-readable label. Defaults to the raw `field` key when omitted. */
    readonly label?: string;
    /**
     * Which widget renders the value. Defaults to `"text"`.
     *
     * ⚠️ Typed by the CONTRACT rather than by a local union. `FieldType` lived here
     * and declared 17 members against the 24 the engine renders — one of the five
     * parallel type vocabularies the pre-flight found, and the one that made `date`,
     * `url` and `email` "declared but rendered nowhere". A single list cannot
     * diverge from itself.
     */
    readonly type?: AttributeWidget;
    /**
     * Visual emphasis.
     *
     * ⚠️ Typed by the CONTRACT. The local `FieldStyle` declared **29** values of
     * which **3** were branched, and the other 26 produced neither a branch nor a
     * CSS class — measured, twice, a week apart.
     */
    readonly style?: AttributeEmphasis;
    /**
     * Pre-type hint carried verbatim from the authored config, read according to the
     * field's `type`:
     *
     * - image and text — normalized by the render engine (legacy parity): `hero`
     *   (image → hero), `title` (text → title emphasis), `multiline` (text → longtext);
     * - `action` — the button's visual weight, `ActionVariant` (`primary`, `secondary`,
     *   `danger`).
     *
     * ⚠️ One flat key for two meanings, because this legacy descriptor is flat by
     * construction. The `attributes` block types the second meaning per widget, as
     * `ActionOptions.variant`.
     */
    readonly variant?: "hero" | "title" | "multiline" | ActionVariant;
    /** When `true`, the field is never rendered. */
    readonly hidden?: boolean;
    /** Identifier dispatched with `geoleaf:popup:action` for `type: "action"`. */
    readonly actionId?: string;
    /** Side-panel only: wrap this field in a collapsible `<details>` section. */
    readonly accordion?: boolean;
    /** Side-panel only: when `accordion`, render the section expanded initially. */
    readonly defaultOpen?: boolean;
}

/** Per-layer capability config read from `layers.<id>.capabilities.feature-info`. */
export interface FeatureInfoLayerBinding {
    /** Property key used as the popup / side-panel title. Defaults to "name". */
    readonly titleField?: string;
    /** Fields shown in the hover tooltip (rendered in `"safe"` mode). */
    readonly tooltip?: SurfaceConfig;
    /** Fields shown in the click popup (rendered in `"full"` mode). */
    readonly popup?: SurfaceConfig;
    /** Fields shown in the side-panel (rendered in `"full"` mode). */
    readonly sidepanel?: SurfaceConfig;
}

/** Capability-level config read from `modules.feature-info`. */
export interface FeatureInfoConfig {
    /** Gate — the capability is inert when `false` or absent. */
    readonly enabled: boolean;
    /**
     * Options of the click popup surface.
     *
     * `closeButton` shows MapLibre's close cross, and only when it is exactly `true`:
     * Escape and a click on the map already close the popup, and the default must not
     * move under a host that never asked.
     */
    readonly popup?: { readonly closeButton?: boolean };
}

/** `geoleaf:feature:click` kernel seam event detail. */
export interface GeoLeafFeatureClickDetail {
    readonly layerId: string;
    readonly featureId: string | number | null;
    readonly properties: Record<string, unknown>;
    readonly geometry: { readonly type: string; readonly coordinates?: unknown } | null;
    readonly lngLat: { readonly lat: number; readonly lng: number };
    readonly point: { readonly x: number; readonly y: number };
}

/** `geoleaf:feature:hover` kernel seam event detail. */
export interface GeoLeafFeatureHoverDetail {
    readonly layerId: string;
    readonly featureId: string | number | null;
    readonly properties: Record<string, unknown>;
    readonly lngLat: { readonly lat: number; readonly lng: number };
    readonly point: { readonly x: number; readonly y: number };
    readonly zIndex: number;
    readonly phase: "move" | "leave";
}

/** Resolved layout handed to the side-panel when opened programmatically or via injection. */
export interface SidePanelLayout {
    readonly layerId: string;
    readonly fields: readonly FeatureInfoFieldConfig[];
    readonly titleField?: string;
    readonly lngLat?: { readonly lng: number; readonly lat: number };
    readonly featureId?: string | number;
}

/**
 * Injection contract consumed by core's thin side-panel delegate. The plugin's public API is
 * itself this contract — no import relationship across the plugin/core boundary, only a
 * structurally-compatible shape on each side.
 *
 * 🛑 **This interface had an INERT HOMONYM for months, which is what makes this paragraph
 * useful rather than anecdotal.** A same-named file under `contracts/` declared the same
 * three members, better documented, and was implemented by nothing. That is the most
 * misleading configuration there is: a reader looking for "the contract" opens the file
 * that bears its name first, finds it commented, and codes against a signature nobody
 * satisfies.
 *
 * ⚠️ **The written instruction prescribed the opposite — pointing THIS file at the contract
 * — and applying it would have produced two regressions**, on the only two points where the
 * copies had actually diverged:
 *
 * ① The contract declared `coordinates` **required** where the runtime emits it
 *    **optional** (`event-bus.contract.ts`) — a type narrower than the runtime, exactly
 *    the failure mode the instruction itself warned against reproducing.
 * ② It typed `type`/`style` as free `string` where this file imports the CLOSED
 *    vocabulary `AttributeWidget`/`AttributeEmphasis` from `attributes.contract.ts` —
 *    adopting it would have UNDONE the consolidation that removed five parallel
 *    vocabularies. The contract admitted as much itself: that vocabulary "now lives in
 *    `contracts/attributes.contract.ts`".
 *
 * ✅ **The duplicate was REMOVED on 19/08/2026.** It was not reachable through the
 * package's `exports` map (36 entries, no wildcard covered it), so no integrator could
 * name it despite its shipped `.d.ts`; and it had no importer. The removal therefore takes
 * nothing nameable away. **Three homonym-free interfaces leave with it** —
 * `SidePanelFeatureDetail`, `SidePanelFeatureGeometry`, `SidePanelLayoutField` — all at
 * zero importers: they described the payload under names the runtime never uses.
 *
 * 📌 The lesson carries beyond this file: **a file's name does not establish its
 * authority.** What is authoritative is what the runtime emits and what callers import,
 * and both are measurable.
 */
export interface ISidePanelRenderer {
    readonly openSidePanel: (detail: GeoLeafFeatureClickDetail, layout?: SidePanelLayout) => void;
    readonly closeSidePanel: () => void;
    readonly isSidePanelOpen: () => boolean;
}

/**
 * Options of a programmatic opening of an entity surface (`openPopup`, `openSidePanel`).
 */
export interface FeatureSurfaceOpenOptions {
    /**
     * The element the focus returns to when the surface closes — the list entry or the
     * table row the user opened the entity from. When given, the popup also takes the
     * focus on opening, so a keyboard user lands inside it.
     *
     * The focus goes back only if it was lost with the surface (still inside it, or on
     * `<body>`), and only while the element is still in the document.
     */
    readonly returnFocusTo?: HTMLElement;
}

/** `GeoLeaf.FeatureInfo` public façade (6 methods, v2.2.0). */
export interface FeatureInfoPublicApi {
    /** `true` when `modules.feature-info.enabled`. */
    readonly isEnabled: () => boolean;
    /**
     * Closes both the popup **and** the side-panel, whichever is open. A no-op when neither
     * is — it is safe to call unconditionally, e.g. on a route change or a modal opening.
     *
     * ⚠️ **This method is deliberately NOT gated on `modules.feature-info.enabled`**, unlike
     * the four others. Flipping the key to `false` while a surface is open must not strand a
     * panel that no API can then close.
     *
     * @example
     * ```ts
     * GeoLeaf?.FeatureInfo?.close();
     * ```
     */
    readonly close: () => void;
    /**
     * Opens the popup at the click point. `layout` overrides the auto-resolved
     * layer binding — used by callers with no `layers.<id>.capabilities.feature-info`
     * config of their own (POI injection). "Voir plus" reuses the
     * same override when opening the side-panel, so an overridden popup never
     * falls back to a generic auto-resolved side-panel. `options.returnFocusTo` names the
     * element the focus goes back to when the popup — or the side-panel it leads to — closes.
     */
    readonly openPopup: (
        detail: GeoLeafFeatureClickDetail,
        layout?: SidePanelLayout,
        options?: FeatureSurfaceOpenOptions
    ) => void;
    /**
     * Opens the side-panel — programmatic call or POI injection. `options.returnFocusTo`
     * names the element the focus goes back to when the panel closes.
     */
    readonly openSidePanel: (
        detail: GeoLeafFeatureClickDetail,
        layout?: SidePanelLayout,
        options?: FeatureSurfaceOpenOptions
    ) => void;
    /** Layer binding config, or `null` when the layer has no feature-info config. */
    readonly getConfig: (layerId: string) => FeatureInfoLayerBinding | null;
    /**
     * Whether `openPopup`, called without a layout, would show anything for this entity: a
     * popup, or the side panel it falls back to. `false` when the capability is disabled, when
     * the layer declares no reading, or when its popup lists no field and its side panel has
     * nothing to show for this entity. A popup that lists fields counts as something to show,
     * even when the entity carries none of them. A control that opens an entity asks it first,
     * so as not to be offered when it does nothing.
     *
     * @param layerId - The entity's layer.
     * @param properties - The entity's properties.
     * @returns `true` when a surface would open.
     * @example
     * ```ts
     * const opens = GeoLeaf.FeatureInfo?.canOpen("parcels", { ref: "AB-12" }) ?? false;
     * ```
     */
    readonly canOpen: (layerId: string, properties: Record<string, unknown>) => boolean;
    /**
     * The entity an open surface shows — the side-panel's when it is open, else the popup's —
     * by its layer and identifier. `null` when neither is open, or when the entity shown has
     * no identifier. A plugin that acts on « the entity on screen » (edit it, for one) reads it
     * at the moment of the gesture, whichever way the surface was opened: a click, the
     * keyboard entity list, a table row.
     *
     * Not gated on `modules.feature-info.enabled`: it reads, and a disabled capability opens
     * nothing.
     *
     * @returns `{ layerId, featureId }`, or `null`.
     * @example
     * ```ts
     * const shown = GeoLeaf.FeatureInfo?.getOpenFeature();
     * if (shown) console.log(`${shown.layerId} / ${shown.featureId}`);
     * ```
     */
    readonly getOpenFeature: () => {
        readonly layerId: string;
        readonly featureId: string | number;
    } | null;
}
