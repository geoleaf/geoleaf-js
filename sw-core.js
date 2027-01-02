/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
// @ts-check

/**
 * A data origin declared by a profile, as stored for the worker.
 *
 * @typedef {object} DataOrigin
 * @property {string} origin
 * @property {boolean} [cacheable]
 * @property {string[]} roles
 */

/**
 * A record of the offline store, as far as the worker reads it to answer a request.
 *
 * @typedef {object} CachedRecord
 * @property {unknown} [data]
 * @property {boolean} [dataCompressed]
 * @property {CompressionFormat} [dataEncoding]
 * @property {string} [dataType]
 * @property {string} [contentType]
 */
/* eslint-disable no-console */ // Service Worker context — Log module unavailable, console is required
/* global true */ // build-time constant injected by Rollup replace plugin
/**
 * GeoLeaf Service Worker — Unified
 *
 * Single service worker for every bundle (core-only AND with the offline engine).
 * Handles offline cache for:
 * - Static assets (JS, CSS, fonts)
 * - Profile resources (JSON, GeoJSON, SVG)
 * - Configurations (network-first with cache fallback)
 * - Map tiles (Cache API — see the WHAT ACTUALLY RUNS note below)
 *
 * Strategies:
 * - Cache-First (stale-while-revalidate): static assets + profiles
 * - Network-First: configurations
 * - Tile: IndexedDB `geoleaf-db` → Cache API → network → placeholder
 *
 * ✅ ROOT CAUSE n°2 IS REPAIRED (02/08/2026) — and the repair was to REMOVE a
 * number, not to correct one.
 *
 * Until then this file opened `geoleaf-db` at a hard-coded version `2` while the engine
 * declared `3`. IndexedDB refuses to open below the stored version, so `openIndexedDB()`
 * resolved `null` on EVERY call in EVERY deployment: step 1 of the tile strategy was never
 * taken, offline tiles came from the Cache API alone, and the profile download filled a store
 * nothing could read back. Measured from inside the deployed worker before the fix:
 * `open("geoleaf-db", 2)` → `{ ok: false, err: "VersionError" }` against `geoleaf-db@v3`
 * (`scripts/probe-sw-observability.mjs`).
 *
 * The worker now opens WITHOUT a version. An `undefined` version opens at the
 * database's current version and never triggers an upgrade, so the READ-ONLY /
 * NON-PROVISIONING intent below is structurally true rather than defended by an abort — and
 * there is no number left to desynchronise. What replaces the version check is capability
 * detection (`objectStoreNames.contains("layers")`), which stays true across schema versions.
 *
 * ⚠️ AND THE REPAIR CREATED A RISK THAT DID NOT EXIST BEFORE. A worker that never opened the
 * database could never block a schema migration. One that succeeds can — a live connection is
 * the ONLY thing that blocks an upgrade. Hence {@link withIndexedDB}: every handle is closed
 * in a `finally`, and `onversionchange` yields on demand. Never call `openIndexedDB()`
 * directly from a request path.
 *
 * ⚠️ STILL TRUE, and NOT repaired by 3.1: Background Sync is dead by ABSENCE OF EMITTER.
 * No `registration.sync.register` exists anywhere in the repository, so the `sync` listener
 * below never fires. Verified by the pre-vol command of the roadmap, which returns 0.
 *
 * ⚠️ IndexedDB access is READ-ONLY and NON-PROVISIONING by design: the offline engine owns
 * the `geoleaf-db` schema, and this SW must NEVER create or upgrade it.
 *
 * @version 4.4.1
 */

"use strict";

// true is a build-time constant — injected as a plain boolean by Rollup.
// In production all SW console.log calls are removed at build time via terser.
const _SW_DEBUG = typeof true !== "undefined" ? true : false;

// ═══════════════════════════════════════════════════════════════════════════════════════
// CACHE NAMING — survival across a deployment is carried by the NAME CONSTRUCTOR,
// never by an exception list.
// ═══════════════════════════════════════════════════════════════════════════════════════
//
// 🛑 WHAT `activate` REALLY DOES, measured: it does not raze "on every version bump",
// it razes ON EVERY BUILD. `scripts/build-deploy.cjs` suffixes `CACHE_VERSION` with a
// `Date.now()` — and the comment there explicitly says "so the SW purges old caches on
// every build". Read off the four deployed variants: THREE different timestamps for a
// single `build:deploy`. Deploying during a field campaign therefore razed the
// downloaded basemap, with no version having changed.
//
// The intent is right for the STATIC — code re-downloadable from a server the user
// has necessarily just reached. It is wrong for what the USER deliberately cached.
//
// THE RULE: a cache survives BECAUSE ITS NAME CARRIES NO VERSION, and it carries none
// because its content belongs to the user and not to the build. No name is written
// twice, there is no list to keep current, and a future durable cache survives by
// construction — naming it `geoleaf-data-*` is enough.
const CACHE_VERSION = "geoleaf-v4.4.1-49771acb2108";

/**
 * Purgeable: code, re-downloadable. Holds what the build LISTS — the pre-cache and the files of
 * the plugins loaded on demand — and nothing else: `GeoLeaf.Storage.forgetDevice()` keeps this
 * bucket, so that the page still opens off-network once the device has changed hands.
 */
const CACHE_STATIC = `${CACHE_VERSION}-static`;
/**
 * Purgeable, and erased when the device is forgotten: the images, fonts and scripts met along
 * the way that no build listed. A session's own document may be among them — its address ends in
 * `.png` like any icon's, and the browser sends the cookies with both.
 */
const CACHE_ASSETS = `${CACHE_VERSION}-assets`;
/** Purgeable: profile resources, re-downloadable. */
const CACHE_PROFILE_PREFIX = `${CACHE_VERSION}-profile-`;
/**
 * DURABLE — no version in the name, deliberately.
 *
 * This is the basemap the user downloaded to go into the field. Re-downloading it
 * assumes a network they precisely do not have.
 *
 * ⚠️ Renamed once. No transitional clause accompanies the rename, and the
 * no-migration decision is what allows it: the application had no users, so no
 * device carries the old `${CACHE_VERSION}-tiles` name. At the first field
 * deployment, renaming a durable cache will require a bridge — not now.
 */
const CACHE_TILES = "geoleaf-data-tiles";
const CACHE_RUNTIME = `${CACHE_VERSION}-runtime`;

// ═══════════════════════════════════════════════════════════════════════════════════════
// TILE CACHE BOUNDING — a DATA-LOSS guard
// ═══════════════════════════════════════════════════════════════════════════════════════
//
// 🛑 THIS IS NOT A PERFORMANCE TOPIC. Browsers evict by ORIGIN, never by store.
// IndexedDB is bounded (`maxCacheBytes`, LRU eviction, an event) and carries `outbox`
// and `features` — field captures with NO other copy. `CACHE_TILES` was bounded by
// nothing. Under disk pressure, a tile cache free to grow can therefore get the
// ENTIRE origin evicted, unsynchronised captures included.
//
// ⚠️ And persistence does not answer the objection. Measured: two OPPOSITE verdicts
// on the same origin — `persist()` REFUSED in headless Chromium on a fresh profile
// (~800 MB quota), GRANTED in real Chrome (~10 GB). It depends on the user's
// engagement with the ORIGIN, not on a property of the application — a field device
// opening a production origin for the first time starts in `bestEffort`.
//
// ⚠️ WHY A COUNT AND NOT BYTES. The Cache API exposes no entry's size, and
// `estimate()` measures the whole origin, not one store. The count is the only
// portable, cheap bound; `estimate()` serves as the ESCAPE HATCH. The byte
// equivalence is written in the spec (`specs/capacites/offline.md` §Arbitrage du
// stockage) and NOWHERE ELSE — copying it here would make two truths that diverge.

/**
 * FALLBACK cap, in entry count, when no profile publishes one.
 *
 * ⚠️ The fallback BOUNDS, it does not open: a core-only deployment has no database
 * to read, and "no value read" must never mean "no limit". The byte equivalence
 * (measured, and SPREAD by a factor of 10) is written in the spec, not here.
 *
 * ⚠️ MIRROR literal of the `modules.offline.cache.maxTileCacheEntries` default
 * (`capabilities/offline/offline-capability.ts`). `config-schema-coverage.test.ts`
 * checks both say the same number — the worker cannot import the schema.
 */
const TILE_CACHE_MAX_ENTRIES = 2000;

/**
 * `preferences`-store key where the engine publishes the cap.
 *
 * ⚠️ Literal SHARED with `capabilities/offline/tile-budget.ts`, which cannot be
 * imported here — this file is copied as-is, no bundler. A source guard checks both
 * say the same thing.
 */
const TILE_BUDGET_KEY = "offline.tileCacheMaxEntries";

/**
 * Cap of the RUNTIME cache, in entries. It holds what no other cache claimed — data fetched
 * for display from an origin no profile declared — and was the only cache with no bound: on
 * a device that stays in the field it grew with every distinct address ever answered. Small
 * on purpose: it is a fallback for the last things seen, not a store.
 */
const RUNTIME_CACHE_MAX_ENTRIES = 200;

/** FIFO trim low-water mark: trigger AT the cap, come back down to this fraction. */
const TILE_CACHE_TRIM_RATIO = 0.8;

/** Share of the ORIGIN quota beyond which trimming stops being routine. */
const TILE_CACHE_PRESSURE_RATIO = 0.8;

/** Trim target under pressure — deliberately far below the nominal cap. */
const TILE_CACHE_PRESSURE_TRIM_TO = 400;

/**
 * Amortisation: `cache.keys()` is O(n), we do not pay it on every tile.
 *
 * ⚠️ The counter STARTS at this value, so the worker's first `put` checks. Not a
 * detail: the browser restarts the worker whenever it wants, and a worker waiting 50
 * tiles before looking would let a cache already ten times too full live on.
 */
const TILE_CACHE_CHECK_EVERY = 50;

/**
 * Memoised cap. `null` = not read yet.
 * @type {number | null}
 */
let _tileMaxEntries = null;

/** Tile puts since the last check — see {@link TILE_CACHE_CHECK_EVERY}. */
let _tilePutsSinceCheck = TILE_CACHE_CHECK_EVERY;

// Core assets to pre-cache — injected by build-deploy.cjs at build time
/** @type {string[]} */
const STATIC_ASSETS = ["index.html", "icons/fav.png", "manifest.json", "icons/icon-192.png", "dist/geoleaf-main.min.css?v=eb7778d4", "dist/chunks/geoleaf-bundle-esm-entry-BqHwleYl.js", "dist/chunks/geoleaf-chunk-core-utils-DYf8pyzN.js", "dist/chunks/geoleaf-chunk-geojson-NJ9tvQja.js", "dist/chunks/geoleaf-chunk-ui-controls-DlToNkHi.js", "profiles/geoleaf.config.json", "boot-guard.js?v=53230fb9", "vendor/maplibre-gl/maplibre-gl.css", "vendor/maplibre-gl/global.mjs", "dist/geoleaf.esm.js?v=71e57353", "dist/geoleaf-offline-ui.plugin.js?v=b700e674", "dist/geoleaf-routing.plugin.js?v=09a53ab3", "dist/geoleaf-elevation-profile.plugin.js?v=d7422e85", "dist/geoleaf-guided-tour.plugin.js?v=f0dc3218", "init.js", "vendor/maplibre-gl/maplibre-gl-worker.mjs?v=6.23.1", "vendor/maplibre-gl/maplibre-gl.mjs", "dist/geoleaf-routing.entry-G4HSuGRx.js", "dist/geoleaf-elevation-profile.entry-VbtgYcUo.js", "dist/geoleaf-guided-tour.entry-BnIAjQGh.js", "dist/geojson-worker.js?v=fb0868fd"];

/**
 * The files of every plugin the application loads ON DEMAND — injected by build-deploy.cjs
 * (`lib/lazy-plugin-assets.cjs`), never pre-cached at install.
 *
 * 🛑 Kept apart from {@link STATIC_ASSETS} on purpose. A plugin loaded on demand is an
 * `import()`, served from `CACHE_STATIC` — never from IndexedDB, where the offline preparation
 * writes the zone. Pre-cached at install, these files would cancel the laziness they exist
 * for; left out entirely, a plugin the user had not opened online was unreachable offline
 * after a preparation that reported success. They are fetched on the user's gesture instead:
 * `PRECACHE_LAZY_PLUGINS`, sent by the preparation.
 * @type {string[]}
 */
const LAZY_PLUGIN_ASSETS = ["dist/chunks/geoleaf-app-lang-fr-96122747.js", "dist/chunks/geoleaf-app-lang-en-7c9a692e.js", "dist/chunks/geoleaf-app-lang-es-38f2a225.js", "dist/chunks/geoleaf-app-lang-pt-bc245c50.js", "dist/chunks/geoleaf-app-lang-it-c95a0013.js", "dist/chunks/geoleaf-app-lang-de-61a0b94d.js", "dist/geoleaf-table.plugin.js?v=39edcee7", "dist/geoleaf-print.plugin.js?v=828c152a", "dist/geoleaf-measure.plugin.js?v=71445148", "dist/geoleaf-isochrone.plugin.js?v=80038233", "dist/geoleaf-editor.plugin.js?v=08fb45fa", "dist/geoleaf-cog.plugin.js?v=8553f8ac", "dist/geoleaf-file-import.plugin.js?v=771dc5c2", "dist/geoleaf-websocket.plugin.js?v=d5ef23bb", "dist/geoleaf-flatgeobuf.plugin.js?v=23897a51", "dist/geoleaf-geocoding.plugin.js?v=a5d7b95b", "dist/geoleaf-position-share.plugin.js?v=0e9c3e16", "dist/geoleaf-realtime-layer.plugin.js?v=9fcf8926", "dist/geoleaf-connector.plugin.js?v=fae152e3", "dist/geoleaf-spatial-join.plugin.js?v=304465cd", "dist/geoleaf-timeline.plugin.js?v=8d4c46cb", "dist/geoleaf-navigation.plugin.js?v=3bab5568", "dist/geoleaf-table.entry-CX9Z8A7A.js", "dist/geoleaf-print.entry-Bv955Aro.js", "dist/geoleaf-measure.lang-fr-D7JaMNbk.js", "dist/geoleaf-measure.lang-en-C0v7ewAx.js", "dist/geoleaf-measure.lang-es-CmPjNm56.js", "dist/geoleaf-measure.lang-pt-BG-v9Fub.js", "dist/geoleaf-measure.lang-it-C7j3fpup.js", "dist/geoleaf-measure.lang-de-DFGmktzA.js", "dist/geoleaf-isochrone.entry-CBV6AZ0j.js", "dist/geoleaf-editor.entry-CdWkBJ-4.js", "dist/geoleaf-websocket.native-ws.transport-DNPDBoPL.js", "dist/geoleaf-geocoding.lang-fr-BPJuQfTQ.js", "dist/geoleaf-geocoding.lang-en-CUyHR5jb.js", "dist/geoleaf-geocoding.lang-es-GXJugW_i.js", "dist/geoleaf-geocoding.lang-pt-je8TQxzK.js", "dist/geoleaf-geocoding.lang-it-BNKfqhJA.js", "dist/geoleaf-geocoding.lang-de-Dso7PPR3.js", "dist/geoleaf-position-share.lang-fr-PkPYf0W4.js", "dist/geoleaf-position-share.lang-en-BCZjFEAD.js", "dist/geoleaf-position-share.lang-es-Cu9tn_N4.js", "dist/geoleaf-position-share.lang-pt-CVE-_mj_.js", "dist/geoleaf-position-share.lang-it-ICu_kE-R.js", "dist/geoleaf-position-share.lang-de-C5JkrS53.js", "dist/geoleaf-realtime-layer.runtime-CFDqIHYk.js", "dist/geoleaf-realtime-layer.polling-source-4MaI9N8P.js", "dist/geoleaf-realtime-layer.push-sources-nENh-cj5.js", "dist/geoleaf-realtime-layer.layer-updater-RBsyPDOH.js", "dist/geoleaf-realtime-layer.json-decoder-CGMnsUUy.js", "dist/geoleaf-realtime-layer.gtfs-rt-DB_vLNEn.js", "dist/geoleaf-connector.lang-fr-BxBi5l5w.js", "dist/geoleaf-connector.lang-en-DACZ8wD5.js", "dist/geoleaf-connector.lang-es-3nLG5V9J.js", "dist/geoleaf-connector.lang-pt-DzyXDOqi.js", "dist/geoleaf-connector.lang-it-CNPid1yi.js", "dist/geoleaf-connector.lang-de-BCaUrmIV.js", "dist/geoleaf-timeline.lang-fr-BaaEolev.js", "dist/geoleaf-timeline.lang-en-D6lwXGEX.js", "dist/geoleaf-timeline.lang-es-C85VdMjb.js", "dist/geoleaf-timeline.lang-pt-C4e2_kmb.js", "dist/geoleaf-timeline.lang-it-Bv4D845y.js", "dist/geoleaf-timeline.lang-de-BWUFZS2t.js", "dist/geoleaf-navigation.lang-fr-ljofpzfh.js", "dist/geoleaf-navigation.lang-en-DqUXpbGu.js", "dist/geoleaf-navigation.lang-es-sOXBG58b.js", "dist/geoleaf-navigation.lang-pt-C5QhUbKE.js", "dist/geoleaf-navigation.lang-it-BnnTJADr.js", "dist/geoleaf-navigation.lang-de-CRQnf2fE.js", "dist/chunks/geoleaf-qrcode-BbtQICKA.js", "dist/chunks/geoleaf-offline-engine-entry-CKdv7_c4.js", "dist/chunks/geoleaf-feature-list-CKqRcnA-.js", "dist/chunks/geoleaf-view-compass-bt68OzS4.js", "dist/chunks/geoleaf-pick-point-B69q9MWg.js", "dist/chunks/geoleaf-join-engine-entry-BLsM0LxL.js", "dist/chunks/geoleaf-classes-entry-y9eGgTbO.js", "dist/chunks/geoleaf-esm-BLll7BEu.js", "dist/chunks/geoleaf-interior-point-ydS6xDU1.js", "dist/chunks/geoleaf-lang-fr-GCkBEKIF.js", "dist/chunks/geoleaf-lang-en-BKCVFKal.js", "dist/chunks/geoleaf-lang-es-Bo6KH6tv.js", "dist/chunks/geoleaf-lang-pt-CWME_iLA.js", "dist/chunks/geoleaf-lang-it-DEXrLJ1s.js", "dist/chunks/geoleaf-lang-de-BrIOG2gp.js", "dist/geoleaf-offline-ui.lang-fr-DjLZYgHP.js", "dist/geoleaf-offline-ui.lang-en-DFAHkBPT.js", "dist/geoleaf-offline-ui.lang-es-BDTsBHXS.js", "dist/geoleaf-offline-ui.lang-pt-CBKW14eM.js", "dist/geoleaf-offline-ui.lang-it-Dq83cL5K.js", "dist/geoleaf-offline-ui.lang-de-BqP5wbCA.js", "dist/geoleaf-routing.gpx-file-DRV3SwF3.js", "dist/geoleaf-routing.ign-CwThRWUi.js", "dist/geoleaf-routing.brouter-rrv85NIZ.js", "dist/geoleaf-routing.lang-fr-G1kkw2H3.js", "dist/geoleaf-routing.lang-en-CzwhwUbR.js", "dist/geoleaf-routing.lang-es-CfW5BK8_.js", "dist/geoleaf-routing.lang-pt-CM3Yp2Rs.js", "dist/geoleaf-routing.lang-it-n52KHQG4.js", "dist/geoleaf-routing.lang-de-CDWcVO_a.js", "dist/geoleaf-elevation-profile.line-profile-C4-6K9SM.js", "dist/geoleaf-elevation-profile.profile-panel-BhoNpCw-.js", "dist/geoleaf-elevation-profile.offline-preparation-DCIfzsU_.js", "dist/geoleaf-elevation-profile.lang-fr-DxkX-Ejv.js", "dist/geoleaf-elevation-profile.lang-en-BBAuh1F-.js", "dist/geoleaf-elevation-profile.lang-es-CdN7lSRC.js", "dist/geoleaf-elevation-profile.lang-pt-BXq273EL.js", "dist/geoleaf-elevation-profile.lang-it-DUE_x-jz.js", "dist/geoleaf-elevation-profile.lang-de-BV4tWCT3.js", "dist/geoleaf-guided-tour.lang-fr-Bes-KO8G.js", "dist/geoleaf-guided-tour.lang-en-B3TOqePp.js", "dist/geoleaf-guided-tour.lang-es-WkOLpQ_k.js", "dist/geoleaf-guided-tour.lang-pt-CtkKOPQv.js", "dist/geoleaf-guided-tour.lang-it-CNQmLmz1.js", "dist/geoleaf-guided-tour.lang-de-tyCTVHoz.js", "dist/geoleaf-guided-tour.tour-BBtIzrt2.js", "dist/geoleaf-table.export-excel-Cmh37Iu8.js", "dist/geoleaf-table.lang-fr-CaJDS9qg.js", "dist/geoleaf-table.lang-en-BQSGYZwF.js", "dist/geoleaf-table.lang-es-CrYfp0u2.js", "dist/geoleaf-table.lang-pt-DmdpTomr.js", "dist/geoleaf-table.lang-it-FwwQvkzT.js", "dist/geoleaf-table.lang-de-eC4AS-PY.js", "dist/geoleaf-print.map-overlays-Cfpo72hx.js", "dist/geoleaf-print.legend-inline-DBp3N7Jy.js", "dist/geoleaf-print.server-fallback-BWxLoinK.js", "dist/geoleaf-print.jspdf-D2yp8NvI.js", "dist/geoleaf-print.lang-fr-De35Jpzc.js", "dist/geoleaf-print.lang-en-CU0ZcwU_.js", "dist/geoleaf-print.lang-es-D9rNh5Oh.js", "dist/geoleaf-print.lang-pt-DuLdF8w2.js", "dist/geoleaf-print.lang-it-CdlT8kC9.js", "dist/geoleaf-print.lang-de-BeKomB-K.js", "dist/geoleaf-isochrone.ign-CIObc1fp.js", "dist/geoleaf-isochrone.lang-fr-DliYyJ-i.js", "dist/geoleaf-isochrone.lang-en-DjsPluSH.js", "dist/geoleaf-isochrone.lang-es-P0ICM0mk.js", "dist/geoleaf-isochrone.lang-pt-ECsNF0qn.js", "dist/geoleaf-isochrone.lang-it-DMqtLX8r.js", "dist/geoleaf-isochrone.lang-de-cbn4nlUy.js", "dist/geoleaf-editor.lang-fr-DLlw19OW.js", "dist/geoleaf-editor.lang-en-B30_QEBB.js", "dist/geoleaf-editor.lang-es-BPRx6f87.js", "dist/geoleaf-editor.lang-pt-BXGwRCjs.js", "dist/geoleaf-editor.lang-it-D-Iegoky.js", "dist/geoleaf-editor.lang-de-BFwU3VsM.js", "dist/geoleaf-editor.conflict-resolution-4odlBxtp.js", "dist/geoleaf-editor.queue-detail-D5oFCcCl.js", "dist/geoleaf-editor.terra-draw-CvR6I6pk.js", "dist/geoleaf-editor.modes-BSgGyjXx.js", "dist/geoleaf-editor.keyboard-tools-BYjGQU2d.js", "dist/geoleaf-editor.local-draft-engine-BpQIm3_i.js", "dist/geoleaf-editor.session-export-file-CWOjUtdx.js", "dist/geoleaf-websocket.message-ceiling-CegqDig1.js", "dist/geoleaf-realtime-layer.stale-announce-DMtxAh45.js", "dist/chunks/geoleaf-table-keep-BPp3B1j2.js", "dist/chunks/geoleaf-recode-entry-DNHy3tup.js", "dist/geoleaf-elevation-profile.figure-text-DhNVU4Gq.js", "dist/geoleaf-guided-tour.essentials.lang-fr-CVDImlV5.js", "dist/geoleaf-guided-tour.essentials.lang-en-DjeCXbmQ.js", "dist/geoleaf-guided-tour.essentials.lang-es-Dw9TTP79.js", "dist/geoleaf-guided-tour.essentials.lang-pt-C9sULOP5.js", "dist/geoleaf-guided-tour.essentials.lang-it-D4Id_AsR.js", "dist/geoleaf-guided-tour.essentials.lang-de-BgEZaQ20.js", "dist/geoleaf-guided-tour.view.lang-fr-ayA0VfFl.js", "dist/geoleaf-guided-tour.view.lang-en-CrT7v2V5.js", "dist/geoleaf-guided-tour.view.lang-es-DmhLkHOK.js", "dist/geoleaf-guided-tour.view.lang-pt-CjBw90xz.js", "dist/geoleaf-guided-tour.view.lang-it-2wIbTnxB.js", "dist/geoleaf-guided-tour.view.lang-de-C3Ocg9RF.js", "dist/geoleaf-guided-tour.scale.lang-fr-mUC2FBmc.js", "dist/geoleaf-guided-tour.scale.lang-en-QbaPXC9R.js", "dist/geoleaf-guided-tour.scale.lang-es-DR1oKFBJ.js", "dist/geoleaf-guided-tour.scale.lang-pt-DM1wMCfu.js", "dist/geoleaf-guided-tour.scale.lang-it-Dh-RoKO3.js", "dist/geoleaf-guided-tour.scale.lang-de-Bp9NIyfG.js", "dist/geoleaf-guided-tour.coordinates.lang-fr-Ch6Ir0v5.js", "dist/geoleaf-guided-tour.coordinates.lang-en-a55gpoIu.js", "dist/geoleaf-guided-tour.coordinates.lang-es-Cv0lMZud.js", "dist/geoleaf-guided-tour.coordinates.lang-pt-BYPF8XNf.js", "dist/geoleaf-guided-tour.coordinates.lang-it-f58eRUDi.js", "dist/geoleaf-guided-tour.coordinates.lang-de-D3Qij-dd.js", "dist/geoleaf-guided-tour.cluster.lang-fr-BjiVDAKZ.js", "dist/geoleaf-guided-tour.cluster.lang-en-C0nW0tx5.js", "dist/geoleaf-guided-tour.cluster.lang-es-DS3YJoDo.js", "dist/geoleaf-guided-tour.cluster.lang-pt-DOFWD9f9.js", "dist/geoleaf-guided-tour.cluster.lang-it-Oyf-y-fF.js", "dist/geoleaf-guided-tour.cluster.lang-de-6WxSnZPD.js", "dist/geoleaf-guided-tour.labels.lang-fr-Cxu5vWYB.js", "dist/geoleaf-guided-tour.labels.lang-en-B6Qn33E4.js", "dist/geoleaf-guided-tour.labels.lang-es-Qg3y0y6T.js", "dist/geoleaf-guided-tour.labels.lang-pt-CnC13EiN.js", "dist/geoleaf-guided-tour.labels.lang-it-vr8nX0eQ.js", "dist/geoleaf-guided-tour.labels.lang-de-FTP-cvEQ.js", "dist/geoleaf-guided-tour.profile-switcher.lang-fr-DG14sJM5.js", "dist/geoleaf-guided-tour.profile-switcher.lang-en-Dystpo5U.js", "dist/geoleaf-guided-tour.profile-switcher.lang-es-B3EF7Z5P.js", "dist/geoleaf-guided-tour.profile-switcher.lang-pt-CuJnujZb.js", "dist/geoleaf-guided-tour.profile-switcher.lang-it-Dwcs6Ehb.js", "dist/geoleaf-guided-tour.profile-switcher.lang-de-huGjPo0D.js", "dist/geoleaf-guided-tour.theme-selector.lang-fr-DYdEJFNK.js", "dist/geoleaf-guided-tour.theme-selector.lang-en-BwPFROmK.js", "dist/geoleaf-guided-tour.theme-selector.lang-es-BWJ0ihWD.js", "dist/geoleaf-guided-tour.theme-selector.lang-pt-CoAoBQbx.js", "dist/geoleaf-guided-tour.theme-selector.lang-it-DvlZ_urW.js", "dist/geoleaf-guided-tour.theme-selector.lang-de-CKMmT3Uv.js", "dist/geoleaf-guided-tour.layers.lang-fr-BCYRYkZX.js", "dist/geoleaf-guided-tour.layers.lang-en-BAfSL4au.js", "dist/geoleaf-guided-tour.layers.lang-es-B0Pt-1Lr.js", "dist/geoleaf-guided-tour.layers.lang-pt-BSN-3bpN.js", "dist/geoleaf-guided-tour.layers.lang-it-SSWUH75s.js", "dist/geoleaf-guided-tour.layers.lang-de-DFdZaC_6.js", "dist/geoleaf-guided-tour.legend.lang-fr-CX6QbSTZ.js", "dist/geoleaf-guided-tour.legend.lang-en-CANUK3t1.js", "dist/geoleaf-guided-tour.legend.lang-es-CsGOaymz.js", "dist/geoleaf-guided-tour.legend.lang-pt-At3wh3tf.js", "dist/geoleaf-guided-tour.legend.lang-it-BxrePRAM.js", "dist/geoleaf-guided-tour.legend.lang-de-ooZ0ZLEN.js", "dist/geoleaf-guided-tour.join.lang-fr-ooyWXGC-.js", "dist/geoleaf-guided-tour.join.lang-en-Dz4S7Kw2.js", "dist/geoleaf-guided-tour.join.lang-es-DG3XW4Od.js", "dist/geoleaf-guided-tour.join.lang-pt-CbE8AwEM.js", "dist/geoleaf-guided-tour.join.lang-it-BBMV1H9v.js", "dist/geoleaf-guided-tour.join.lang-de-CGDNdweC.js", "dist/geoleaf-guided-tour.spatial-join.lang-fr-DKmuqjUY.js", "dist/geoleaf-guided-tour.spatial-join.lang-en-FdQfsDUP.js", "dist/geoleaf-guided-tour.spatial-join.lang-es-D27FPnD-.js", "dist/geoleaf-guided-tour.spatial-join.lang-pt-DWY2qCC3.js", "dist/geoleaf-guided-tour.spatial-join.lang-it-ZJHNIbhT.js", "dist/geoleaf-guided-tour.spatial-join.lang-de-Bv69uy6I.js", "dist/geoleaf-guided-tour.realtime-layer.lang-fr-BFnNanpf.js", "dist/geoleaf-guided-tour.realtime-layer.lang-en-DgP10U_m.js", "dist/geoleaf-guided-tour.realtime-layer.lang-es-cA_yLo57.js", "dist/geoleaf-guided-tour.realtime-layer.lang-pt-Cla5FLwX.js", "dist/geoleaf-guided-tour.realtime-layer.lang-it-DRwQimgH.js", "dist/geoleaf-guided-tour.realtime-layer.lang-de-hc_Xh7AY.js", "dist/geoleaf-guided-tour.geocoding.lang-fr-Ctj49tjd.js", "dist/geoleaf-guided-tour.geocoding.lang-en-Bjv4u_-8.js", "dist/geoleaf-guided-tour.geocoding.lang-es-C5QZNcIv.js", "dist/geoleaf-guided-tour.geocoding.lang-pt-Ba6Eoi-Y.js", "dist/geoleaf-guided-tour.geocoding.lang-it-CGJsp6Qe.js", "dist/geoleaf-guided-tour.geocoding.lang-de-Bu-s9GWW.js", "dist/geoleaf-guided-tour.filter.lang-fr-B3uhjAMk.js", "dist/geoleaf-guided-tour.filter.lang-en-BaBI6D4p.js", "dist/geoleaf-guided-tour.filter.lang-es-DGpocju_.js", "dist/geoleaf-guided-tour.filter.lang-pt-DtCvOM_N.js", "dist/geoleaf-guided-tour.filter.lang-it-DHZmzYcf.js", "dist/geoleaf-guided-tour.filter.lang-de-CFSYH_MQ.js", "dist/geoleaf-guided-tour.map-access.lang-fr-D3dhRF57.js", "dist/geoleaf-guided-tour.map-access.lang-en-ptRDR2Ol.js", "dist/geoleaf-guided-tour.map-access.lang-es-BOHg9oYi.js", "dist/geoleaf-guided-tour.map-access.lang-pt-CWGRvKmI.js", "dist/geoleaf-guided-tour.map-access.lang-it-RQeUAuJ5.js", "dist/geoleaf-guided-tour.map-access.lang-de-Dh1phHKw.js", "dist/geoleaf-guided-tour.feature-info.lang-fr-BxO7HBqS.js", "dist/geoleaf-guided-tour.feature-info.lang-en-B8aNgAzL.js", "dist/geoleaf-guided-tour.feature-info.lang-es-BePsXSTo.js", "dist/geoleaf-guided-tour.feature-info.lang-pt-ByWQ4Q4H.js", "dist/geoleaf-guided-tour.feature-info.lang-it-DmQacl3D.js", "dist/geoleaf-guided-tour.feature-info.lang-de-DDTi1jix.js", "dist/geoleaf-guided-tour.routing.lang-fr-B1OOV74P.js", "dist/geoleaf-guided-tour.routing.lang-en-u8xvmP1k.js", "dist/geoleaf-guided-tour.routing.lang-es-CESfRdCp.js", "dist/geoleaf-guided-tour.routing.lang-pt-BI1_RI2j.js", "dist/geoleaf-guided-tour.routing.lang-it-C7d_FYDf.js", "dist/geoleaf-guided-tour.routing.lang-de-D0f1sQvk.js", "dist/geoleaf-guided-tour.navigation.lang-fr-DlLXQvlJ.js", "dist/geoleaf-guided-tour.navigation.lang-en-Ca509NO4.js", "dist/geoleaf-guided-tour.navigation.lang-es-B_eV4auS.js", "dist/geoleaf-guided-tour.navigation.lang-pt-DT0uygXm.js", "dist/geoleaf-guided-tour.navigation.lang-it-D01rpszy.js", "dist/geoleaf-guided-tour.navigation.lang-de-BUSp_jk0.js", "dist/geoleaf-guided-tour.isochrone.lang-fr-B2VDpjCy.js", "dist/geoleaf-guided-tour.isochrone.lang-en-fIcXP-ri.js", "dist/geoleaf-guided-tour.isochrone.lang-es-6WIQbNLB.js", "dist/geoleaf-guided-tour.isochrone.lang-pt-B_zxsw9T.js", "dist/geoleaf-guided-tour.isochrone.lang-it-DkMBRv06.js", "dist/geoleaf-guided-tour.isochrone.lang-de-DsiaNUIP.js", "dist/geoleaf-guided-tour.elevation-profile.lang-fr-BFZSmdZj.js", "dist/geoleaf-guided-tour.elevation-profile.lang-en-CO6XUNJ6.js", "dist/geoleaf-guided-tour.elevation-profile.lang-es-CKPIZfmJ.js", "dist/geoleaf-guided-tour.elevation-profile.lang-pt-CefTwy5X.js", "dist/geoleaf-guided-tour.elevation-profile.lang-it-ChfnWHaz.js", "dist/geoleaf-guided-tour.elevation-profile.lang-de-uBU0g0pi.js", "dist/geoleaf-guided-tour.table.lang-fr-kNtSFsVo.js", "dist/geoleaf-guided-tour.table.lang-en-BEcje9oL.js", "dist/geoleaf-guided-tour.table.lang-es-xV7_kH4X.js", "dist/geoleaf-guided-tour.table.lang-pt-DqZEO6LH.js", "dist/geoleaf-guided-tour.table.lang-it-BkdHDw3w.js", "dist/geoleaf-guided-tour.table.lang-de-CCqQSw8v.js", "dist/geoleaf-guided-tour.measure.lang-fr-BmMI-Vck.js", "dist/geoleaf-guided-tour.measure.lang-en-CM6TP2Tb.js", "dist/geoleaf-guided-tour.measure.lang-es-DHP52nvt.js", "dist/geoleaf-guided-tour.measure.lang-pt-B-hWywCB.js", "dist/geoleaf-guided-tour.measure.lang-it-CaMdJAxz.js", "dist/geoleaf-guided-tour.measure.lang-de-BwslVDvU.js", "dist/geoleaf-guided-tour.editor.lang-fr-BfW-vMpo.js", "dist/geoleaf-guided-tour.editor.lang-en-Bfv-V8T9.js", "dist/geoleaf-guided-tour.editor.lang-es-DJgiUZDR.js", "dist/geoleaf-guided-tour.editor.lang-pt-C857OIZc.js", "dist/geoleaf-guided-tour.editor.lang-it-Bpnd3nsf.js", "dist/geoleaf-guided-tour.editor.lang-de-Yvjt9Ic1.js", "dist/geoleaf-guided-tour.timeline.lang-fr-BJFu3UII.js", "dist/geoleaf-guided-tour.timeline.lang-en-DcWvnpg4.js", "dist/geoleaf-guided-tour.timeline.lang-es-BAUbm0eM.js", "dist/geoleaf-guided-tour.timeline.lang-pt-D2vCva-N.js", "dist/geoleaf-guided-tour.timeline.lang-it-vktX0xHZ.js", "dist/geoleaf-guided-tour.timeline.lang-de-CPybqEGy.js", "dist/geoleaf-guided-tour.permalink.lang-fr-C1mUyu0C.js", "dist/geoleaf-guided-tour.permalink.lang-en-CcmiGEI7.js", "dist/geoleaf-guided-tour.permalink.lang-es-BtxX6ARs.js", "dist/geoleaf-guided-tour.permalink.lang-pt-D80jYQ9j.js", "dist/geoleaf-guided-tour.permalink.lang-it-Bbh1G1H-.js", "dist/geoleaf-guided-tour.permalink.lang-de-CPqDFCaD.js", "dist/geoleaf-guided-tour.print.lang-fr-BH2ypTDG.js", "dist/geoleaf-guided-tour.print.lang-en-DnTsN8o2.js", "dist/geoleaf-guided-tour.print.lang-es-DE1if6q9.js", "dist/geoleaf-guided-tour.print.lang-pt-C5Q1shie.js", "dist/geoleaf-guided-tour.print.lang-it-LWhVj5eI.js", "dist/geoleaf-guided-tour.print.lang-de-CW0ec7Oj.js", "dist/geoleaf-guided-tour.position-share.lang-fr-C4c1aDAP.js", "dist/geoleaf-guided-tour.position-share.lang-en-CYX4Np1e.js", "dist/geoleaf-guided-tour.position-share.lang-es-DCSQhVaN.js", "dist/geoleaf-guided-tour.position-share.lang-pt-CTzzco8F.js", "dist/geoleaf-guided-tour.position-share.lang-it-DHudhLGM.js", "dist/geoleaf-guided-tour.position-share.lang-de-C3ajevEl.js", "dist/geoleaf-guided-tour.offline-ui.lang-fr-CTF4Ww8w.js", "dist/geoleaf-guided-tour.offline-ui.lang-en-DWCYyEMS.js", "dist/geoleaf-guided-tour.offline-ui.lang-es-BrVaLNFU.js", "dist/geoleaf-guided-tour.offline-ui.lang-pt-BoDpcaUD.js", "dist/geoleaf-guided-tour.offline-ui.lang-it-D7Meh-bI.js", "dist/geoleaf-guided-tour.offline-ui.lang-de-DjDNCwuz.js", "dist/geoleaf-guided-tour.pwa.lang-fr-rVB0z4CJ.js", "dist/geoleaf-guided-tour.pwa.lang-en-C0VrZErv.js", "dist/geoleaf-guided-tour.pwa.lang-es-DqSEgo2l.js", "dist/geoleaf-guided-tour.pwa.lang-pt-CLciWYOj.js", "dist/geoleaf-guided-tour.pwa.lang-it-ZSVhvekQ.js", "dist/geoleaf-guided-tour.pwa.lang-de-Cusc1-V2.js", "dist/geoleaf-guided-tour.language-switcher.lang-fr-NhwmdpMb.js", "dist/geoleaf-guided-tour.language-switcher.lang-en-FDm-yaR-.js", "dist/geoleaf-guided-tour.language-switcher.lang-es-G4hHdK0B.js", "dist/geoleaf-guided-tour.language-switcher.lang-pt-sdmHRqfd.js", "dist/geoleaf-guided-tour.language-switcher.lang-it-_H3ak6-J.js", "dist/geoleaf-guided-tour.language-switcher.lang-de-xvAltI3q.js", "dist/geoleaf-guided-tour.theme-toggle.lang-fr-D1g5V83p.js", "dist/geoleaf-guided-tour.theme-toggle.lang-en-BEhGRy-T.js", "dist/geoleaf-guided-tour.theme-toggle.lang-es-IzE_KiUD.js", "dist/geoleaf-guided-tour.theme-toggle.lang-pt-S3pD1wKi.js", "dist/geoleaf-guided-tour.theme-toggle.lang-it-Dz5MvS_L.js", "dist/geoleaf-guided-tour.theme-toggle.lang-de-BJVJjzPq.js", "dist/geoleaf-guided-tour.theme-palette.lang-fr-DdcW-Fgl.js", "dist/geoleaf-guided-tour.theme-palette.lang-en-DsijyHgS.js", "dist/geoleaf-guided-tour.theme-palette.lang-es-B_SEDvIn.js", "dist/geoleaf-guided-tour.theme-palette.lang-pt-Rvt6ORjL.js", "dist/geoleaf-guided-tour.theme-palette.lang-it-BvGXLaXr.js", "dist/geoleaf-guided-tour.theme-palette.lang-de-COOveEin.js", "dist/geoleaf-guided-tour.connector.lang-fr-TMm9IQNv.js", "dist/geoleaf-guided-tour.connector.lang-en-jZ_2eNQ1.js", "dist/geoleaf-guided-tour.connector.lang-es-DJXhe-7V.js", "dist/geoleaf-guided-tour.connector.lang-pt-jI8hVbQD.js", "dist/geoleaf-guided-tour.connector.lang-it-Dz3vqU9n.js", "dist/geoleaf-guided-tour.connector.lang-de-DtGYNP2M.js", "dist/geoleaf-guided-tour.guided-tour.lang-fr-D9qldwVq.js", "dist/geoleaf-guided-tour.guided-tour.lang-en-Sz0OUEtF.js", "dist/geoleaf-guided-tour.guided-tour.lang-es-CKKIxt0G.js", "dist/geoleaf-guided-tour.guided-tour.lang-pt-u-y3CPp6.js", "dist/geoleaf-guided-tour.guided-tour.lang-it-BANTcoud.js", "dist/geoleaf-guided-tour.guided-tour.lang-de-CovxnrYA.js", "dist/geoleaf-guided-tour.tour.lang-fr-JyMV7_pa.js", "dist/geoleaf-guided-tour.tour.lang-en-B8cYrarD.js", "dist/geoleaf-guided-tour.tour.lang-es-C24oGvb5.js", "dist/geoleaf-guided-tour.tour.lang-pt-BTVVve6L.js", "dist/geoleaf-guided-tour.tour.lang-it-TTGn2yNT.js", "dist/geoleaf-guided-tour.tour.lang-de-D5-EB3x1.js", "dist/geoleaf-print.html2canvas.esm-C5ijIfLs.js", "dist/geoleaf-print.purify.es-tyeyY-cv.js", "dist/geoleaf-print.index.es-QyiKAfXy.js", "dist/geoleaf-realtime-layer.announce-DH5FoiOS.js", "dist/geoleaf-realtime-layer.lang-fr-mlaT0Y-s.js", "dist/geoleaf-realtime-layer.lang-en-CFqBgt5R.js", "dist/geoleaf-realtime-layer.lang-es-BP4IhJ7G.js", "dist/geoleaf-realtime-layer.lang-pt-CiUfVo8C.js", "dist/geoleaf-realtime-layer.lang-it-BWMlB5S5.js", "dist/geoleaf-realtime-layer.lang-de-BSeQkA-P.js"];

/**
 * A language file, as the builds name them: `dist/chunks/geoleaf-lang-de-<hash>.js` for the core,
 * `dist/geoleaf-print.lang-de-<hash>.js` for a plugin, `dist/geoleaf-guided-tour.view.lang-de-…`
 * for a part of one. Captures what stands before `lang-`, and the code.
 *
 * They sit in {@link LAZY_PLUGIN_ASSETS}, all six per package, since each is an `import()`. A
 * device keeps the ones of the language it displays: see {@link languageFiles}.
 */
const LANG_FILE = /^(.*[/.-])lang-([a-z]{2})-[^/]+\.js$/;

/** The language whose file stands in for one a package does not have. */
const FALLBACK_LANG = "fr";

// URLs to never cache
const CACHE_BLACKLIST = [/chrome-extension/, /\/__/];

// Placeholder tile served when a tile cannot be resolved offline (IndexedDB, Cache
// API and network all missed).
const OFFLINE_TILE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f0f0f0"/><text x="50%" y="50%" text-anchor="middle" fill="#999" font-family="Arial" font-size="14">Offline</text></svg>';

// ═══════════════════════════════════════════════
// INSTALL EVENT
// ═══════════════════════════════════════════════

/**
 * Takes the page at once when this is the FIRST worker of the scope — and only then.
 *
 * 🛑 AN UPDATE WAITS. This worker called `skipWaiting()` at every install: a deployment took
 * the page over the moment it was downloaded, and `activate` then purged the `geoleaf-v*`
 * caches of the version that page was still running on — its lazy chunks included — under a
 * user who may be offline, in the middle of a capture. Nobody had consented to anything.
 *
 * `registration.active` tells the two apart. No active worker: nothing to protect, and
 * waiting would only leave a first visit without offline support. With one, this worker stays
 * `waiting` until the page sends `SKIP_WAITING` (`GeoLeaf.PWA.applyUpdate()`, see the
 * `message` handler) or until every tab it serves is closed — the browser's own rule.
 *
 * @returns {Promise<void>}
 */
function _takePageIfFirstInstall() {
    return self.registration.active ? Promise.resolve() : self.skipWaiting();
}

self.addEventListener("install", (event) => {
    if (_SW_DEBUG) console.log("[SW] Installing Service Worker v" + CACHE_VERSION);

    event.waitUntil(
        (async () => {
            try {
                const cache = await caches.open(CACHE_STATIC);
                if (STATIC_ASSETS.length > 0) {
                    // 🛑 NO `cache: "reload"`. It forced the pre-cache to REFETCH from
                    // the network, bypassing the HTTP cache, everything the page had
                    // exactly just downloaded: ~257 KB gz re-requested from the server
                    // while already in the browser's memory, while tiles were loading.
                    //
                    // Freshness does not rest on that, and never did: every deployment
                    // changes `CACHE_VERSION`, so `activate` purges the `geoleaf-v*`
                    // family and this install starts from an empty cache. A stale asset
                    // cannot survive that cycle. `reload` therefore bought no
                    // freshness — it bought a second download.
                    //
                    // ⚠️ `addAll` stays ALL-OR-NOTHING: a single 404 rejects the whole
                    // batch. That is the motive for the bijection in
                    // `lib/boot-assets.cjs` — every derived entry must have a file
                    // behind it, and the derivation throws otherwise.
                    await cache.addAll(STATIC_ASSETS);
                }
                await _carryLanguagesOver(cache);
                await _takePageIfFirstInstall();
                if (_SW_DEBUG) console.log("[SW] Installation complete");
            } catch (error) {
                console.error("[SW] Pre-cache failed:", error);
                // 🛑 AN UPDATE WHOSE PRE-CACHE FAILED DOES NOT INSTALL. Swallowed, the failure
                // let a worker with an EMPTY static cache reach `installed`: it waited, the
                // page announced it, and accepting it replaced a working worker by one that
                // had cached nothing — whose activation then purged the caches of the one it
                // replaced. Rejecting makes the browser discard this worker: the one in
                // place keeps serving, nothing is offered, and the next update check tries
                // again. ⚠️ A file missing for good from the list therefore holds every
                // update back until a deployment restores it — which is what
                // `lib/boot-assets.cjs` exists to make impossible at build time.
                if (self.registration.active) throw error;
                // A FIRST install has no worker to protect and nothing to lose: it takes the
                // page, and its cache fills as the page is used.
                await self.skipWaiting();
            }
        })()
    );
});

// ═══════════════════════════════════════════════
// ACTIVATE EVENT
// ═══════════════════════════════════════════════
self.addEventListener("activate", (event) => {
    if (_SW_DEBUG) console.log("[SW] Activating Service Worker v" + CACHE_VERSION);

    event.waitUntil(
        caches
            .keys()
            // Only VERSIONED caches are purgeable, and only those of ANOTHER version than ours.
            // `geoleaf-data-*` is not versioned, so it cannot enter here — a naming fact, not a
            // listed exception. The tested prefix is `geoleaf-v` and not `geoleaf-`, and that is
            // the whole difference.
            .then((names) =>
                names.filter((n) => n.startsWith("geoleaf-v") && !n.startsWith(CACHE_VERSION))
            )
            .then((old) => {
                if (_SW_DEBUG) console.log("[SW] Deleting old caches:", old);
                return Promise.all(old.map((name) => caches.delete(name)));
            })
            .then(() => {
                if (_SW_DEBUG) console.log("[SW] Old caches cleared");
                return self.clients.claim();
            })
    );
});

// ═══════════════════════════════════════════════
// FETCH EVENT
// ═══════════════════════════════════════════════
self.addEventListener("fetch", (event) => {
    const { request } = event;

    // 🛑 METHOD FILTER — first, before any other decision.
    //
    // The handler NEVER tested `request.method`. Every write — POST, PUT, DELETE,
    // POI sends to the server included — therefore fell into the network-first
    // strategy, which attempts a `cache.put`. The Cache API REJECTS any non-GET
    // request, and that rejection went into an empty `.catch(() => {})`: a promise
    // rejected by design, swallowed on every write.
    //
    // Returning without `respondWith` lets the browser handle the request normally.
    // Exactly what we want: the worker has nothing to say about a write.
    if (request.method !== "GET") {
        return;
    }

    const url = new URL(request.url);

    // ⚠️ The blacklist no longer carries `/api/`. It now excludes what is NOT
    // applicative HTTP (`chrome-extension:`) and reserved paths — not a URL
    // convention. `/api/` was a blind exclusion skipping the most common path of a
    // data API, i.e. exactly the traffic a field deployment depends on. What decides
    // now is the DECLARATION.
    if (CACHE_BLACKLIST.some((pattern) => pattern.test(url.href))) {
        return;
    }

    // Page navigations (root path has no extension, so it would otherwise fall
    // through to networkFirst with no cache hit). Network-first with the precached
    // app shell as fallback — a transient network failure or offline load no longer
    // rejects the navigation FetchEvent.
    if (request.mode === "navigate") {
        event.respondWith(navigationStrategy(request));
        return;
    }

    // 🛑 ROUTING BY DECLARATION — it PRECEDES every heuristic.
    //
    // A declared origin decides for itself: its `roles` say what it serves, its
    // `cacheable` says whether we may keep it. An origin declared NOT cacheable — a
    // tile provider answering opaque, an authenticated API — goes to the network with
    // no strategy interfering. A REVIEWED decision, not a guessed one.
    //
    // ⚠️ What follows only runs when NOTHING is declared. The remaining heuristics
    // are therefore a BOOTSTRAP path, not the nominal regime — and a profile that
    // declares its origins never takes them. They will disappear when declaration
    // becomes mandatory; muting them today would break every not-yet-migrated
    // profile.
    event.respondWith(routeRequest(request, url));
});

/**
 * Picks the strategy: by DECLARATION first, by bootstrap heuristic second.
 *
 * @param {Request} request
 * @param {URL} url
 * @returns {Promise<Response>}
 */
async function routeRequest(request, url) {
    // 🛑 A PULLED PAGE leaves untouched and UNBOUNDED. The offline pull asks for its pages with
    // `cache: "no-store"`: the device must hold what the server holds now, never a copy — and a
    // server may take more than {@link fetchBounded}'s 10 s on a page of thousands of entities.
    // Bounded here, every such page failed under the worker while it loaded without it. The
    // pull is stopped by its caller's signal instead. The shell, the tiles and what is fetched
    // for display keep their bound (decided 01/12/2026).
    if (request.cache === "no-store") return fetch(request);

    const origins = await loadDataOrigins();

    if (origins.length > 0) {
        const declared = matchDeclaredOrigin(url.href, origins);
        if (!declared) {
            // 🛑 THE APPLICATION ITSELF IS NOT DECLARABLE (arbitrated 07/08/2026).
            //
            // Declaring one origin disables caching for all others. Yet the origin
            // SERVING the application changes with every deployment —
            // `localhost:8766` on the `ports` target, `demo.geoleaf.local.test`
            // under nginx, production elsewhere — so no PORTABLE profile can write
            // it. Measured consequence before this fix: a profile declaring its data
            // origins lost the cache of its own shell, i.e. offline entirely.
            // All-or-nothing, and the "nothing" was only reachable by giving up
            // declaring anything.
            //
            // ⚠️ THE PERMISSION IS NARROW, AND THAT IS THE HEART OF THE ARBITRATION.
            // It does not cover "the same origin", it covers WHAT SERVES THE
            // APPLICATION: its profile resources and its static files. A data API
            // served from the same origin stays a DATA origin — the very motive of
            // route 1 says so — and it gets DECLARED, like any other. Without this
            // narrowing, an authenticated same-origin response would be cached by
            // default: we would have opened the authenticated-cache leak while
            // closing the shell one.
            //
            // 🛑 THE INVARIANT IS THEREFORE NOT WEAKENED, IT IS DELIMITED: a
            // declaration's silence refuses the caching of DATA; the application
            // shell is not data. It is the principle `isStaticAsset` already carries
            // a few lines below — "static means nothing outside our own origin: what
            // is ours is deployed with us and versioned with us". We generalise it,
            // we do not introduce it.
            if (url.origin === self.location.origin) {
                // FIRST: what `install` wrote into `CACHE_STATIC` is read back from
                // it, without a second derivation of the perimeter.
                if (isDeployedAsset(url)) return cacheFirstStrategy(request, CACHE_STATIC);
                if (isProfileResource(url)) {
                    return cacheFirstStrategy(request, getCacheNameForProfile(url));
                }
                if (isStaticAsset(url)) return cacheFirstStrategy(request, CACHE_ASSETS);
            }
            // Origin NOT declared in a profile that declares: nothing is cached. A
            // declaration's silence is a refusal, not a permission.
            return fetchBounded(request);
        }
        if (!declared.cacheable) {
            // Declared and explicitly not cacheable — the authenticated-API and
            // opaque-provider case. Straight to the network, never a copy.
            return fetchBounded(request);
        }
        if (declared.roles.includes("tiles")) return tileCacheStrategy(request);
        if (declared.roles.includes("layerData") || declared.roles.includes("sprites")) {
            return cacheFirstStrategy(request, getCacheNameForProfile(url));
        }
        if (declared.roles.includes("glyphs")) return cacheFirstStrategy(request, CACHE_ASSETS);
        return networkFirstStrategy(request, CACHE_RUNTIME);
    }

    // ── Bootstrap: no profile has declared its origins yet ─────────────────────────────
    return legacyRoute(request, url);
}

/**
 * HISTORICAL routing, by heuristic. Kept ONLY for profiles that do not yet declare
 * their origins — see `routeRequest`.
 *
 * @param {Request} request
 * @param {URL} url
 * @returns {Promise<Response>}
 */
function legacyRoute(request, url) {
    // Same gesture as on the declared route, and FIRST for the same reason. BOTH
    // sites carried the defect; fixing only one would have left it alive for every
    // profile that does not declare its origins, i.e. on the most common path.
    if (isDeployedAsset(url)) return cacheFirstStrategy(request, CACHE_STATIC);
    if (isProfileResource(url)) return cacheFirstStrategy(request, getCacheNameForProfile(url));
    if (isTileRequest(url)) return tileCacheStrategy(request);
    if (isStaticAsset(url)) return cacheFirstStrategy(request, CACHE_ASSETS);
    return networkFirstStrategy(request, CACHE_RUNTIME);
}

// ═══════════════════════════════════════════════
// MESSAGE EVENT
// ═══════════════════════════════════════════════
self.addEventListener("message", (event) => {
    // Validate message source: only accept messages from controlled clients
    // Read as a client: a worker or a port has no `type`, and is refused by the same test.
    const source = /** @type {Client | null} */ (event.source);
    if (!source || (source.type !== "window" && source.type !== "worker")) {
        return;
    }

    // 🛑 AND ITS ORIGIN. The check above tests only the source's TYPE, never where it
    // comes from. The effect is bounded by construction — a worker only receives
    // messages from clients of its own scope, hence its own origin — but "bounded by
    // construction" is a reasoning, not a verification: it rests entirely on a
    // browser property no line here asserts.
    //
    // What it costs: nothing. What it buys: `CLEAR_CACHE` is destructive, and the
    // day a scope widens, a `client.postMessage` travels differently, or someone
    // simply re-reads this file to know who may clear the cache, the answer is
    // written here instead of deduced.
    //
    // ⚠️ `event.origin` is empty for a same-origin client message in some browsers:
    // we refuse it only when it is SET and different. Treating an empty string as a
    // foreign origin would make the guard block everywhere — a guard refusing
    // everything does not guard better, it breaks.
    if (event.origin && event.origin !== self.location.origin) {
        console.warn("[SW] Message refused — foreign origin:", event.origin);
        return;
    }

    // The gesture of an update: the page sends it when its user accepts the new version
    // (`GeoLeaf.PWA.applyUpdate()`), and it is the ONLY thing that makes a waiting worker
    // take a page that is in use — see `_takePageIfFirstInstall`.
    if (event.data && event.data.type === "SKIP_WAITING") {
        self.skipWaiting();
    }

    if (event.data && event.data.type === "PRECACHE_LAZY_PLUGINS") {
        event.waitUntil(
            precacheLazyPlugins(event.data.lang).then((report) =>
                event.ports?.[0]?.postMessage(report)
            )
        );
    }

    // The language the page displays, said at each boot: the worker cannot read it by itself —
    // it lives in the address, `localStorage` or the profile. Without its files, the
    // application would not open offline.
    if (event.data && event.data.type === "KEEP_LANGUAGE") {
        event.waitUntil(keepLanguage(event.data.lang));
    }

    if (event.data && event.data.type === "CLEAR_CACHE") {
        event.waitUntil(
            caches
                .keys()
                // ⚠️ DELIBERATE ASYMMETRY WITH `activate`, and it is the
                // subject.
                //
                // `activate` purges only VERSIONED caches of another
                // version: it cleans up after the BUILD, and has no
                // mandate over what the user downloaded.
                //
                // `CLEAR_CACHE` is that same user ASKING to clear. The
                // prefix is therefore `geoleaf-` and not `geoleaf-v`: the
                // durable cache is included, otherwise the button would
                // lie about what it does.
                //
                // 🛑 Without this change, de-versioning `CACHE_TILES`
                // would have made the basemap UNERASABLE — a cache
                // nothing purges any more, neither deployment nor user.
                .then((names) => names.filter((name) => name.startsWith("geoleaf-")))
                .then((names) => Promise.all(names.map((name) => caches.delete(name))))
                .then(() => event.ports?.[0]?.postMessage({ success: true }))
        );
    }
});

// ═══════════════════════════════════════════════
// BACKGROUND SYNC EVENT
// ═══════════════════════════════════════════════
// ═══════════════════════════════════════════════
// NO BACKGROUND SYNC — AND IT IS A DECISION, NOT AN OVERSIGHT
// ═══════════════════════════════════════════════
//
// 🛑 A `sync` listener lived here, with `syncProfile()`, `getSyncQueue()` and
// `removeSyncItem()` behind it — about 75 lines NOTHING triggered: no
// `registration.sync.register(...)` exists in the repository, and there never was
// one. A listener with no emitter is not inactive code, it is code that LIES about
// what the product does.
//
// And the removal is not mere cleanup: point 5 of the sync contract
// (`contracts/sync.contract.ts`) fixes that **replay runs on the PAGE, not in the
// worker**. The motive is mechanical — the connector's authentication patches the
// PAGE's `fetch` and never reaches the worker, so a replay from the SW would leave
// without a token. The contract says "the Background Sync path is REMOVED, not left
// dead": here it is.
//
// ⚠️ Restoring it one day would not be "rewiring a listener": worker-side
// authentication would have to be solved first. Written here so the question comes
// back whole.

// ═══════════════════════════════════════════════
// CACHING STRATEGIES
// ═══════════════════════════════════════════════

/**
 * Cache-First with stale-while-revalidate.
 * Serves from cache immediately, updates in the background.
 */
/**
 * May this response enter the cache?
 *
 * 🛑 THE FUNCTIONAL HOLE, AND IT WAS NOT WHERE IT WAS BELIEVED. The four strategies
 * guarded on `status === 200`. An OPAQUE response — what a CORS-less cross-origin
 * request returns, i.e. nearly every raster tile provider — carries `status: 0`. It
 * was therefore discarded, silently, and **no raster basemap is offline today**.
 *
 * ⚠️ NOT CACHING AN OPAQUE IS RIGHT, and this fix does not change that decision:
 *   - its content is **unverifiable** — we can read neither its status nor its
 *     headers, nor tell a tile from an error page or a captive-portal redirect;
 *   - it costs the quota far more than its size (the browser pads it, up to several
 *     hundred kilobytes per entry), so a few hundred tiles suffice to get field
 *     work evicted.
 *
 * **What was not right was not SAYING it.** An integrator declaring an origin
 * `cacheable: true` and getting no cache had no way to understand why. The
 * contradiction is now logged, once per origin.
 *
 * ── TWO MORE REFUSALS, AND THEY DEPEND ON NO DECLARATION (07/08/2026) ──
 *
 * 🛑 This function only looked at "not opaque, status 200". Consequence on the
 * BOOTSTRAP path — that of every shipped profile, since none declares its origins: a
 * pull URL `…/collections/<id>/items?limit=…` matches no heuristic, falls onto
 * `networkFirstStrategy(request, CACHE_RUNTIME)`, and **every** 200 response entered
 * it — including an AUTHENTICATED response, in a SHARED cache, on a field device
 * itself shared. The connector patches the page's `fetch`, so the token is indeed on
 * the request the worker sees.
 *
 * ⚠️ **The declared-origins hardening did not close this class.** It protects the
 * profile that DECLARES its origins: `publishDataOrigins` forces `cacheable: false`
 * on any `authenticated` origin. The bootstrap path never reaches that rule. The two
 * refusals below hold **whatever the declaration** — which is what makes them
 * useful, and why they live here rather than in `routeRequest`.
 *
 * ⚠️ They also hold at a level the declaration cannot reach: an origin can be
 * declared cacheable **in perfectly good faith** and serve, on one path, an
 * authenticated response. The declaration bears on the ORIGIN, the credential on
 * the REQUEST.
 *
 * @param {Response} response
 * @param {Request|string} request - Original request (or its URL, legacy form).
 * @returns {boolean} `true` when the response may be cached.
 */
function isCacheableResponse(response, request) {
    if (!response) return false;
    const url = typeof request === "string" ? request : request?.url;

    if (response.type === "opaque" || response.status === 0) {
        _warnOpaqueOnce(url);
        return false;
    }
    // A partial response (206) is not worth the resource: caching it would serve a
    // fragment as if it were the whole.
    if (response.status !== 200) return false;

    // The request carries credentials → its response belongs to nobody else.
    if (carriesCredentials(request)) return false;

    // The server refuses shared caching → we honour it. `no-store` forbids any
    // storage; `private` targets EXACTLY the shared cache, which a Service Worker's
    // is.
    if (refusesSharedCache(response)) return false;

    return true;
}

/**
 * Does the request carry credentials?
 *
 * Two signals, and both are needed: a token carried by an `Authorization` header
 * (what the connector sets), and `credentials: "include"`, which attaches cookies
 * with no header saying so. Looking only at the first would let every session API
 * through.
 *
 * @param {Request|string} request
 * @returns {boolean}
 */
function carriesCredentials(request) {
    if (!request || typeof request === "string") return false;
    if (request.credentials === "include") return true;
    try {
        return Boolean(request.headers?.get?.("Authorization"));
    } catch (_e) {
        return false;
    }
}

/**
 * Does the browser attach this origin's cookies to the request, with nothing saying so?
 *
 * A request to our OWN origin made with the default `credentials: "same-origin"` carries the
 * origin's cookies: its answer may be one user's, and neither a header nor `include` marks it —
 * {@link carriesCredentials} cannot see it. The same mode towards ANOTHER origin sends none,
 * so a public third-party feed stays cacheable.
 *
 * ⚠️ Asked of the RUNTIME cache only. The shell, the profile resources and the static files
 * are same-origin too, and are requested the same way: they are what we deploy, routed to
 * their own caches before this one is reached.
 *
 * @param {Request|string} request
 * @returns {boolean}
 */
function ridesAmbientCredentials(request) {
    if (!request || typeof request === "string") return false;
    if (request.credentials !== "same-origin") return false;
    try {
        return new URL(request.url).origin === self.location.origin;
    } catch (_e) {
        return false;
    }
}

/**
 * Does the response forbid SHARED caching?
 *
 * @param {Response} response
 * @returns {boolean}
 */
function refusesSharedCache(response) {
    let cc;
    try {
        cc = response.headers?.get?.("Cache-Control");
    } catch (_e) {
        return false;
    }
    if (!cc) return false;
    const directives = String(cc).toLowerCase();
    return directives.includes("no-store") || directives.includes("private");
}

/** Origins already flagged — a contradiction is said ONCE, not on every tile. */
const _opaqueWarned = new Set();

/**
 * Logs, once per origin, that an opaque response could not be cached.
 *
 * ⚠️ The message differs on whether the origin is DECLARED cacheable or not:
 * declared, it is a contradiction the integrator must fix (or accept knowingly); not
 * declared, it is simply the normal regime of a CORS-less third party.
 * @param {string} url
 */
function _warnOpaqueOnce(url) {
    let origin;
    try {
        origin = new URL(url).origin;
    } catch (_e) {
        return;
    }
    if (_opaqueWarned.has(origin)) return;
    _opaqueWarned.add(origin);

    const declared = matchDeclaredOrigin(url, _dataOrigins || [], null);
    if (declared && declared.cacheable) {
        console.warn(
            `[SW] ${origin} is declared \`cacheable: true\` but answers OPAQUE — nothing ` +
                `will be cached for it. An opaque response cannot be verified and costs the ` +
                `quota far more than its size. For an offline cache, the origin must serve ` +
                `CORS (\`Access-Control-Allow-Origin\`); otherwise, declare it ` +
                `\`cacheable: false\` to make the intent explicit.`
        );
    } else if (_SW_DEBUG) {
        console.log(`[SW] Opaque response not cached (expected for a CORS-less origin): ${origin}`);
    }
}

// ═══════════════════════════════════════════════════════════════════════════════════════
// THE BOUNDING — read the cap, trim, say what was trimmed
// ═══════════════════════════════════════════════════════════════════════════════════════

/**
 * Reads the cap the profile published, once, then keeps it in memory.
 *
 * Modelled on {@link loadDataOrigins} — same store, same memoisation, same motive: a
 * message dies with the worker, a preference survives.
 *
 * ⚠️ An ABSENT cap yields the fallback, never infinity. `0`, however, is a
 * MEANINGFUL value (bounding disabled) and is therefore not filtered out with the
 * rejects.
 *
 * @returns {Promise<number>} The cap, in entry count.
 */
async function loadTileMaxEntries() {
    if (_tileMaxEntries !== null) return _tileMaxEntries;
    const declared = await withIndexedDB(
        (db) =>
            new Promise((resolve) => {
                try {
                    if (!db.objectStoreNames.contains("preferences")) return resolve(null);
                    const req = db
                        .transaction(["preferences"], "readonly")
                        .objectStore("preferences")
                        .get(TILE_BUDGET_KEY);
                    req.onsuccess = () => {
                        const v = req.result && req.result.value;
                        resolve(typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
                    };
                    req.onerror = () => resolve(null);
                } catch (_e) {
                    resolve(null);
                }
            }),
        null
    );
    _tileMaxEntries = declared === null ? TILE_CACHE_MAX_ENTRIES : Math.floor(declared);
    return _tileMaxEntries;
}

/**
 * Reads the ORIGIN quota pressure.
 *
 * ⚠️ The key vocabulary is that of `CacheManager.getStorageQuota()` — `usage` /
 * `quota`, never `used`. Not cosmetics: the offline capability carried THREE
 * `estimate()` wrappers with three different vocabularies, and a caller picking the
 * wrong copy read `undefined` with nothing saying so. Two were removed; this one
 * cannot import the survivor (no bundler here), so it at least takes its shape.
 *
 * @returns {Promise<number|null>} Share of quota consumed (0–1), or `null` when not measurable.
 */
async function _originPressure() {
    try {
        const estimate = await self.navigator?.storage?.estimate?.();
        if (!estimate) return null;
        const usage = estimate.usage ?? 0;
        const quota = estimate.quota ?? 0;
        return quota > 0 ? usage / quota : null;
    } catch (_e) {
        return null;
    }
}

/**
 * Removes the OLDEST entries from the store down to `target`, when `trigger` is exceeded.
 *
 * FIFO by entry count: `cache.keys()` returns insertion order, so the head is the
 * oldest. An approximation of LRU — the Cache API exposes no access date — and it
 * suffices here because everything this store carries is re-downloadable.
 *
 * 🛑 WHAT IT CANNOT EVICT, AND IT IS STRUCTURAL: this store has one writer, the
 * opportunistic step of {@link tileCacheStrategy}. What the user EXPLICITLY asked to
 * download goes to IndexedDB via the `Downloader`, never here. A trim therefore
 * cannot take away a zone prepared for the field.
 *
 * @param {Cache} cache
 * @param {number} trigger Above this count, we trim.
 * @param {number} target Count aimed for after the trim.
 * @returns {Promise<{evicted: number, totalBefore: number, totalAfter: number}>} The
 *   shape of `EvictionResult` (`capabilities/offline/db/eviction.ts`), **minus
 *   `freedBytes`**: the Cache API gives no entry's size, and fabricating a number
 *   would be worse than staying silent.
 */
async function _trimTileCache(cache, trigger, target) {
    let keys;
    try {
        keys = await cache.keys();
    } catch (_e) {
        return { evicted: 0, totalBefore: 0, totalAfter: 0 };
    }
    const totalBefore = keys.length;
    if (totalBefore <= trigger) return { evicted: 0, totalBefore, totalAfter: totalBefore };

    const doomed = keys.slice(0, Math.max(0, totalBefore - target));
    const outcomes = await Promise.all(
        doomed.map((key) =>
            cache.delete(key).then(
                () => true,
                () => false
            )
        )
    );
    // The report is that of REAL deletions, not attempts: an eviction announced
    // without having been done is exactly what is being fixed elsewhere.
    const evicted = outcomes.filter(Boolean).length;
    return { evicted, totalBefore, totalAfter: totalBefore - evicted };
}

/**
 * Bounds the runtime cache after a write: past {@link RUNTIME_CACHE_MAX_ENTRIES}, the oldest
 * entries leave, down to the same low-water fraction as the tiles. Silent — everything it
 * holds is fetched again from the network first, so nothing the user prepared is lost.
 *
 * @param {Cache} cache The runtime cache.
 * @returns {Promise<void>}
 */
async function _boundRuntimeCache(cache) {
    await _trimTileCache(
        cache,
        RUNTIME_CACHE_MAX_ENTRIES,
        Math.floor(RUNTIME_CACHE_MAX_ENTRIES * TILE_CACHE_TRIM_RATIO)
    );
}

/**
 * Says an eviction happened — to the console always, to clients only when it matters.
 *
 * ⚠️ THE ROUTINE TRIM DOES NOT BUBBLE UP, AND THAT IS THE POINT. It runs on every
 * sustained pan; one toast per map move teaches the user to stop reading
 * notifications, which costs precisely the warning we want to be able to give the
 * day space genuinely runs out.
 *
 * The detail takes `EvictionResult`'s shape and the `geoleaf:cache:evicted` event
 * name: `sw-register.ts` re-broadcasts it on `document`, where `offline-ui`'s
 * listener already displays it.
 *
 * @param {{evicted: number, totalBefore: number, totalAfter: number}} result
 * @param {"fifo"|"pressure"|"quota"} reason
 */
function _notifyEvicted(result, reason) {
    const line =
        `[SW] Tile cache bounded (${reason}) — ${result.evicted} entries removed, ` +
        `${result.totalBefore} → ${result.totalAfter}.`;

    if (reason === "fifo") {
        // ⚠️ `_SW_DEBUG` and not `warn`, unlike the other two. A routine trim is not
        // an incident: it is the nominal regime of a bounded cache, and it runs on
        // every sustained pan. Announcing it as a warning would drown the ones that
        // really are, and terser strips these calls from the production bundle. Same
        // split as `_warnOpaqueOnce`, which only raises its voice for the
        // contradiction.
        if (_SW_DEBUG) console.log(line);
        return;
    }
    console.warn(line);

    try {
        self.clients
            ?.matchAll?.({ type: "window" })
            .then((clients) => {
                for (const client of clients) {
                    client.postMessage({
                        type: "GEOLEAF_CACHE_EVICTED",
                        detail: {
                            evicted: result.evicted,
                            totalBefore: result.totalBefore,
                            totalAfter: result.totalAfter,
                            store: "cache-api",
                            reason,
                        },
                    });
                }
            })
            .catch(() => {
                // A client gone between `matchAll` and `postMessage` is not a defect.
            });
    } catch (_e) {
        /* `clients` absent (test context, worker shutting down) — inconsequential. */
    }
}

/**
 * Amortised check of the tile store, called after a successful write.
 *
 * Two regimes: under origin pressure we trim AGGRESSIVELY and say so; otherwise we
 * simply bring it back to the cap. The first is correct because under pressure the
 * right class to sacrifice is the re-downloadable one — the spec's `lru` / `never`
 * distinction, applied to the Cache API.
 *
 * @param {Cache} cache The tile store, already open.
 */
async function _maybeTrimTiles(cache) {
    if (++_tilePutsSinceCheck < TILE_CACHE_CHECK_EVERY) return;
    _tilePutsSinceCheck = 0;

    try {
        const max = await loadTileMaxEntries();
        if (max <= 0) return; // `0` = bounding explicitly disabled by the profile.

        const pressure = await _originPressure();
        if (pressure !== null && pressure >= TILE_CACHE_PRESSURE_RATIO) {
            const target = Math.min(TILE_CACHE_PRESSURE_TRIM_TO, max);
            const result = await _trimTileCache(cache, target, target);
            if (result.evicted > 0) _notifyEvicted(result, "pressure");
            return;
        }

        const result = await _trimTileCache(cache, max, Math.floor(max * TILE_CACHE_TRIM_RATIO));
        if (result.evicted > 0) _notifyEvicted(result, "fifo");
    } catch (error) {
        // Logged, not swallowed: a bounding failing silently is indistinguishable
        // from one that does not exist, and that is the state this comes out of.
        console.warn("[SW] The tile cache could not be checked:", error);
    }
}

/**
 * Does the refusal come from the QUOTA, or something else?
 *
 * Three shapes across engines: the standard name, the legacy `DOMException` code,
 * and Gecko's. Confusing them with the rest is exactly what the four
 * `.catch(() => {})` did — a quota overflow swallowed like a non-GET request.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
function _isQuotaError(error) {
    if (!error) return false;
    const name = /** @type {DOMException} */ (error).name;
    return (
        name === "QuotaExceededError" ||
        name === "NS_ERROR_DOM_QUOTA_REACHED" ||
        /** @type {DOMException} */ (error).code === 22 ||
        /** @type {DOMException} */ (error).code === 1014
    );
}

/**
 * Writes to cache — SINGLE DECISION POINT for the four strategies.
 *
 * 🛑 WHAT THIS REPLACES. The four sites did `cache.put(…).catch(() => {})`: a quota
 * overflow was swallowed there exactly like a non-GET request. The worker therefore
 * could not know it was full, nor do anything with that information. Same gesture as
 * the cacheability fix, which gathered the four guards in one place.
 *
 * On quota: we free space in the RE-DOWNLOADABLE class — the tiles — whatever store
 * overflowed, then **one** retry. Nothing freed ⟹ no retry: it would fail for the
 * same reason, and a loop on a full disk is a freeze, not resilience.
 *
 * ⚠️ THE CLONE IS TAKEN BEFORE THE FIRST `put`, and that is not caution. A
 * `Response` body is consumed only once, and `cache.put` consumes it. Retrying with
 * the same object fails with "body already used" — the trim would have run for
 * nothing, and the fix would have come out green while repairing nothing.
 *
 * @param {Cache} cache
 * @param {Request} request
 * @param {Response} response
 * @returns {Promise<boolean>} `true` when the response is cached. Never rejects:
 *   three of the four callers are fire-and-forget.
 */
async function cachePut(cache, request, response) {
    // Taken BEFORE the first `put`, never after: the body will be consumed.
    let spare = null;
    try {
        spare = response.clone();
    } catch (_e) {
        // Body already consumed, or response not clonable: there will be no retry,
        // and `spare` is already `null`. Reassigning it here would be a readerless
        // write.
    }

    try {
        await cache.put(request, response);
        return true;
    } catch (error) {
        if (!_isQuotaError(error)) {
            if (_SW_DEBUG) console.log("[SW] cache.put refused:", error);
            return false;
        }

        let result = { evicted: 0, totalBefore: 0, totalAfter: 0 };
        try {
            const max = await loadTileMaxEntries();
            // ⚠️ `max === 0` — bounding disabled by the profile — does NOT DISARM
            // this path, and that is a choice. "No cap" says not to trim
            // *preventively*; here the browser just REFUSED a write. Honouring the
            // `0` would mean caching nothing at all, indefinitely, on a full device —
            // exactly the loss path being closed. So we recover in the
            // re-downloadable class, and we SAY it (`reason: "quota"`).
            const target = Math.min(TILE_CACHE_PRESSURE_TRIM_TO, max > 0 ? max : Infinity);
            const tiles = await caches.open(CACHE_TILES);
            result = await _trimTileCache(tiles, target, target);
        } catch (trimError) {
            console.warn("[SW] Quota exceeded, and the trim failed:", trimError);
        }

        if (result.evicted === 0) {
            console.warn(
                "[SW] Storage quota exceeded and nothing to free in the tile cache — " +
                    "the response is not cached."
            );
            return false;
        }
        _notifyEvicted(result, "quota");

        if (!spare) return false;
        try {
            await cache.put(request, spare);
            return true;
        } catch (retryError) {
            console.warn("[SW] Quota exceeded — the retry after the trim failed too:", retryError);
            return false;
        }
    }
}

/**
 * What a server answers when it no longer gives this resource, or not to this person.
 *
 * ⚠️ Not 401: it says that no session is open, which is the ordinary state of a device back from
 * the field. Counted here, a start online with an expired session emptied the profile prepared for
 * working off-network.
 */
const WITHDRAWN_STATUSES = [403, 404, 410];

/**
 * Drops the copy of a resource the server has just refused or no longer has.
 *
 * 🛑 The copy was obtained under someone's rights. Left in place, it kept being served — to the
 * next user of the device too, whom the server answers 403. A server that FAILS (5xx), a network
 * that is down or a redirection says nothing of the kind: the copy stays, and that is what it
 * is for. What is served this time is the copy; the next request meets the refusal.
 *
 * @param {Cache} cache
 * @param {Request} request
 * @param {Response} response The network's answer.
 * @returns {Promise<void>}
 */
async function _dropWithdrawn(cache, request, response) {
    if (WITHDRAWN_STATUSES.includes(response?.status)) await cache.delete(request);
}

/**
 * @param {Request} request
 * @param {string} cacheName
 */
async function cacheFirstStrategy(request, cacheName) {
    const cache = await caches.open(cacheName);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
        // Background update (stale-while-revalidate)
        //
        // 🛑 BOUNDED, and this is the site a pattern-based detector COULD NOT SEE:
        // its shape only looked for `await fetch(`, `= fetch(` and `return fetch(`.
        // A fire-and-forget call is none of the three. The "≥ 14" figure therefore
        // under-counted for a reason of SHAPE, not inattention — found by the
        // non-regression guard, which scans lines instead of matching three
        // patterns.
        //
        // A hanging background revalidation is the worst case: nobody awaits it, so
        // nobody sees it holding a connection.
        fetchBounded(request)
            .then(async (networkResponse) => {
                if (isCacheableResponse(networkResponse, request)) {
                    void cachePut(cache, request, networkResponse.clone());
                } else if (cacheName !== CACHE_STATIC) {
                    // ⚠️ Not the application's own files: they belong to no session, and a
                    // deployment that renames them answers 404 for the ones the page runs on.
                    await _dropWithdrawn(cache, request, networkResponse);
                }
            })
            .catch(() => {});

        return cachedResponse;
    }

    let networkResponse;
    try {
        networkResponse = await fetchBounded(request);
    } catch (error) {
        // Network down and no copy under this exact address: a profile file asked with the
        // boot's `?t=` token may still be held under its bare address.
        const untokened = await matchProfileFileWithoutToken(cache, request);
        if (untokened) return untokened;
        throw error;
    }
    if (isCacheableResponse(networkResponse, request)) {
        void cachePut(cache, request, networkResponse.clone());
    }
    return networkResponse;
}

/**
 * The copy of a profile file held under its address WITHOUT the `t` parameter.
 *
 * The boot appends `?t=<token>` to every profile configuration file, while the profile
 * download keeps each file under its bare address. `cache.match` compares the query, so a
 * device that downloaded its profile and lost the network before booting once more under the
 * worker held every file and could read none: the offline start was refused.
 *
 * ⚠️ Called on a NETWORK FAILURE only. Online, a token the cache does not hold must reach the
 * network — that is what the token is for. And only `t` is dropped, never the whole query:
 * `ignoreSearch` would answer one data request with another one's rows.
 *
 * @param {Cache} cache The profile's cache.
 * @param {Request} request The request that found no exact match and no network.
 * @returns {Promise<Response|undefined>} The bare copy, or `undefined` when the request is not
 *   a same-origin profile file carrying `t`, or when nothing is held.
 */
async function matchProfileFileWithoutToken(cache, request) {
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || !isProfileResource(url)) return undefined;
    if (!url.searchParams.has("t")) return undefined;
    url.searchParams.delete("t");
    return cache.match(url.href);
}

/**
 * Network-First with cache fallback.
 * Tries the network first, serves from cache if offline.
 * @param {Request} request
 * @param {string} cacheName
 */
async function networkFirstStrategy(request, cacheName) {
    const cache = await caches.open(cacheName);
    const runtime = cacheName === CACHE_RUNTIME;

    try {
        const networkResponse = await fetchBounded(request);
        if (
            isCacheableResponse(networkResponse, request) &&
            !(runtime && ridesAmbientCredentials(request))
        ) {
            const stored = cachePut(cache, request, networkResponse.clone());
            if (runtime) void stored.then((kept) => (kept ? _boundRuntimeCache(cache) : null));
        } else {
            await _dropWithdrawn(cache, request, networkResponse);
        }
        return networkResponse;
    } catch (error) {
        const cachedResponse = await cache.match(request);
        if (cachedResponse) return cachedResponse;
        throw error;
    }
}

/**
 * Navigation strategy: network-first with the precached app shell as fallback.
 * Root navigations (`/`) have no cached entry of their own, so on a network failure
 * we serve the precached `index.html` instead of rejecting the navigation (which
 * surfaced as "FetchEvent resulted in a network error").
 * @param {Request} request
 */
async function navigationStrategy(request) {
    try {
        return await fetchBounded(request);
    } catch (error) {
        const cache = await caches.open(CACHE_STATIC);
        const shell = await cache.match("index.html");
        if (shell) return shell;
        throw error;
    }
}

// ═══════════════════════════════════════════════════════════════════════════════════════
// DECLARED DATA ORIGINS — route on a DECLARATION, not a guess
// ═══════════════════════════════════════════════════════════════════════════════════════

/**
 * `preferences`-store key where the engine publishes the declarations.
 *
 * ⚠️ Literal SHARED with `capabilities/offline/data-origins.ts`, which cannot be
 * imported here — this file is copied as-is, no bundler. A source guard checks both
 * say the same thing; without it, a divergence would come out silently green,
 * exactly as the base version did for months.
 */
const DATA_ORIGINS_KEY = "offline.dataOrigins";

/**
 * Memoised declarations. `null` = not read yet; `[]` = read and empty (a REFUSAL).
 * @type {DataOrigin[] | null}
 */
let _dataOrigins = null;

/**
 * Reads the declarations from IndexedDB, once, then keeps them in memory.
 *
 * ⚠️ Through IndexedDB and not `postMessage`: a message is lost at every worker
 * restart, and the browser restarts it whenever it wants — leaving the worker
 * declaration-less exactly when a field device wakes up off-network.
 */
async function loadDataOrigins() {
    if (_dataOrigins !== null) return _dataOrigins;
    _dataOrigins = await withIndexedDB(
        (db) =>
            new Promise((resolve) => {
                try {
                    if (!db.objectStoreNames.contains("preferences")) return resolve([]);
                    const req = db
                        .transaction(["preferences"], "readonly")
                        .objectStore("preferences")
                        .get(DATA_ORIGINS_KEY);
                    req.onsuccess = () => {
                        const v = req.result && req.result.value;
                        resolve(Array.isArray(v) ? v : []);
                    };
                    req.onerror = () => resolve([]);
                } catch (_e) {
                    resolve([]);
                }
            }),
        []
    );
    return _dataOrigins;
}

/**
 * Does the request target a DECLARED origin, in the requested role?
 *
 * Strict ORIGIN comparison — no `includes`, no `startsWith`, no path sniffing.
 * @param {string} url
 * @param {DataOrigin[] | null | undefined} origins
 * @param {string | null} [role]
 * @returns {DataOrigin | null} the declaration, or `null` when the origin is not declared.
 */
function matchDeclaredOrigin(url, origins, role) {
    if (!origins || origins.length === 0) return null;
    let origin;
    try {
        origin = new URL(url).origin;
    } catch (_e) {
        return null;
    }
    for (const d of origins) {
        if (!d || d.origin !== origin) continue;
        if (role && !(Array.isArray(d.roles) && d.roles.includes(role))) continue;
        return d;
    }
    return null;
}

/**
 * BOUNDED `fetch` — the worker cannot import, so it carries its own.
 *
 * 🛑 WHY THIS IS THE MOST DANGEROUS SITE OF THE PERIMETER. This file is copied
 * as-is into the deployment variants: it has neither bundler nor imports. Its
 * `fetch`es sit on a `FetchEvent`'s critical path — a slow server does not FAIL
 * them, it HOLDS them. The resource never resolves, the page waits, and there is no
 * error to show and nothing to retry. A frank failure is infinitely preferable to an
 * endless wait.
 *
 * ⚠️ It THROWS rather than returning `null`: each strategy already has its `catch`
 * and knows how to degrade visibly — cache, then a 504 placeholder. Returning
 * `null` would force every caller to distinguish "no response" from "empty
 * response", which nobody does.
 *
 * @param {Request|string} request
 * @param {number} [timeoutMs] Delay before giving up. 10 s by default: beyond that,
 *   in the field, the user has already concluded it does not work.
 * @returns {Promise<Response>}
 */
async function fetchBounded(request, timeoutMs = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(request, { signal: controller.signal });
    } finally {
        // The timer is released EVEN on rejection: without this `finally`, a durably
        // down network accumulated one timer per attempted request.
        clearTimeout(timer);
    }
}

/**
 * Tile strategy: IndexedDB (offline engine) → Cache API → network → placeholder.
 *
 * The IndexedDB lookup is best-effort and non-provisioning (see `openIndexedDB`):
 * when the offline engine is absent the DB is `null` and we fall straight through to
 * the Cache API, so a core-only deployment serves tiles exactly like the former lite
 * SW.
 *
 * ✅ Step 1 is REACHABLE since 02/08/2026. It was unreachable in every deployment
 * until then — the worker opened the database at a version it could not have. The ordering
 * above is now the ordering that actually runs.
 *
 * ⚠️ The handle is taken through {@link withIndexedDB}, never `openIndexedDB()` directly: this
 * is a per-request path, and a connection left open here would block the engine's next schema
 * migration on every tile the user pans over.
 * @param {Request} request
 */
async function tileCacheStrategy(request) {
    if (_SW_DEBUG) console.log("[SW] Tile requested:", request.url);

    // 1. IndexedDB (tiles cached by the offline engine via the layers store).
    try {
        const response = await withIndexedDB(async (db) => {
            const cachedTile = await getTileFromIndexedDB(db, request.url);
            return cachedTile ? await buildResponseFromRecord(cachedTile) : null;
        });
        if (response) return response;
    } catch (dbError) {
        console.error("[SW] IndexedDB tile lookup failed:", dbError);
    }

    // 2. Cache API (fallback)
    const cache = await caches.open(CACHE_TILES);
    const cachedResponse = await cache.match(request);
    if (cachedResponse) return cachedResponse;

    // 3. Network
    try {
        const networkResponse = await fetchBounded(request);
        if (isCacheableResponse(networkResponse, request)) {
            // 🛑 THE ONLY WRITER OF `CACHE_TILES`, and that is what makes the trim
            // safe: what the user EXPLICITLY asked to download goes to IndexedDB via
            // the `Downloader`, never here. An eviction therefore cannot take away a
            // zone prepared for the field — a structural property, not a
            // precaution.
            void cachePut(cache, request, networkResponse.clone()).then((stored) =>
                stored ? _maybeTrimTiles(cache) : undefined
            );
        }
        return networkResponse;
    } catch (_error) {
        // 4. Placeholder tile on total failure.
        //
        // 🛑 This placeholder used to leave with status **200**, so a NETWORK
        // FAILURE became a SUCCESS. For a raster tile that is a grey image instead
        // of an image; for a VECTOR tile, MapLibre receives a `200` and tries to
        // parse SVG as protobuf. The error it then raises no longer speaks of the
        // network.
        //
        // The status is now **504 Gateway Timeout**: the body is still served — the
        // placeholder has use value, it tells the user the tile is missing — but the
        // status tells the TRUTH, and any consumer testing `response.ok` sees it.
        //
        // ⚠️ `Cache-Control: no-store` and not `no-cache`: a failure response must
        // not be kept, even revalidatable. It has no value beyond the instant.
        return new Response(OFFLINE_TILE_SVG, {
            headers: {
                "Content-Type": "image/svg+xml",
                "Cache-Control": "no-store",
                // Explicit marker: the body is a substitute, not the requested resource.
                "X-GeoLeaf-Placeholder": "tile",
            },
            status: 504,
            // ⚠️ PURE ASCII, and this is not style. A non-ASCII `statusText` makes
            // the `Response` constructor THROW — a first draft's em-dash made
            // `tileCacheStrategy` fail INSIDE its own catch, and the page received a
            // `TypeError: Failed to fetch` instead of the placeholder. Measured on
            // 02/08/2026.
            statusText: "Offline - tile unavailable",
        });
    }
}

// ═══════════════════════════════════════════════
// DETECTION HELPERS
// ═══════════════════════════════════════════════

/**
 * Does the resource belong to ONE profile, i.e. does it live UNDER its directory?
 *
 * 🛑 **The trailing `/` is not cosmetic, it is a measured fix.** This function
 * returned `true` for any path CONTAINING `/profiles/`, hence also for the index
 * `geoleaf.config.json`, which sits at the root of `profiles/` and belongs to no
 * profile. `getCacheNameForProfile` then captured the FILE NAME as if it were a
 * profile name and derived a `…-profile-geoleaf.config.json` bucket — which
 * `cacheFirstStrategy` CREATES by opening it, and nothing ever fills.
 *
 * Measured consequence on 13/08/2026: the file was correctly PRE-CACHED in
 * `CACHE_STATIC` (`lib/boot-assets.cjs` deliberately lists it) and **unreachable** —
 * the read was scoped to an empty bucket. Offline, a global `caches.match()` found
 * it; the route did not. The application did not boot on second load, for lack of
 * `map.bounds`.
 *
 * ⚠️ **Narrowing here is NOT enough**, and that is this fix's trap: `isStaticAsset`
 * does not accept `json`, so the index would fall back to
 * `networkFirstStrategy(CACHE_RUNTIME)` — another bucket, another miss, same
 * outage. See {@link isProfileShellConfig}, the other half.
 * @param {URL} url
 */
function isProfileResource(url) {
    return /\/profiles\/[^/]+\//.test(url.pathname);
}

/**
 * Keys of {@link STATIC_ASSETS} and {@link LAZY_PLUGIN_ASSETS}, resolved as they are written. `null` until the
 * first request asks — the lists are injected at build time, not at load time.
 * @type {Set<string> | null}
 */
let _deployedKeys = null;

/**
 * Is the resource a file of the application, as its build listed them — pre-cached by `install`,
 * or loaded on demand? This, and not its extension, is what admits it to {@link CACHE_STATIC}.
 *
 * 🛑 **THE OTHER HALF OF THE SAME DEFECT, AND THE MORE IMPORTANT ONE: what `install`
 * writes, `fetch` must know how to read.** The worker's two halves derived their
 * perimeter separately — `install` from `STATIC_ASSETS` (derived by
 * `lib/boot-assets.cjs`), `fetch` from an EXTENSION LIST (`isStaticAsset`) that does
 * not accept `json`. Any pre-cached entry whose extension was missing from that
 * list was therefore written into `CACHE_STATIC` then looked up elsewhere —
 * `networkFirstStrategy(CACHE_RUNTIME)` — and unfindable offline.
 *
 * Measured on 13/08/2026 by the class guard of `e2e/31-offline-second-load.spec.ts`:
 * **TWO** entries out of 17, `profiles/geoleaf.config.json` and `manifest.json`.
 * The first prevented the application from booting on second load, for lack of
 * `map.bounds`.
 *
 * ⚠️ **The first fix written treated only the config**, by narrowing
 * `isProfileResource` and routing the `profiles/` root to `CACHE_STATIC`. It would
 * have left `manifest.json` broken — the guard, not re-reading, is what said so.
 * Hence this shape: instead of guessing the perimeter a second time, we read THE
 * ONE THAT SERVED TO WRITE. An extension list and an asset list cannot diverge if
 * one of the two no longer exists.
 *
 * ⚠️ The resolution base is `self.location.href`, and that is not indifferent: it
 * is exactly the one `cache.addAll(STATIC_ASSETS)` uses at installation. Resolving
 * here from another base would produce keys matching nothing.
 * @param {URL} url
 */
function isDeployedAsset(url) {
    _deployedKeys ??= new Set(
        [...STATIC_ASSETS, ...LAZY_PLUGIN_ASSETS].map((entry) => {
            const u = new URL(entry, self.location.href);
            return u.pathname + u.search;
        })
    );
    return url.origin === self.location.origin && _deployedKeys.has(url.pathname + url.search);
}

/**
 * Does the host belong to `domain`, or to one of its subdomains?
 *
 * 🛑 REPLACES `hostname.includes(...)`. A substring knows no hostname boundaries:
 * `includes("tile")` matched `mon-site-hostile.tilerie.com`, and
 * `includes("maptiler")` would match `maptiler.attaquant.tld`. The worker then
 * routed hostile traffic to its tile strategy, hence to its cache.
 *
 * ⚠️ This hardening only makes the CURRENT mechanism honest. It does not replace
 * it: declared data origins supersede these hard-coded lists. Until they are there,
 * at least the comparison no longer lies.
 * @param {string} hostname
 * @param {string} domain
 */
function _isHostOf(hostname, domain) {
    return hostname === domain || hostname.endsWith(`.${domain}`);
}

/** Known VECTOR tile domains. Provisional — superseded by declared origins. */
const _VECTOR_TILE_DOMAINS = ["openfreemap.org", "maptiler.com", "protomaps.com", "versatiles.org"];

/** @param {string} hostname */
function _isVectorTileProvider(hostname) {
    return _VECTOR_TILE_DOMAINS.some((d) => _isHostOf(hostname, d));
}

/**
 * Known RASTER tile domains. Provisional — superseded by declared origins.
 *
 * ⚠️ `"tile"` disappeared from this list, and that is the fix's point: it was not a
 * domain but a substring, accepting any host containing the word. The genuinely
 * targeted hosts (`tile.openstreetmap.org`, `c.tile.opentopomap.org`) are covered
 * by their domain, as subdomains.
 */
const _RASTER_TILE_DOMAINS = ["openstreetmap.org", "arcgisonline.com", "opentopomap.org"];

/** @param {string} hostname */
function _isRasterProvider(hostname) {
    return _RASTER_TILE_DOMAINS.some((d) => _isHostOf(hostname, d));
}

/** @param {string} path */
function _isTileFile(path) {
    return path.endsWith(".pbf") || path.endsWith(".mvt");
}

/** @param {URL} url */
function isTileRequest(url) {
    const hostname = url.hostname;
    const path = url.pathname;

    // 0. IGN Géoplateforme — route EVERY resource (vector .pbf, glyph .pbf, sprite
    //    .png/.json, style .json) to the tile strategy so the full vector basemap
    //    renders offline. Paths never contain /profiles/, so this pre-empts
    //    isStaticAsset (.png) and the networkFirst fallback (.json).
    //    ⚠️ `_isHostOf` and not `includes`: this domain is HARD-CODED in the worker,
    //    and a substring would have made it match `data.geopf.fr.attaquant.tld`. A
    //    hard-coded domain that compares badly is doubly fragile. The hard-coding
    //    itself is what declared origins remove.
    if (_isHostOf(hostname, "data.geopf.fr")) {
        return true;
    }

    // 1. Vector providers — only real tile files (.pbf/.mvt/.png), NOT metadata
    //    (JSON styles, TileJSON) which must go through networkFirst. Checked FIRST
    //    because some hostnames (tiles.openfreemap.org, api.maptiler.com) contain
    //    "tile" and would be caught by the generic raster rule.
    if (_isVectorTileProvider(hostname)) {
        return _isTileFile(path) || path.endsWith(".png");
    }

    // 2. Raster providers — always accepted (hostname is sufficient)
    if (_isRasterProvider(hostname)) {
        return true;
    }

    // 3. Fallback: detection by file extension
    return _isTileFile(path);
}

/**
 * Keeps the plugins loaded on demand in `CACHE_STATIC`, in the language displayed, one by one.
 *
 * ⚠️ ONE BY ONE, NOT `cache.addAll()`: a single 404 rejects an `addAll` batch whole, and the
 * preparation would then keep no plugin because one file was missing. Each file stands alone,
 * and the report names the ones that failed.
 *
 * ⚠️ `cache.put` ignores the response's `Cache-Control`, as `install`'s `addAll` does: these
 * are the application's own versioned files, and the user asked for them to be kept. A server
 * sending `no-store` on its static files would otherwise keep the editor unreachable offline.
 *
 * The code first, then the language files: a language is kept for the plugins whose code is.
 *
 * @param {unknown} lang The language the page displays. A page of an earlier version says none:
 *   every language is kept, as it was.
 * @returns {Promise<{ cached: number, failed: string[] }>}
 */
async function precacheLazyPlugins(lang) {
    const cache = await caches.open(CACHE_STATIC);
    if (typeof lang !== "string") return _keepFiles(cache, LAZY_PLUGIN_ASSETS);
    const code = await _keepFiles(
        cache,
        LAZY_PLUGIN_ASSETS.filter((url) => !LANG_FILE.test(url))
    );
    const words = await _keepFiles(cache, await languageFiles(cache, lang, true));
    return { cached: code.cached + words.cached, failed: [...code.failed, ...words.failed] };
}

/**
 * The language files this device needs to display `lang`: the core's, and those of each plugin
 * whose code it keeps — loaded at boot, opened once, or prepared for offline use. A package
 * without that language gives its French file, the one the page falls back to.
 *
 * A part of a plugin (`geoleaf-guided-tour.view.`) has files of its own, fetched when it is opened:
 * they are kept by a preparation, then in each language displayed since.
 *
 * @param {Cache} cache
 * @param {string} lang
 * @param {boolean} [isPrepared] Whether the device is being prepared for offline use.
 * @returns {Promise<string[]>}
 */
async function languageFiles(cache, lang, isPrepared = false) {
    const held = (await cache.keys()).map(({ url }) => new URL(url).pathname);
    /** @type {Map<string, Map<string, string>>} */
    const byPackage = new Map();
    for (const url of LAZY_PLUGIN_ASSETS) {
        const [, prefix, code] = LANG_FILE.exec(url) ?? [];
        if (prefix === undefined || code === undefined) continue;
        const files = byPackage.get(prefix) ?? new Map();
        byPackage.set(prefix, files.set(code, url));
    }
    const wanted = [];
    for (const [prefix, files] of byPackage) {
        const url = files.get(lang) ?? files.get(FALLBACK_LANG);
        if (url === undefined) continue;
        // `geoleaf-print.` → `geoleaf-print.plugin.js`; the core's chunk has no such entry.
        const plugin = /^[^.]*\./.exec(prefix)?.[0];
        const isPart = prefix !== plugin;
        const mark = isPart ? `/${prefix}lang-` : `/${plugin}plugin.js`;
        const isHeld = (isPart && isPrepared) || held.some((path) => path.includes(mark));
        if (isHeld || !plugin) wanted.push(url);
    }
    return wanted;
}

/**
 * Keeps the language the page displays. A file that does not arrive is said, and asked for again
 * at the next boot.
 *
 * @param {unknown} lang
 */
async function keepLanguage(lang) {
    if (typeof lang !== "string") return;
    const cache = await caches.open(CACHE_STATIC);
    await _keepFiles(cache, await languageFiles(cache, lang));
}

/**
 * At the install of an UPDATE, keeps the languages the previous version kept on this device.
 *
 * 🛑 An update may take over on its own, once every tab is closed, and the next start may have no
 * network: no page has said its language to this worker yet. `activate` then deletes the caches
 * of the previous version, its languages included, and the application would not open.
 *
 * A previous version that kept no language file had them all inside its bundle: which one this
 * device reads is unknown, so all are kept, once. A first install has nothing to carry over, and
 * the page says its language as soon as this worker is active.
 *
 * @param {Cache} cache
 * @throws {Error} When a file does not arrive: the update does not install, and is tried again.
 */
async function _carryLanguagesOver(cache) {
    if (!self.registration.active) return;
    /** @type {Set<string>} */
    const kept = new Set();
    for (const name of await caches.keys()) {
        if (!name.startsWith("geoleaf-v")) continue;
        for (const request of await (await caches.open(name)).keys()) {
            const code = LANG_FILE.exec(new URL(request.url).pathname)?.[2];
            if (code) kept.add(code);
        }
    }
    const every = LAZY_PLUGIN_ASSETS.map((url) => LANG_FILE.exec(url)?.[2] ?? FALLBACK_LANG);
    for (const lang of kept.size > 0 ? kept : new Set(every)) {
        const { failed } = await _keepFiles(cache, await languageFiles(cache, lang));
        if (failed.length > 0) throw new Error(`Language files not kept: ${failed.join(", ")}`);
    }
}

/**
 * Keeps files in `cache`, one by one, skipping those already there.
 *
 * @param {Cache} cache
 * @param {readonly string[]} urls
 * @returns {Promise<{ cached: number, failed: string[] }>}
 */
async function _keepFiles(cache, urls) {
    const failed = [];
    let cached = 0;
    for (const url of urls) {
        try {
            if (await cache.match(url)) {
                cached++;
                continue;
            }
            const response = await fetchBounded(new Request(url));
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            await cache.put(url, response);
            cached++;
        } catch (err) {
            failed.push(url);
            console.warn("[SW] File not kept for offline use:", url, err);
        }
    }
    return { cached, failed };
}

/** @param {URL} url */
function isStaticAsset(url) {
    // 🛑 ORIGIN CHECK — without it, the extension sufficed.
    //
    // The function tested only the path: any `.js` from any host entered the STATIC
    // cache, then was re-served **cache-first** — i.e. the cache won over the
    // network, for a third-party script, indefinitely. A script compromised once
    // stayed served after its fix at the source.
    //
    // "Static" means nothing outside our own origin: what is ours is deployed with
    // us and versioned with us.
    if (url.origin !== self.location.origin) {
        return false;
    }
    // ⚠️ `mjs` counts as much as `js`, and its absence was a DIAGNOSTIC TRAP. Since
    // MapLibre 6 the whole engine is `.mjs`: without this extension it fell into
    // `networkFirstStrategy(CACHE_RUNTIME)` instead of the static cache — so a first
    // ONLINE load filled the runtime cache, and the offline reload worked anyway.
    // The pre-cache defect became invisible to tests, including
    // `e2e/31-offline-second-load.spec.ts`, which loads online before cutting the
    // network.
    return url.pathname.match(/\.(js|mjs|css|html|png|jpg|jpeg|svg|woff|woff2|ttf)$/);
}

/** @param {URL} url */
function getCacheNameForProfile(url) {
    const match = url.pathname.match(/\/profiles\/([^/]+)/);
    return match?.[1] ? `${CACHE_PROFILE_PREFIX}${match[1]}` : CACHE_RUNTIME;
}

// ═══════════════════════════════════════════════
// INDEXEDDB (read-only, non-provisioning) + BACKGROUND SYNC
// ═══════════════════════════════════════════════

/**
 * Opens the shared `geoleaf-db` IndexedDB — READ-ONLY, NON-PROVISIONING, VERSIONLESS.
 *
 * 🛑 THE SW CARRIES NO VERSION NUMBER, AND THAT IS THE WHOLE POINT.
 *
 * It used to open at a hard-coded `2` while the engine declared `3`. IndexedDB refuses to
 * open below the stored version — it throws `VersionError` — so this function resolved
 * `null` on EVERY call, in EVERY deployment, and ~256 lines of this file were unreachable.
 * That was root cause n°2 of the offline chain. Measured from inside the deployed worker:
 * `open("geoleaf-db", 2)` → `{ ok: false, err: "VersionError" }` against `geoleaf-db@v3`.
 *
 * The fix is NOT to copy the right number, nor to derive it at build time. Per spec, an
 * `undefined` version opens the database AT ITS CURRENT VERSION and `onupgradeneeded` never
 * fires. So:
 *   - the READ-ONLY / NON-PROVISIONING intent stops being *defended* by an abort and becomes
 *     structurally true;
 *   - there is no number left to desynchronise — the drift becomes INEXPRESSIBLE, not merely
 *     unlikely;
 *   - and a device mid-rollout, carrying a worker from one release and a bundle from another,
 *     works in BOTH directions. With any number — copied or derived — one direction always
 *     breaks, because the worker updates on `activate` and the bundle on reload.
 *
 * What replaces the version check is CAPABILITY DETECTION: the worker needs the `layers`
 * store, so it asks for it. That question stays true at v3, at v4, and at whatever comes
 * after — which a version number never does.
 *
 * ⚠️ Prefer {@link withIndexedDB}. A connection held open is the only thing that can block a
 * schema migration, and a worker that opens one per tile request would block every one.
 *
 * Resolves to `null` when the DB is absent, unusable, or lacks the store we need.
 */
async function openIndexedDB() {
    try {
        if (typeof indexedDB === "undefined") return null;

        // Existence check (best-effort — not all browsers implement databases()).
        if (typeof indexedDB.databases === "function") {
            const dbs = await indexedDB.databases();
            const exists = dbs.some((d) => d && d.name === "geoleaf-db");
            if (!exists) return null;
        }

        return await new Promise((resolve) => {
            let request;
            try {
                // NO SECOND ARGUMENT. See above — this is the fix, not an omission.
                request = indexedDB.open("geoleaf-db");
            } catch (_e) {
                resolve(null);
                return;
            }
            // Belt and braces for engines without `databases()`: a versionless open on an
            // ABSENT database still creates it at version 1. Aborting keeps the promise of
            // never writing a schema that would shadow the engine's.
            request.onupgradeneeded = () => {
                try {
                    if (request.transaction) request.transaction.abort();
                } catch (_e) {
                    /* ignore */
                }
            };
            request.onsuccess = () => {
                const db = request.result;
                // Capability detection replaces the version check: what the worker actually
                // needs is the store, not a number.
                if (!db || !db.objectStoreNames.contains("layers")) {
                    db?.close();
                    resolve(null);
                    return;
                }
                // Yield if the engine asks to upgrade while we hold this handle. Combined
                // with withIndexedDB's close(), the worker can never be the blocker.
                db.onversionchange = () => db.close();
                resolve(db);
            };
            request.onerror = () => resolve(null);
            request.onblocked = () => resolve(null);
        });
    } catch (_e) {
        return null;
    }
}

/**
 * Runs `fn` against the shared database and ALWAYS closes the handle afterwards.
 *
 * 🛑 THIS EXISTS BECAUSE REPAIRING 3.1 CREATES THE RISK IT GUARDS. While `openIndexedDB()`
 * resolved `null`, the worker held no connection and could block nothing. The moment it
 * succeeds, `tileCacheStrategy` opens one PER TILE — and a live connection is the only thing
 * that can block a schema migration. The engine would then hang on `onblocked` and fall back
 * to a storage-less stub, on a device that may hold unsynced field captures.
 *
 * Resolves to `fallback` (default `null`) when the database is unavailable.
 *
 * @param {(db: IDBDatabase) => Promise<any>} fn
 * @param {any} [fallback]
 */
async function withIndexedDB(fn, fallback = null) {
    const db = await openIndexedDB();
    if (!db) return fallback;
    try {
        return await fn(db);
    } finally {
        db.close();
    }
}

/**
 * Retrieves a tile record from IndexedDB (keyed by request URL). Resolves to `null`
 * on any error (missing store, transaction failure) so callers fall back gracefully.
 * @param {IDBDatabase} db
 * @param {string} tileUrl
 */
async function getTileFromIndexedDB(db, tileUrl) {
    return new Promise((resolve) => {
        try {
            const transaction = db.transaction(["layers"], "readonly");
            const store = transaction.objectStore("layers");
            const request = store.get(tileUrl);

            request.onsuccess = () => resolve(request.result?.data ? request.result : null);
            request.onerror = () => {
                console.error("[SW] IndexedDB get error:", request.error);
                resolve(null);
            };
        } catch (error) {
            console.error("[SW] IndexedDB transaction error:", error);
            resolve(null);
        }
    });
}

/**
 * Extracts a binary { buffer, mimeType } payload from already-decoded record data
 * (data: URI, ArrayBuffer, or the { kind:"binary" } wrapper), or `null` when the
 * data is not binary (text/JSON).
 * @param {unknown} cachedData
 * @param {CachedRecord} record
 */
function extractBinary(cachedData, record) {
    if (!cachedData) {
        return null;
    }

    if (typeof cachedData === "string" && cachedData.startsWith("data:")) {
        const mimeMatch = cachedData.match(/^data:([^;,]+)/);
        const contentType = mimeMatch && mimeMatch[1] ? mimeMatch[1] : "image/png";
        const base64Data = cachedData.split(",")[1];
        if (!base64Data) {
            return null;
        }

        return {
            buffer: Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0)),
            mimeType: contentType,
        };
    }

    if (cachedData instanceof ArrayBuffer) {
        return {
            buffer: cachedData,
            mimeType: record.contentType || "application/octet-stream",
        };
    }

    /** @type {{ kind?: unknown, buffer?: ArrayBuffer, mimeType?: string }} */
    const obj = cachedData;
    if (typeof cachedData === "object" && obj.kind === "binary" && obj.buffer) {
        return {
            buffer: obj.buffer,
            mimeType: obj.mimeType || record.contentType || "application/octet-stream",
        };
    }

    return null;
}

/**
 * Builds the response of a record RECONSTRUCTED from IndexedDB.
 *
 * 🛑 **`no-store`, and it is not caution: it is the only header that tells the
 * truth.** These responses do not come from the network, they are rebuilt from the
 * database. Announcing `max-age=31536000` promised a year of freshness to content
 * whose freshness **nothing** guarantees, and made the browser keep a second copy,
 * out of reach of any worker purge. The worker owns this cache, not the HTTP cache.
 *
 * ⚠️ **This header's justification was corrected.** It was copied **three times**
 * identically in the function below — an 8-line block per payload type — and it
 * asserted that "the TTL meant to do it is **computed, forwarded**, then discarded
 * at write time". Measured: it is no longer computed nor forwarded.
 * `downloader.ts` carries "THE `ttl` WAS REMOVED FROM HERE", and no `ttl` survives
 * anywhere — not in the core, not in `offline-ui`, not in the profile schemas;
 * `LayerMetadata` declares only `etag`, `lastModified`, `contentLength`,
 * `contentType` and `resourceType`. **The prose described a producer deleted four
 * steps earlier**, and tripling it had tripled the cost of correcting it.
 *
 * @param {BodyInit} body - The already-decoded body.
 * @param {string} contentType - The MIME type to announce.
 * @returns {Response} A 200 response, no `Content-Encoding` (the body is plain).
 */
function reconstructedResponse(body, contentType) {
    return new Response(body, {
        status: 200,
        headers: { "Content-Type": contentType, "Cache-Control": "no-store" },
    });
}

/**
 * Builds an HTTP Response from a cached IndexedDB record, serving binary
 * (tiles/glyphs/sprite images), text, or JSON (style/sprite/TileJSON). A fresh
 * Response is built with only Content-Type — never Content-Encoding — so the browser
 * receives raw bytes (no double-gzip).
 * @param {CachedRecord} record
 */
async function buildResponseFromRecord(record) {
    const decoded = await decodeCachedRecordData(record);
    if (decoded == null) {
        return null;
    }

    const binary = extractBinary(decoded, record);
    if (binary) {
        const contentType = binary.mimeType || "application/octet-stream";
        return reconstructedResponse(new Blob([binary.buffer], { type: contentType }), contentType);
    }

    // Text payloads (GPX, SVG, …)
    if (typeof decoded === "string") {
        return reconstructedResponse(decoded, record.contentType || "text/plain");
    }

    // JSON payloads (style JSON, sprite JSON, TileJSON)
    if (typeof decoded === "object") {
        return reconstructedResponse(JSON.stringify(decoded), "application/json");
    }

    return null;
}

/** @param {CachedRecord} record */
async function decodeCachedRecordData(record) {
    if (!record || !record.dataCompressed) {
        return record?.data;
    }

    if (typeof DecompressionStream === "undefined" || !(record.data instanceof ArrayBuffer)) {
        return record.data;
    }

    try {
        const decompressedBuffer = await new Response(
            new Blob([record.data])
                .stream()
                .pipeThrough(new DecompressionStream(record.dataEncoding || "gzip"))
        ).arrayBuffer();

        // Binary records (vector tiles, glyphs, sprite images) must be returned as a
        // raw ArrayBuffer — served untouched (no double gzip, no Content-Encoding).
        // TextDecoder would corrupt the protobuf/PNG.
        if (record.dataType === "binary") {
            return decompressedBuffer;
        }

        const text = new TextDecoder().decode(decompressedBuffer);
        return record.dataType === "json" ? JSON.parse(text) : text;
    } catch (_error) {
        return record.data;
    }
}

if (_SW_DEBUG) console.log("[SW] Unified Service Worker script loaded");
