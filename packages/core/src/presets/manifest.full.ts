/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Runtime manifest of the **shipped bundle** — every in-core capability, in load order.
 *
 * ⚠️ The count is deliberately NOT written here: this file IS the registry, so any
 * number in its own header is a second source of truth that can only drift from the array
 * below.
 *
 * The ordered list of capability installers `dist/geoleaf.esm.js` composes on top of the
 * fixed kernel (`app/boot-install.ts`).
 * `bootWithPreset()` iterates it in a single 2-pass loop (declarations,
 * then gated modules), and `SharedModule` walks it for the app-global lifecycles.
 *
 * **This is the only manifest GeoLeaf ships, and it embarks everything** — the library is
 * batteries-included by default. It is not a "preset" in the sense of a menu: there is no
 * preset registry and no other manifest on npm. A consumer who wants a lighter bundle writes
 * their own entry with their own list (see `examples/minimal/entry.ts`) and lets the
 * capabilities they left out tree-shake away.
 *
 * ⚠ **ORDER IS LOAD-BEARING** in the following ways — do not reshuffle casually:
 *   - `route` before `filter` — Kahn's topo-sort tie-breaks on registration order (both
 *     depend on `geojson`), so this keeps the module init order stable ;
 *   - `theme-selector` last — same Kahn tie-break (deps `["geojson"]`, like legend and
 *     filter), which keeps the `geoleaf:app:ready` listener order stable.
 *
 * `pwa` and `offline` are free: `offline` reads `modules.pwa.enabled` from the merged configuration
 * every contributor is handed, not from a state `pwa` posts.
 */

import type { PresetManifest } from "../contracts/preset.contract.js";
import { LABELS_INSTALLER } from "../capabilities/labels/install.js";
import { BRANDING_INSTALLER } from "../capabilities/branding/install.js";
import { COORDINATES_INSTALLER } from "../capabilities/coordinates/install.js";
import { THEME_TOGGLE_INSTALLER } from "../capabilities/theme-toggle/install.js";
import { SCALE_INSTALLER } from "../capabilities/scale/install.js";
import { GEOLOCATION_INSTALLER } from "../capabilities/geolocation/install.js";
import { TAXONOMY_INSTALLER } from "../capabilities/taxonomy/install.js";
import { FEATURE_INFO_INSTALLER } from "../capabilities/feature-info/install.js";
import { CLUSTER_INSTALLER } from "../capabilities/cluster/install.js";
import { TOAST_RENDERER_INSTALLER } from "../capabilities/toast-renderer/install.js";
import { LEGEND_INSTALLER } from "../capabilities/legend/install.js";
import { ROUTE_INSTALLER } from "../capabilities/route/install.js";
import { FILTER_INSTALLER } from "../capabilities/filter/install.js";
import { PERMALINK_INSTALLER } from "../capabilities/permalink/install.js";
import { PWA_INSTALLER } from "../capabilities/pwa/install.js";
import { OFFLINE_INSTALLER } from "../capabilities/offline/install.js";
import { THEME_SELECTOR_INSTALLER } from "../capabilities/theme-selector/install.js";
import { VECTOR_TILES_INSTALLER } from "../capabilities/vector-tiles/install.js";
import { PROFILE_SWITCHER_INSTALLER } from "../capabilities/profile-switcher/install.js";
import { LANGUAGE_SWITCHER_INSTALLER } from "../capabilities/language-switcher/install.js";
import { THEME_PALETTE_INSTALLER } from "../capabilities/theme-palette/install.js";
import { MAP_ACCESS_INSTALLER } from "../capabilities/map-access/install.js";
import { JOIN_INSTALLER } from "../capabilities/join/install.js";
import { RASTER_LAYER_INSTALLER } from "../capabilities/raster-layer/install.js";

/** The shipped bundle's manifest — every in-core capability. */
export const FULL: PresetManifest = {
    id: "full",
    capabilities: [
        // ── Batch 1 ──
        LABELS_INSTALLER,
        // ── Batch 2 (simple UI controls: 5 map controls) ──
        BRANDING_INSTALLER,
        COORDINATES_INSTALLER,
        THEME_TOGGLE_INSTALLER,
        SCALE_INSTALLER,
        GEOLOCATION_INSTALLER,
        // ── Batch 3 (simple API capabilities) — order mirrors the historical boot declaration
        // block (taxonomy → feature-info → cluster), so introspection insertion-order
        // is byte-identical. `cluster` carries no createModule (policy capability).
        TAXONOMY_INSTALLER,
        FEATURE_INFO_INSTALLER,
        CLUSTER_INSTALLER,
        // ── Batch 4 (multi-layer) — toast-renderer BEFORE legend: mirrors the legacy
        // relative order of both their declarations and their gated modules. Note the
        // migrated pair now precedes the still-legacy filter / theme-selector / route
        // (Pass 1 runs before the legacy block) — no test or runtime consumer depends
        // on that global order.
        TOAST_RENDERER_INSTALLER,
        LEGEND_INSTALLER,
        // ── Batch 5 — route BEFORE filter: the legacy boot registered the route module
        // first (boot.ts gate block), and the Kahn topo-sort tie-breaks on registration
        // order (both depend on `geojson`) → keeping this order keeps the init order
        // byte-identical.
        ROUTE_INSTALLER,
        FILTER_INSTALLER,
        // ── Batch 6 — permalink here: it carries share's module, and the legacy boot
        // registered ShareModule last.
        // ⚠️ Its position is not load-bearing: the menu sorts its functions by `order`.
        PERMALINK_INSTALLER,
        // ── Batch 7 — app-global capabilities: their lifecycles are
        // driven by `shared.module` (#7 pwa → #8 offline), untouched. Position is free
        // (the module of `pwa` is a menu slot, without lifecycle). OFFLINE_INSTALLER also
        // carries the static edge to `geoleaf.sync.ts`, whose import-time self-mount `GeoLeaf.Sync` must stay in the
        // closure (data plugins register their sync handler before boot completes).
        PWA_INSTALLER,
        OFFLINE_INSTALLER,
        // ── Batch 8 (closing batch) — theme-selector LAST: the legacy boot registered its
        // declaration and its module after every other one, and the Kahn topo-sort
        // tie-breaks on registration order (deps ["geojson"], like legend and filter) →
        // keeping it last keeps the `geoleaf:app:ready` listener order byte-identical.
        THEME_SELECTOR_INSTALLER,
        // ── The rest is appended: their modules depend on `geojson` alone or do not exist, and the
        // menu sorts its functions by their own `order`, so their rank here is free. Appending
        // keeps every prior registration index — introspection's insertion order is observable.
        // vector-tiles and raster-layer are policy capabilities, like `cluster`: the GeoJSON
        // loader pulls them through the service locator, and does without. The engine of `join`
        // is a lazy chunk: embarking it costs the boot its installer and its report store.
        VECTOR_TILES_INSTALLER,
        PROFILE_SWITCHER_INSTALLER,
        LANGUAGE_SWITCHER_INSTALLER,
        THEME_PALETTE_INSTALLER,
        MAP_ACCESS_INSTALLER,
        JOIN_INSTALLER,
        RASTER_LAYER_INSTALLER,
    ],
};
